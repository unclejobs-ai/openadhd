// openadhd plugin for OpenCode. One default export serves both plugin APIs:
// V2 (OpenCode 2.x) reads { id, setup(ctx) }; V1 (1.18.29+) calls server().
// Installed as a symlink; relative imports resolve against the real openadhd checkout.
import { findRoot, isOff, compass, evaluateToolCall } from "../../core/openadhd.mjs";

function compassFor(cwd) {
  try {
    const root = findRoot(cwd);
    return root && !isOff(root) ? compass(root) : "";
  } catch {
    return "";
  }
}

async function setup(ctx) {
  if (!ctx?.tool?.hook) return; // registration-only host
  const cwd = ctx.location?.directory || process.cwd();
  let lastCompass = "";
  await ctx.tool.hook("execute.before", (e) => {
    const v = evaluateToolCall({ tool: e.tool, input: e.input, cwd });
    if (v.block) throw new Error(v.block); // V2 turns this into the tool's error result
  });
  await ctx.tool.hook("execute.after", (e) => {
    try {
      if (e.status !== "completed" || !e.result) return;
      const v = evaluateToolCall({ tool: e.tool, input: e.input, cwd });
      if (v.warn && typeof e.result.output === "string") e.result = { ...e.result, output: e.result.output + "\n\n" + v.warn };
    } catch {}
  });
  if (ctx.session?.hook) {
    await ctx.session.hook("context", (e) => {
      const c = compassFor(cwd);
      if (!c) return;
      // Only add the compass when it changed since the last request in this process.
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
      const v = evaluateToolCall({ tool: input.tool, input: output.args, cwd });
      if (v.block) throw new Error(v.block);
    },
    "tool.execute.after": async (input, output) => {
      try {
        const v = evaluateToolCall({ tool: input.tool, input: input.args, cwd });
        if (v.warn && typeof output.output === "string") output.output += "\n\n" + v.warn;
      } catch {}
    },
  };
}

export default { id: "openadhd", setup, server };
