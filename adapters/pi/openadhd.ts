// open-adhd extension for Pi (pi-mono) and Oh My Pi (omp). Plain TypeScript, Node built-ins only.
// tool_call blocks irreversible / heavy / frozen writes (both hosts).
// before_agent_start adds the adaptive compass: Pi passes systemPrompt as a string, omp as string[].
// Installed as a symlink; omp imports the real path. Pi loads through jiti — if the import fails there,
// copy core/openadhd.mjs next to this file (see DESIGN.md).
import { findRoot, isOff, compass, evaluateToolCall } from "../../core/openadhd.mjs";

interface ToolCallEvent { toolName: string; input: unknown }
interface StartEvent { systemPrompt?: string | string[]; systemPromptOptions?: { sections?: Record<string, string> } }
interface HostAPI {
  on(event: string, handler: (event: any) => any): void;
}

export default function openadhd(pi: HostAPI): void {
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
      // Pi (docs/extensions.md, before_agent_start): editing systemPromptOptions.sections lets Pi patch only the
      // changed section with an appended system message, so the cached prefix and thinking blocks stay valid.
      // Returning systemPrompt replaces the whole prompt (a cache miss whenever the compass changes) — kept only
      // as the fallback for hosts without sections (omp).
      const sections = event.systemPromptOptions?.sections;
      if (sections && typeof sections === "object") { sections["open-adhd"] = c; return undefined; }
      if (Array.isArray(event.systemPrompt)) return { systemPrompt: [...event.systemPrompt, c] };
      if (typeof event.systemPrompt === "string") return { systemPrompt: event.systemPrompt + "\n\n" + c };
      return undefined;
    } catch {
      return undefined;
    }
  });
}
