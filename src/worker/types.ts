/** A single audited run record. */
export interface AuditRunRecord {
  runId: string;
  agentId: string;
  agentName: string;
  timestamp: string;
  exitCode: number;
  summary: string;
  errorMessage: string;
  costUsd: number;
  inputTokens: number;
  outputTokens: number;
  model: string;
  provider: string;
  durationMs: number;
  issueId: string;
  projectId: string;
  wakeReason: string;
}

/** Aggregated cost stats. */
export interface CostStats {
  totalCostUsd: number;
  totalRuns: number;
  totalInputTokens: number;
  totalOutputTokens: number;
  byAgent: Record<string, { costUsd: number; runs: number; name: string }>;
  byModel: Record<string, { costUsd: number; runs: number }>;
  byDay: Record<string, { costUsd: number; runs: number }>;
}

/** Full audit state for a company. */
export interface AuditState {
  recentRuns: AuditRunRecord[];
  costStats: CostStats;
  lastUpdatedAt: string;
}

/** Plugin configuration. */
export interface AuditConfig {
  enabled: boolean;
  maxRecentRuns: number;
  retentionDays: number;
}
