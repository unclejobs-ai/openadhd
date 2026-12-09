// open-adhd core · compass text and status snapshot. Split out of openadhd.mjs; the entry file re-exports everything here.
import fs from "node:fs";
import { resolveLang, stageLabel, t } from "./i18n.mjs";
import { analyzePatterns } from "./patterns.mjs";
import { VERSION, STAGES, kpath, load, days } from "./state.mjs";
import { nowThing } from "./work.mjs";
import { currentThread } from "./thread.mjs";
import { check, gate } from "./check.mjs";

// ---------- compass (facts, short, KV-cache friendly) ----------
export function compass(root, { lang = resolveLang(), includePattern = true, session = "" } = {}) {
  const s = load(root);
  const ns = s.northStar?.sentence || "";
  const active = s.bets.filter((b) => b.status === "active");
  const queued = s.bets.filter((b) => b.status === "queued").length;
  const parked = (fs.existsSync(kpath(root, "notnow.md")) ? fs.readFileSync(kpath(root, "notnow.md"), "utf8").match(/^- /gm) || [] : []).length;
  const bet = active.map((b) => {
    const left = b.due ? Math.ceil(days(new Date(b.due) - Date.now())) : null;
    const due = left === null ? "" : left < 0 ? ` · ${t("dueOverdue", { n: -left }, lang)}` : ` · ${t("dueLeft", { n: left }, lang)}`;
    return `${b.id} ${b.title}${b.paths?.length ? ` (${b.paths.join(", ")})` : ""}${due}`;
  }).join(" / ") || t("none", {}, lang);
  const idx = STAGES.indexOf(s.stage) >= 0 ? STAGES.indexOf(s.stage) + " " : "";
  const nonGoals = s.nonGoals?.length ? t("compassNonGoals", { items: s.nonGoals.slice(0, 3).join(" · ") }, lang) : "";
  const out = [
    t("compassLine1", { name: s.name, idx, stage: stageLabel(s.stage, lang), north: ns || t("notSet", {}, lang) }, lang),
    t("compassLine2", { bet, queued, parked, nonGoals }, lang),
    t("compassLine3", { now: nowThing({ root, cwd: root, session }) || t("noNowHint", {}, lang) }, lang),
  ];
  if (includePattern) {
    const pat = analyzePatterns(root, { lang, session });
    if (pat.compassLine) out.push(pat.compassLine);
  }
  return out.join("\n");
}

function fileSig(file) {
  try { const st = fs.statSync(file); return `${st.mtimeMs}:${st.size}`; } catch { return ""; }
}
export function compassHash(root, { session = "" } = {}) {
  try {
    const patIds = analyzePatterns(root, { session }).signals.map((s) => s.id).join(",");
    return `${fileSig(kpath(root, "state.json"))}|${currentThread({ root, cwd: root, session })?.id || ""}|${patIds}`;
  } catch {
    return "";
  }
}

export function statusSnapshot(root, { includeCheck = false, includePatterns = true, lang = resolveLang() } = {}) {
  const s = load(root);
  const activeBet = s.bets.find((b) => b.status === "active") || null;
  const queuedBets = s.bets.filter((b) => b.status === "queued");
  const snap = {
    version: VERSION,
    root,
    lang: resolveLang(lang),
    compass: compass(root, { lang, includePattern: includePatterns }),
    stage: s.stage,
    stageLabel: stageLabel(s.stage, lang),
    northStar: s.northStar,
    nonGoals: s.nonGoals || [],
    channel: s.channel || "",
    now: nowThing(root) || null,
    activeBet,
    queuedBets,
    gate: gate(root, undefined, { lang }),
  };
  if (includePatterns) snap.patterns = analyzePatterns(root, { lang });
  if (includeCheck) snap.check = check(root, { lang });
  return snap;
}
