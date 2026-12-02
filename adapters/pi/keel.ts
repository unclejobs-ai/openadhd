// Keel extension for Pi / Oh My Pi (omp). Plain TypeScript, Node built-ins only.
// tool_call: block irreversible / heavy / frozen writes. before_agent_start: add the compass when the host allows it.
// Installed as a symlink, so the import resolves to the real Keel checkout.
import { findRoot, isOff, compass, evaluateToolCall } from "../../core/keel.mjs";

interface ToolCallEvent { toolName: string; input: unknown }
interface StartEvent { systemPrompt?: string; prompt?: string }
interface HostAPI {
  on(event: "tool_call", handler: (event: ToolCallEvent) => { block: true; reason: string } | undefined): void;
  on(event: "before_agent_start", handler: (event: StartEvent) => { systemPrompt?: string } | undefined): void;
}

export default function keel(pi: HostAPI): void {
  pi.on("tool_call", (event) => {
    try {
      const v = evaluateToolCall({ tool: event.toolName, input: event.input as Record<string, unknown>, cwd: process.cwd() });
      return v.block ? { block: true, reason: v.block } : undefined;
    } catch {
      return undefined;
    }
  });
  pi.on("before_agent_start", (event) => {
    try {
      const root = findRoot(process.cwd());
      if (!root || isOff(root) || typeof event.systemPrompt !== "string") return undefined;
      return { systemPrompt: event.systemPrompt + "\n\n" + compass(root) };
    } catch {
      return undefined;
    }
  });
}
