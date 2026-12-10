// open-adhd core · bet scope: glob matching of edited paths against the active bet.


function globToRe(g) {
  const esc = g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, "\u0000").replace(/\*/g, "[^/]*").replace(/\u0000/g, ".*");
  return new RegExp("^" + esc + (g.endsWith("/") ? ".*" : "(/.*)?") + "$");
}
export function insideBets(rel, bets) {
  const pats = bets.flatMap((b) => b.paths || []);
  if (!pats.length) return null;
  return pats.some((p) => globToRe(p).test(rel));
}
export const ALWAYS_OK = /^(\.openadhd\/(?!off)|docs?\/|README|CHANGELOG|AGENTS\.md|CLAUDE\.md|\.github\/)/i;
