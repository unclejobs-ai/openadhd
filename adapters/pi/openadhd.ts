// open-adhd extension for Pi (pi-mono) and Oh My Pi (omp). Plain TypeScript, Node built-ins only.
// tool_call blocks irreversible / heavy / frozen writes (both hosts).
// before_agent_start adds the adaptive compass: Pi passes systemPrompt as a string, omp as string[].
// Installed as a symlink; omp imports the real path. Pi loads through jiti — if the import fails there,
// copy core/openadhd.mjs next to this file (see DESIGN.md).
import { findRoot, isOff, compass, evaluateToolCall } from "../../core/openadhd.mjs";

interface ToolCallEvent { toolName: string; input: unknown }
interface StartEvent { systemPrompt?: string | string[] }
interface HostAPI {
  on(event: string, handler: (event: any) => any): void;
}

export default function open-adhd(pi: HostAPI): void {
  pi.on("tool_call", (event: ToolCallEvent) => {
    try {
      const v = evaluateToolCall({ tool: event.toolName, input: event.input as Record<string, unknown>, cwd: process.cwd() });
      if (v.block) return { block: true, reason: v.block };
      return undefined;
    } catch {
      return undefined;
    }
  });
  pi.on("before_agent_start", (event: StartEvent) => {
    try {
      const root = findRoot(process.cwd());
      if (!root || isOff(root)) return undefined;
      const c = compass(root);
      if (Array.isArray(event.systemPrompt)) return { systemPrompt: [...event.systemPrompt, c] };
      if (typeof event.systemPrompt === "string") return { systemPrompt: event.systemPrompt + "\n\n" + c };
      return undefined;
    } catch {
      return undefined;
    }
  });
}
