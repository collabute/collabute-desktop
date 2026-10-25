/**
 * L0 check for Flow's local agents, outside Electron.
 *   bun scripts/local-agents-l0.ts [codex|claude|grok ...]
 * Runs real tasks on your own Codex / Claude / Grok logins (small ones).
 */
import { writeFile } from "node:fs/promises";
import { runL0Check } from "../src/main/services/local-agents/l0-check";
import { LocalAgentsService } from "../src/main/services/local-agents/local-agents-service";
import type { LocalAgentId } from "../src/main/services/local-agents/types";

const agents = process.argv.slice(2) as LocalAgentId[];
const reports = await runL0Check(
  new LocalAgentsService(),
  agents.length ? { agents } : {}
);
const out = "/tmp/flow-l0-report.json";
await writeFile(out, JSON.stringify(reports, null, 2));
console.log(`\nReport: ${out}`);
process.exit(reports.every((r) => r.scenarios.every((s) => s.passed)) ? 0 : 1);
