import { definePlugin, startWorkerRpcHost } from "@paperclipai/plugin-sdk";
import type { PluginEvent, ScopeKey } from "@paperclipai/plugin-sdk";
import type { AuditConfig, AuditRunRecord, AuditState, CostStats } from "./worker/types.js";

const DEFAULT_CONFIG: AuditConfig = {
  enabled: true,
  maxRecentRuns: 500,
  retentionDays: 365,
};

function auditKey(companyId: string): ScopeKey {
  return { scopeKind: "company", scopeId: companyId, stateKey: "audit-state" };
}

function emptyCostStats(): CostStats {
  return {
    totalCostUsd: 0,
    totalRuns: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    byAgent: {},
    byModel: {},
    byDay: {},
  };
}

function emptyState(): AuditState {
  return {
    recentRuns: [],
    costStats: emptyCostStats(),
    lastUpdatedAt: "",
  };
}

function todayKey(): string {
  return new Date().toISOString().substring(0, 10);
}

const plugin = definePlugin({
  async setup(ctx) {
    const rawConfig = await ctx.config.get();
    const cfg: AuditConfig = { ...DEFAULT_CONFIG, ...(rawConfig as Partial<AuditConfig>) };

    ctx.logger.info("Audit plugin starting", { maxRecentRuns: cfg.maxRecentRuns, retentionDays: cfg.retentionDays });

    // ── State helpers ────────────────────────────────────────
    async function loadState(companyId: string): Promise<AuditState> {
      try {
        const raw = await ctx.state.get(auditKey(companyId));
        if (raw && typeof raw === "object") return raw as AuditState;
      } catch { /* fresh state */ }
      return emptyState();
    }

    async function saveState(companyId: string, state: AuditState): Promise<void> {
      await ctx.state.set(auditKey(companyId), state);
    }

    // ── Record a run into audit state ────────────────────────
    function recordRun(state: AuditState, run: AuditRunRecord, maxRuns: number): void {
      // Add to recent runs
      state.recentRuns.unshift(run);
      state.recentRuns = state.recentRuns.slice(0, maxRuns);

      // Update cost stats
      const stats = state.costStats;
      stats.totalCostUsd += run.costUsd;
      stats.totalRuns++;
      stats.totalInputTokens += run.inputTokens;
      stats.totalOutputTokens += run.outputTokens;

      // By agent
      if (!stats.byAgent[run.agentId]) {
        stats.byAgent[run.agentId] = { costUsd: 0, runs: 0, name: run.agentName };
      }
      stats.byAgent[run.agentId].costUsd += run.costUsd;
      stats.byAgent[run.agentId].runs++;
      stats.byAgent[run.agentId].name = run.agentName;

      // By model
      const modelKey = run.model || "unknown";
      if (!stats.byModel[modelKey]) {
        stats.byModel[modelKey] = { costUsd: 0, runs: 0 };
      }
      stats.byModel[modelKey].costUsd += run.costUsd;
      stats.byModel[modelKey].runs++;

      // By day
      const day = todayKey();
      if (!stats.byDay[day]) {
        stats.byDay[day] = { costUsd: 0, runs: 0 };
      }
      stats.byDay[day].costUsd += run.costUsd;
      stats.byDay[day].runs++;

      state.lastUpdatedAt = new Date().toISOString();
    }

    // ══════════════════════════════════════════════════════════
    // EVENTS: Track all agent runs
    // ══════════════════════════════════════════════════════════

    const handleRun = async (event: PluginEvent, failed: boolean) => {
      if (!cfg.enabled) return;

      const payload = event.payload as Record<string, unknown>;
      const companyId = event.companyId;
      if (!companyId) return;

      // Persist company ID
      await ctx.state.set({ scopeKind: "instance", stateKey: "known-company-id" }, companyId).catch(() => {});

      const run: AuditRunRecord = {
        runId: (payload?.runId ?? "") as string,
        agentId: (payload?.agentId ?? "") as string,
        agentName: (payload?.agentName ?? "") as string,
        timestamp: new Date().toISOString(),
        exitCode: failed ? 1 : ((payload?.exitCode ?? 0) as number),
        summary: ((payload?.summary ?? "") as string).substring(0, 500),
        errorMessage: ((payload?.errorMessage ?? payload?.error ?? "") as string).substring(0, 300),
        costUsd: (payload?.costUsd ?? 0) as number,
        inputTokens: (payload?.inputTokens ?? (payload?.usage as Record<string, unknown>)?.inputTokens ?? 0) as number,
        outputTokens: (payload?.outputTokens ?? (payload?.usage as Record<string, unknown>)?.outputTokens ?? 0) as number,
        model: (payload?.model ?? "") as string,
        provider: (payload?.provider ?? "") as string,
        durationMs: (payload?.durationMs ?? 0) as number,
        issueId: (payload?.issueId ?? "") as string,
        projectId: (payload?.projectId ?? "") as string,
        wakeReason: (payload?.wakeReason ?? "") as string,
      };

      const state = await loadState(companyId);
      recordRun(state, run, cfg.maxRecentRuns);
      await saveState(companyId, state);
    };

    ctx.events.on("agent.run.finished", (event) => handleRun(event, false));
    ctx.events.on("agent.run.failed", (event) => handleRun(event, true));

    // ══════════════════════════════════════════════════════════
    // JOB: Prune old records
    // ══════════════════════════════════════════════════════════

    ctx.jobs.register("audit-prune", async () => {
      let companyId = "";
      try {
        const stored = await ctx.state.get({ scopeKind: "instance", stateKey: "known-company-id" });
        if (stored && typeof stored === "string") companyId = stored;
      } catch { /* no company yet */ }

      if (!companyId) return;

      const state = await loadState(companyId);
      const cutoff = Date.now() - cfg.retentionDays * 24 * 60 * 60 * 1000;

      const before = state.recentRuns.length;
      state.recentRuns = state.recentRuns.filter(
        (r) => new Date(r.timestamp).getTime() > cutoff,
      );

      // Prune old day entries from cost stats
      const dayCutoff = new Date(cutoff).toISOString().substring(0, 10);
      for (const day of Object.keys(state.costStats.byDay)) {
        if (day < dayCutoff) delete state.costStats.byDay[day];
      }

      const pruned = before - state.recentRuns.length;
      if (pruned > 0) {
        await saveState(companyId, state);
        ctx.logger.info("Audit prune complete", { pruned, remaining: state.recentRuns.length });
      }
    });

    // ══════════════════════════════════════════════════════════
    // DATA HANDLERS — expose to UI
    // ══════════════════════════════════════════════════════════

    /** Cost overview for dashboard widget. */
    ctx.data.register("audit:cost-overview", async (params: Record<string, unknown>) => {
      const companyId = params.companyId as string;
      if (!companyId) return emptyCostStats();
      const state = await loadState(companyId);
      return {
        ...state.costStats,
        lastUpdatedAt: state.lastUpdatedAt,
        recentRunCount: state.recentRuns.length,
      };
    });

    /** Recent runs list (with optional filters). */
    ctx.data.register("audit:recent-runs", async (params: Record<string, unknown>) => {
      const companyId = params.companyId as string;
      if (!companyId) return [];
      const state = await loadState(companyId);

      let runs = state.recentRuns;

      // Optional agent filter
      const agentId = params.entityId as string;
      if (agentId) {
        runs = runs.filter((r) => r.agentId === agentId);
      }

      // Optional search
      const query = (params.query as string || "").toLowerCase();
      if (query) {
        runs = runs.filter(
          (r) =>
            r.summary.toLowerCase().includes(query) ||
            r.agentName.toLowerCase().includes(query) ||
            r.errorMessage.toLowerCase().includes(query),
        );
      }

      return runs.slice(0, 50);
    });

    /** Export audit data as JSON. */
    ctx.data.register("audit:export", async (params: Record<string, unknown>) => {
      const companyId = params.companyId as string;
      if (!companyId) return { error: "No company context" };
      const state = await loadState(companyId);
      return {
        exportedAt: new Date().toISOString(),
        companyId,
        totalRuns: state.costStats.totalRuns,
        totalCostUsd: state.costStats.totalCostUsd,
        runs: state.recentRuns,
        costStats: state.costStats,
      };
    });
  },

  async onHealth() {
    return { status: "ok", message: "Audit plugin running" };
  },
});

export default plugin;
startWorkerRpcHost({ plugin });
