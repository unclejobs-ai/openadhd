// open-adhd core · bet scope: glob matching of edited paths against the active bet.


function globToRe(g) {
  const esc = g.replace(/[.+^${}()|[\]\\]/g, "\\$&").replace(/\*\*/g, "\u0000").replace(/\*/g, "[^/]*").replace(/\u0000/g, ".*");
  return new RegExp("^" + esc + (g.endsWith("/") ? ".*" : "(/.*)?") + "$");
}
export function matchPaths(files = [], globs = []) {
  const res = globs.map((g) => globToRe(String(g)));
  const inside = [];
  const outside = [];
  for (const f of files) {
    const norm = String(f).replace(/^\.\//, "");
    if (!res.length || res.some((re) => re.test(norm))) inside.push(norm);
    else outside.push(norm);
  }
  return { inside, outside };
}
export function insideBets(rel, bets) {
  const pats = bets.flatMap((b) => b.paths || []);
  if (!pats.length) return null;
  return pats.some((p) => globToRe(p).test(rel));
}
export const ALWAYS_OK = /^(\.openadhd\/(?!off)|docs?\/|README|CHANGELOG|AGENTS\.md|CLAUDE\.md|\.github\/)/i;
