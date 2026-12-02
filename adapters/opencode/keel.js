// Keel plugin for OpenCode (and OpenCode Rune's engine).
// Compass goes into the system prompt; guards run before tools; scope warnings are appended after tools.
// Installed as a symlink, so the import resolves to the real Keel checkout.
import { findRoot, isOff, compass, evaluateToolCall } from "../../core/keel.mjs";

export const KeelPlugin = async ({ directory }) => {
  const cwd = directory || process.cwd();
  return {
    "experimental.chat.system.transform": async (_input, output) => {
      try {
        const root = findRoot(cwd);
        if (root && !isOff(root)) output.system.push(compass(root));
      } catch {}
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
};
