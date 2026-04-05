# paperclip-plugin-audit

Run audit trail and cost analytics for [Paperclip](https://github.com/paperclipai/paperclip). Tracks every agent run with cost, tokens, model, and duration. Provides per-agent and per-department cost breakdowns, searchable run history, and compliance export.

## Features

- **Cost analytics** — per-agent, per-model, per-day cost breakdowns with trend data
- **Run history** — searchable log of all agent runs with status, cost, summary, and errors
- **Dashboard widget** — total cost, top agents by spend, 7-day cost trend
- **Agent detail tab** — per-agent run history with status indicators
- **Compliance export** — JSON export of all run data for audit/tax records
- **Daily prune job** — removes records beyond configurable retention period
- **Agent run tracking** — subscribes to `agent.run.finished` and `agent.run.failed` events

## Installation

Install via the Paperclip plugin UI or symlink for local development:

```bash
# In your plugins package.json
"@animusystems/paperclip-plugin-audit": "file:path/to/paperclip-plugin-audit"
```

## Configuration

| Setting | Default | Description |
|---------|---------|-------------|
| `enabled` | `true` | Master toggle |
| `maxRecentRuns` | `500` | Number of recent runs to keep in plugin state |
| `retentionDays` | `365` | Days to retain run records (for compliance) |

## UI Components

- **Cost Overview** (dashboard widget) — total cost, runs, tokens, top agents, daily trend
- **Run History** (agent detail tab) — per-agent run timeline with status, cost, model, summary

## Development

```bash
npm install
npm run build
npm run typecheck
```

## License

MIT
