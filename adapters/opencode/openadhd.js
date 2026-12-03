// open-adhd plugin for OpenCode. One default export serves both plugin APIs:
// V2 (OpenCode 2.x) reads { id, setup(ctx) }; V1 (1.18.29+) calls server().
// Installed as a symlink; relative imports resolve against the real open-adhd checkout.
import { findRoot, isOff, compass, evaluateToolCall, recordToolResult } from "../../core/openadhd.mjs";

function compassFor(cwd) {
  try {
    const root = findRoot(cwd);
    return root && !isOff(root) ? compass(root) : "";
  } catch {
    return "";
  }
}

async function setup(ctx) {
  if (!ctx?.tool?.hook) return;
  const cwd = ctx.location?.directory || process.cwd();
  let lastCompass = "";
  await ctx.tool.hook("execute.before", (e) => {
    const v = evaluateToolCall({ tool: e.tool, input: e.input, cwd, blocksOnly: true });
    if (v.block) throw new Error(v.block);
  });
  await ctx.tool.hook("execute.after", (e) => {
    try {
      const err = e.status && e.status !== "completed" ? String(e.error || e.status) : "";
      const r = recordToolResult({ tool: e.tool, input: e.input, error: err, cwd });
      if (e.status !== "completed" || !e.result) return;
      const v = evaluateToolCall({ tool: e.tool, input: e.input, cwd });
      const notes = [v.warn, r.warn].filter(Boolean).join("\n\n");
      if (notes && typeof e.result.output === "string") e.result = { ...e.result, output: e.result.output + "\n\n" + notes };
    } catch {}
  });
  if (ctx.session?.hook) {
    await ctx.session.hook("context", (e) => {
      const c = compassFor(cwd);
      if (!c) return;
      if (c === lastCompass && e.system?.some?.((p) => p?.text === c)) return;
      lastCompass = c;
      e.system?.push?.({ type: "text", text: c });
    });
  }
}

async function server({ directory } = {}) {
  const cwd = directory || process.cwd();
  return {
    "experimental.chat.system.transform": async (_input, output) => {
      const c = compassFor(cwd);
      if (c) output.system.push(c);
    },
    "tool.execute.before": async (input, output) => {
      const v = evaluateToolCall({ tool: input.tool, input: output.args, cwd, blocksOnly: true });
      if (v.block) throw new Error(v.block);
    },
    "tool.execute.after": async (input, output) => {
      try {
        const err = output?.error ? String(output.error) : "";
        const r = recordToolResult({ tool: input.tool, input: input.args, error: err, cwd });
        const v = evaluateToolCall({ tool: input.tool, input: input.args, cwd });
        const notes = [v.warn, r.warn].filter(Boolean).join("\n\n");
        if (notes && typeof output.output === "string") output.output += "\n\n" + notes;
      } catch {}
    },
  };
}

export default { id: "open-adhd", setup, server };
