// open-adhd extension for Pi (pi-mono) and Oh My Pi (omp). Plain TypeScript, Node built-ins only.
// tool_call blocks irreversible / heavy / frozen writes (both hosts).
// tool_result appends soft warnings (heavy, install, scope, no bet) to the finished call's result.
// before_agent_start adds the compass once per session: Pi passes systemPrompt as a string, omp as string[].
// Installed as a symlink; omp imports the real path. Pi loads through jiti — if the import fails there,
// copy the core/ folder next to this file (see DESIGN.md).
import { findRoot, isOff, compass, evaluateToolCall } from "../../core/openadhd.mjs";

interface ToolCallEvent { toolName: string; input: unknown }
interface TextContent { type: "text"; text: string }
interface ToolResultEvent { toolName: string; input: unknown; content?: unknown[]; structuredContent?: unknown; isError?: boolean }
interface StartEvent { systemPrompt?: string | string[]; systemPromptOptions?: { sections?: Record<string, string> } }
// Pi (docs/extensions.md, ctx.sessionManager): handlers get (event, ctx); getSessionId() names the session, so
// records, failure streaks and warning dedupe are kept per session. omp may pass no ctx: then the repo is the scope.
interface HandlerContext { sessionManager?: { getSessionId?: () => string } }
const sessionOf = (ctx?: HandlerContext): string => {
  try { const id = ctx?.sessionManager?.getSessionId?.(); return typeof id === "string" ? id : ""; } catch { return ""; }
};
interface HostAPI {
  on(event: string, handler: (event: any, ctx?: any) => any): void;
}

export default function openadhd(pi: HostAPI): void {
  pi.on("tool_call", (event: ToolCallEvent, ctx?: HandlerContext) => {
    try {
      // blocksOnly: soft warnings are left for tool_result, so their 6 h dedupe stamp is set only when they are delivered.
      const v = evaluateToolCall({ tool: event.toolName, input: event.input as Record<string, unknown>, cwd: process.cwd(), blocksOnly: true, session: sessionOf(ctx) });
      if (v.block) return { block: true, reason: v.block };
      return undefined;
    } catch {
      return undefined;
    }
  });
  pi.on("tool_result", (event: ToolResultEvent, ctx?: HandlerContext) => {
    try {
      // Pi (docs/extensions.md, tool_result): a handler may return a content patch for the call that just finished.
      // Appending one text block to this result reaches the model without touching the system prompt or earlier
      // turns. structuredContent is passed through because replacing content alone drops it.
      if (event.isError || !Array.isArray(event.content)) return undefined;
      const v = evaluateToolCall({ tool: event.toolName, input: event.input as Record<string, unknown>, cwd: process.cwd(), session: sessionOf(ctx) });
      if (!v.warn) return undefined;
      const note: TextContent = { type: "text", text: v.warn };
      return { content: [...event.content, note], structuredContent: event.structuredContent };
    } catch {
      return undefined;
    }
  });
  // The compass names the thread, which can change mid-session. It is computed once per session (once per process when
  // the host gives no session id) and the same text is given on every later run, so the system prompt is never
  // rewritten between requests: no section patch, no whole-prompt replacement after the first.
  const shown = new Map<string, string>();
  pi.on("before_agent_start", (event: StartEvent, ctx?: HandlerContext) => {
    try {
      const root = findRoot(process.cwd());
      if (!root || isOff(root)) return undefined;
      const session = sessionOf(ctx);
      const key = `${session}\0${root}`;
      const c = shown.get(key) ?? compass(root, { session });
      shown.set(key, c);
      // Pi (docs/extensions.md, before_agent_start): editing systemPromptOptions.sections lets Pi patch only the
      // changed section with an appended system message; the frozen text above means it never changes after the first.
      // Returning systemPrompt replaces the whole prompt — kept only as the fallback for hosts without sections (omp).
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
