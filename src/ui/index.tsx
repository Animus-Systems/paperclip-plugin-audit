import React from "react";
import { usePluginData, useHostContext } from "@paperclipai/plugin-sdk/ui";

interface CostOverview {
  totalCostUsd: number;
  totalRuns: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  recentRunCount: number;
  lastUpdatedAt: string;
  byAgent: Record<string, { costUsd: number; runs: number; name: string }>;
  byModel: Record<string, { costUsd: number; runs: number }>;
  byDay: Record<string, { costUsd: number; runs: number }>;
}

interface AuditRun {
  runId: string;
  agentId: string;
  agentName: string;
  timestamp: string;
  exitCode: number;
  summary: string;
  errorMessage: string;
  costUsd: number;
  model: string;
  durationMs: number;
}

const muted: React.CSSProperties = {
  color: "rgba(255,255,255,0.45)",
  fontSize: "0.8rem",
};

function formatCost(usd: number): string {
  if (usd < 0.01) return `$${usd.toFixed(4)}`;
  if (usd < 1) return `$${usd.toFixed(3)}`;
  return `$${usd.toFixed(2)}`;
}

function formatTokens(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(0)}K`;
  return String(n);
}

function timeAgo(iso: string): string {
  if (!iso) return "";
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return "just now";
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  if (diff < 86_400_000) return `${Math.floor(diff / 3_600_000)}h ago`;
  return `${Math.floor(diff / 86_400_000)}d ago`;
}

export function AuditCostWidget() {
  const context = useHostContext();
  const { data } = usePluginData<CostOverview>("audit:cost-overview", {
    companyId: context.companyId,
  });

  const stats = data ?? {
    totalCostUsd: 0,
    totalRuns: 0,
    totalInputTokens: 0,
    totalOutputTokens: 0,
    recentRunCount: 0,
    lastUpdatedAt: "",
    byAgent: {},
    byModel: {},
    byDay: {},
  };

  // Top 5 agents by cost
  const topAgents = Object.entries(stats.byAgent)
    .sort(([, a], [, b]) => b.costUsd - a.costUsd)
    .slice(0, 5);

  // Last 7 days trend
  const days = Object.entries(stats.byDay)
    .sort(([a], [b]) => b.localeCompare(a))
    .slice(0, 7)
    .reverse();

  return (
    <div style={{ padding: "1rem", display: "flex", flexDirection: "column", gap: "0.75rem" }}>
      {/* Summary stats */}
      <div style={{ display: "flex", gap: 16, flexWrap: "wrap" }}>
        <div>
          <div style={{ fontSize: "1.2rem", fontWeight: 600, color: "rgba(255,255,255,0.9)" }}>
            {formatCost(stats.totalCostUsd)}
          </div>
          <div style={muted}>total cost</div>
        </div>
        <div>
          <div style={{ fontSize: "1.2rem", fontWeight: 600, color: "rgba(255,255,255,0.9)" }}>
            {stats.totalRuns.toLocaleString()}
          </div>
          <div style={muted}>runs</div>
        </div>
        <div>
          <div style={{ fontSize: "1.2rem", fontWeight: 600, color: "rgba(255,255,255,0.9)" }}>
            {formatTokens(stats.totalInputTokens + stats.totalOutputTokens)}
          </div>
          <div style={muted}>tokens</div>
        </div>
      </div>

      {/* Top agents by cost */}
      {topAgents.length > 0 && (
        <div>
          <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "rgba(255,255,255,0.5)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>
            Top Agents by Cost
          </div>
          {topAgents.map(([id, agent]) => (
            <div key={id} style={{
              display: "flex", justifyContent: "space-between", alignItems: "center",
              padding: "3px 0", fontSize: "0.8rem",
              borderBottom: "1px solid rgba(255,255,255,0.04)",
            }}>
              <span style={{ color: "rgba(255,255,255,0.8)" }}>{agent.name}</span>
              <span style={muted}>{formatCost(agent.costUsd)} / {agent.runs} runs</span>
            </div>
          ))}
        </div>
      )}

      {/* Daily trend (simple text) */}
      {days.length > 0 && (
        <div>
          <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "rgba(255,255,255,0.5)", textTransform: "uppercase", letterSpacing: "0.05em", marginBottom: 4 }}>
            Daily Cost (last 7 days)
          </div>
          <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
            {days.map(([day, info]) => (
              <div key={day} style={{
                padding: "4px 8px", borderRadius: 4,
                background: "rgba(99,102,241,0.1)",
                fontSize: "0.75rem",
                color: "rgba(255,255,255,0.7)",
              }}>
                {day.substring(5)} {formatCost(info.costUsd)}
              </div>
            ))}
          </div>
        </div>
      )}

      {stats.lastUpdatedAt && (
        <div style={{ ...muted, fontSize: "0.7rem" }}>
          Updated: {timeAgo(stats.lastUpdatedAt)} | {stats.recentRunCount} runs tracked
        </div>
      )}
    </div>
  );
}

export function AuditAgentTab() {
  const context = useHostContext();
  const { data } = usePluginData<AuditRun[]>("audit:recent-runs", {
    companyId: context.companyId,
    entityId: context.entityId,
  });

  const runs = data ?? [];

  if (runs.length === 0) {
    return (
      <div style={{ padding: "1rem", ...muted, fontStyle: "italic" }}>
        No run history yet for this agent.
      </div>
    );
  }

  return (
    <div style={{ padding: "1rem", display: "flex", flexDirection: "column", gap: "0.5rem" }}>
      <div style={{ fontSize: "0.75rem", fontWeight: 600, color: "rgba(255,255,255,0.5)", textTransform: "uppercase", letterSpacing: "0.05em" }}>
        Recent Runs ({runs.length})
      </div>
      {runs.slice(0, 20).map((run) => (
        <div key={run.runId} style={{
          padding: "8px 0",
          borderBottom: "1px solid rgba(255,255,255,0.04)",
          fontSize: "0.8rem",
        }}>
          <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
            <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <span style={{
                display: "inline-block", width: 6, height: 6, borderRadius: "50%",
                background: run.exitCode === 0 ? "rgb(34,197,94)" : "rgb(239,68,68)",
              }} />
              <span style={{ color: "rgba(255,255,255,0.7)" }}>{timeAgo(run.timestamp)}</span>
              {run.costUsd > 0 && (
                <span style={{ color: "rgba(255,255,255,0.4)", fontSize: "0.7rem" }}>
                  {formatCost(run.costUsd)}
                </span>
              )}
              {run.model && (
                <span style={{
                  padding: "1px 5px", borderRadius: 3, fontSize: "0.65rem",
                  background: "rgba(99,102,241,0.15)", color: "rgba(165,168,255,0.8)",
                }}>
                  {run.model.split("/").pop()}
                </span>
              )}
            </span>
          </div>
          {run.summary && (
            <div style={{ color: "rgba(255,255,255,0.5)", marginTop: 2, fontSize: "0.75rem", lineHeight: "1.3" }}>
              {run.summary.substring(0, 200)}{run.summary.length > 200 ? "..." : ""}
            </div>
          )}
          {run.errorMessage && (
            <div style={{ color: "rgb(252,165,165)", marginTop: 2, fontSize: "0.75rem" }}>
              {run.errorMessage.substring(0, 150)}
            </div>
          )}
        </div>
      ))}
    </div>
  );
}
