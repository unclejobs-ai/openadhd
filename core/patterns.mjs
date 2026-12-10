// Adaptive Behavioral Pattern Engine for openadhd.
// 100% local, deterministic, zero external dependencies.
// Observes the home records and .openadhd logs to detect three recurring builder patterns (failure loop, pull storm, unclosed NOW)
// and adapt nudges/coaching mode without ever overriding human authority.
import fs from "node:fs";
import path from "node:path";
import { resolveLang } from "./i18n.mjs";
import { threadsOf, currentThread } from "./thread.mjs";
import { openParked } from "./parked.mjs";
import { readEvents, readSession } from "./state.mjs";

const HOUR = 3600000;
const DAY = 86400000;
const MODE_PRIORITY = ["recover", "narrow", "focus"];

function readJson(file, fallback = null) {
  try { return JSON.parse(fs.readFileSync(file, "utf8")); } catch { return fallback; }
}
function readJsonl(file) {
  try {
    return fs.readFileSync(file, "utf8").split("\n").filter(Boolean).map((l) => {
      try { return JSON.parse(l); } catch { return null; }
    }).filter(Boolean);
  } catch {
    return [];
  }
}
function countNotNow(root) {
  try {
    return openParked({ root, cwd: root, session: "" }).length;
  } catch {
    return 0;
  }
}
function parseMs(iso) {
  const m = Date.parse(iso || "");
  return Number.isFinite(m) ? m : null;
}

/** Normalize a shell command into a stable signature for failure-loop detection. */
export function normalizeCommandSig(cmd = "") {
  const cleaned = String(cmd).trim().replace(/\s+/g, " ");
  if (!cleaned) return "";
  const firstSeg = cleaned.split(/\s*(?:&&|\|\||;|\|)\s*/)[0].trim();
  const tokens = firstSeg.split(" ").filter(Boolean);
  if (!tokens.length) return "";
  // Skip leading env assignments like FOO=1
  let i = 0;
  while (i < tokens.length && /^[A-Za-z_][A-Za-z0-9_]*=/.test(tokens[i])) i++;
  const head = tokens.slice(i, i + 2).join(" ");
  return (head || tokens[0]).slice(0, 60);
}

function localizeSignal(id, meta, lang) {
  const ko = lang === "ko";
  switch (id) {
    case "failure_loop":
      return {
        short: ko ? `'${meta.sig}' ${meta.count}회 연속 실패` : `'${meta.sig}' failed ${meta.count}x in a row`,
        action: ko ? "같은 명령 재시도 중단 → 전체 오류·공식 문서 읽기 또는 최소 재현" : "stop retrying -> read the full error and the docs, or build a minimal repro",
      };
    case "pull_storm":
      return {
        short: ko ? `24시간 새 끌림 ${meta.count}건` : `${meta.count} pulls in 24h`,
        action: ko ? "NOT NOW 일괄 보류, 현재 NOW 25분 집중" : "park pulls in NOT NOW, hold NOW 25m",
      };
    case "unclosed_now":
      return {
        short: ko
          ? (meta.overwrites >= 2 ? `NOW ${meta.overwrites}회 미마감 교체` : `NOW ${meta.ageHours}시간 미마감`)
          : (meta.overwrites >= 2 ? `NOW swapped ${meta.overwrites}x unclosed` : `NOW open ${meta.ageHours}h`),
        action: ko ? "30분 단위로 쪼개거나 done/not 마감" : "shrink to 30m slice or close done/not",
      };
    default:
      return { short: id, action: "" };
  }
}

/**
 * Analyze local history into deterministic behavioral signals.
 * Never throws; returns empty signals on missing state.
 */
