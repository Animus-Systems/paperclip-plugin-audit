import type { PaperclipPluginManifestV1 } from "@paperclipai/plugin-sdk";

const manifest: PaperclipPluginManifestV1 = {
  id: "animusystems.audit",
  apiVersion: 1,
  version: "0.1.0",
  displayName: "Run Audit & Replay",
  description:
    "Comprehensive audit trail — cost analytics per agent/department, run search, and compliance export.",
  author: "Animus Systems",
  categories: ["automation"],

  capabilities: [
    "events.subscribe",
    "plugin.state.read",
    "plugin.state.write",
    "agents.read",
    "issues.read",
    "projects.read",
    "activity.log.write",
    "jobs.schedule",
    "ui.dashboardWidget.register",
    "ui.detailTab.register",
  ],

  instanceConfigSchema: {
    type: "object",
    properties: {
      enabled: {
        type: "boolean",
        title: "Enable Audit Trail",
        default: true,
      },
      maxRecentRuns: {
        type: "number",
        title: "Max Recent Runs",
        description: "Number of recent runs to keep in plugin state (older runs are pruned)",
        default: 500,
      },
      retentionDays: {
        type: "number",
        title: "Retention Days",
        description: "How many days to retain run records (for compliance)",
        default: 365,
      },
    },
  },

  entrypoints: {
    worker: "./dist/worker.js",
    ui: "./dist/ui",
  },

  jobs: [
    {
      jobKey: "audit-prune",
      displayName: "Audit Data Prune",
      description: "Prunes old audit records beyond retention period",
      schedule: "0 4 * * *",
    },
  ],

  ui: {
    slots: [
      {
        type: "dashboardWidget",
        id: "audit-cost-overview",
        displayName: "Cost Overview",
        exportName: "AuditCostWidget",
      },
      {
        type: "detailTab",
        id: "audit-agent-runs",
        displayName: "Run History",
        exportName: "AuditAgentTab",
        entityTypes: ["agent"],
        order: 30,
      },
    ],
  },
};

export default manifest;