export function analyzePatterns(root, opts = {}) {
  const lang = resolveLang(opts.lang);
  const nowMs = typeof opts.nowMs === "number" ? opts.nowMs : Date.now();
  const base = {
    version: 1,
    mode: "focus",
    signals: [],
    rhythm: {
      nowCompletionRate: null,
      nowDone14d: 0,
      nowNot14d: 0,
      pulls24h: 0,
      pulls7d: 0,
      pullToNowRatio: null,
      topRecurringRules: [],
      notnowCount: 0,
      lessonsCount: 0,
      recommendedMode: "focus",
    },
    compassLine: null,
  };
  if (!root) return base;

  try {
    const k = (f) => path.join(root, ".openadhd", f);
    const state = readJson(k("state.json"), null);
    if (!state) return base;

    // Rows of this repo (old root rows, then home rows); the streak and the loop fallback are this session's only.
    const events = readEvents(root, { tailBytes: 4 << 20 });
    const session = readSession({ root, cwd: root, session: String(opts.session || "") });
    const mySession = String(opts.session || "");
    const threads = threadsOf({ root, cwd: root, session: mySession });
    const triageRows = readJsonl(k("triage.jsonl"));
    const lessonRows = readJsonl(k("lessons.jsonl"));
    const notnowCount = countNotNow(root);

    const signals = [];
    const pushSignal = (id, severity, mode, evidence, meta) => {
      const loc = localizeSignal(id, meta, lang);
      signals.push({ id, severity, mode, evidence, short: loc.short, action: loc.action });
    };

    // 1. failure_loop: >=3 consecutive failures of same command signature within 30m
    let failSig = "";
    let failCount = 0;
    const streak = session.failureStreak;
    if (streak && streak.count >= 3 && streak.lastAt) {
      const lm = parseMs(streak.lastAt);
      if (lm !== null && nowMs - lm <= 30 * 60000) {
        failSig = streak.sig || "command";
        failCount = streak.count;
      }
    }
    if (!failCount) {
      // Fallback: inspect tail of events.jsonl for consecutive tool-failure entries
      const recentFails = [];
      for (let i = events.length - 1; i >= 0; i--) {
        const e = events[i];
        if ((e.session || "") !== mySession) continue;
        if (e.rule === "tool-success") break;
        if (e.rule !== "tool-failure") continue;
        const em = parseMs(e.at);
        if (em === null || nowMs - em > 30 * 60000) break;
        recentFails.push(e);
      }
      if (recentFails.length >= 3) {
        const sig0 = recentFails[0].sig || "command";
        let streakLen = 0;
        for (const e of recentFails) {
          if ((e.sig || "command") === sig0) streakLen++;
          else break;
        }
        if (streakLen >= 3) {
          failSig = sig0;
          failCount = streakLen;
        }
      }
    }
    if (failCount >= 3) {
      pushSignal("failure_loop", "high", "recover", { sig: failSig, count: failCount }, { sig: failSig, count: failCount });
    }

    // 2. pull_storm: >=3 pulls in last 24h (dedupe pull-prompt events followed within 60s by triage.jsonl)
    const triageTimes = triageRows.map((r) => parseMs(r.at)).filter((m) => m !== null);
    const isDupPrompt = (evMs) => triageTimes.some((tm) => tm >= evMs && tm - evMs <= 60000);
    const extraPullEvents = (windowMs) => events.filter((e) => {
      if (e.rule !== "install-pull" && e.rule !== "pull-prompt") return false;
      const m = parseMs(e.at);
      if (m === null || nowMs - m > windowMs) return false;
      if (e.rule === "pull-prompt" && isDupPrompt(m)) return false;
      return true;
    }).length;
    const pulls24h = triageTimes.filter((m) => nowMs - m <= DAY).length + extraPullEvents(DAY);
    const pulls7d = triageTimes.filter((m) => nowMs - m <= 7 * DAY).length + extraPullEvents(7 * DAY);
    if (pulls24h >= 3) {
      pushSignal("pull_storm", "high", "focus", { pulls24h, pulls7d }, { count: pulls24h });
    }

    // 3. unclosed_now: active open NOW >24h OR >=2 unclosed overwrites in 24h
    // NOW is the current thread; a replaced thread is an overwrite (old rows: "now-overwrite").
    const openNow = currentThread({ root, cwd: root, session: mySession }, threads);
    const openAgeHours = openNow?.at ? Math.floor((nowMs - (parseMs(openNow.at) ?? nowMs)) / HOUR) : 0;
    const overwrites24h = events.filter((e) => (e.rule === "now-overwrite" || (e.rule === "outcome" && e.fired === "thread-set" && e.outcome === "replaced")) && (() => { const m = parseMs(e.at); return m !== null && nowMs - m <= DAY; })()).length;
    if ((openNow && openAgeHours >= 24) || overwrites24h >= 2) {
      pushSignal("unclosed_now", "medium", "narrow", { ageHours: openAgeHours, overwrites24h, thing: openNow?.text || "" }, { ageHours: openAgeHours, overwrites: overwrites24h });
    }

    // Rhythm metrics (last 14d)
    const recentClosed = threads.filter((th) => (th.closed === "done" || th.closed === "not") && (() => { const m = parseMs(th.closedAt || th.at); return m !== null && nowMs - m <= 14 * DAY; })());
    const nowDone14d = recentClosed.filter((th) => th.closed === "done").length;
    const nowNot14d = recentClosed.filter((th) => th.closed === "not").length;
    const nowCompletionRate = recentClosed.length ? Number((nowDone14d / recentClosed.length).toFixed(2)) : null;

    const recentTriage = triageRows.filter((r) => { const m = parseMs(r.at); return m !== null && nowMs - m <= 14 * DAY; });
    const pullToNowRatio = recentTriage.length
      ? Number((recentTriage.filter((r) => r.verdict === "now").length / recentTriage.length).toFixed(2))
      : null;

    const ruleCounts = {};
    for (const e of events) {
      if (!e.rule || e.rule === "tool-success") continue;
      ruleCounts[e.rule] = (ruleCounts[e.rule] || 0) + 1;
    }
    const topRecurringRules = Object.entries(ruleCounts)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 3)
      .map(([rule, count]) => ({ rule, count }));

    // Pick highest-priority mode & signal
    const sevRank = { high: 0, medium: 1, low: 2 };
    signals.sort((a, b) => (sevRank[a.severity] - sevRank[b.severity]) || (MODE_PRIORITY.indexOf(a.mode) - MODE_PRIORITY.indexOf(b.mode)));
    let mode = "focus";
    for (const m of MODE_PRIORITY) {
      if (signals.some((s) => s.mode === m)) { mode = m; break; }
    }

    const top = signals[0] || null;
    const compassLine = top
      ? (lang === "ko" ? `패턴(${top.id}): ${top.short} → ${top.action}` : `Pattern(${top.id}): ${top.short} -> ${top.action}`)
      : null;

    return {
      version: 1,
      mode,
      signals,
      rhythm: {
        nowCompletionRate,
        nowDone14d,
        nowNot14d,
        pulls24h,
        pulls7d,
        pullToNowRatio,
        topRecurringRules,
        notnowCount,
        lessonsCount: lessonRows.length,
        recommendedMode: mode,
      },
      compassLine,
    };
  } catch {
    return base;
  }
}
