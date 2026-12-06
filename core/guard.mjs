// open-adhd core · shell command guard. Three parts:
// 1. `legacyCheck` is the original text check, unchanged. Whatever it blocks stays blocked unless
// 2. `allowlisted` proves the block came only from prose in a plainly understood command (commit messages, search
//    patterns, echo text, comments, a marker on another line), and
// 3. `detect` adds what the text check misses: quoting, wrappers, interpreters, xargs/find -exec, cd, ~user.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DESTRUCTIVE, KILL_SWITCH_TOUCH, segments, forbiddenTarget, gitRoot } from "./commands.mjs";
import { lex, decodeEscapes, ansiC, afterLeaders } from "./shell.mjs";

/** The original (text-based) shell check. Returns null or { rule, what, target }. */
export function legacyCheck(cmd, cwd, root) {
  if (KILL_SWITCH_TOUCH.test(cmd)) return { rule: "killswitch" };
  const { confirmed, parts } = segments(cmd);
  for (const seg of parts) {
    const hit = DESTRUCTIVE.map((d) => ({ d, m: seg.match(d.re) })).find((x) => x.m);
    if (!hit) continue;
    const target = (hit.d.target(hit.m) || "").trim();
    if (/^rm|find/.test(hit.d.what) || hit.d.what === "xargs rm") {
      const bad = target ? forbiddenTarget(target, cwd, root, hit.d.what === "find -delete") : "";
      if (bad) return { rule: "forbidden-delete", target: bad };
    }
    const ok = confirmed && (target ? target.split(/\s+/).filter((x) => x && !x.startsWith("-")).every((x) => confirmed.includes(x.replace(/^["']|["']$/g, ""))) : confirmed.length >= 3);
    if (!ok) return { rule: "irreversible", what: hit.d.what, target };
  }
  return null;
}

// ---------- allowlist: prose positions of plainly understood commands ----------

const SEARCH = new Set(["grep", "egrep", "fgrep", "rg", "ag", "ack"]);
const VIEW = new Set(["cat", "head", "tail", "wc", "ls", "stat", "file", "test"]);
// Commands prose may be piped into: they only print or copy text, and each one has its own allowlist rule.
const SINK = new Set(["wc", "pbcopy", "head", "tail", "grep", "egrep", "fgrep", "rg", "cat", "jq"]);
const XARGS_SHORT = "IJLnPsEdaRS";
// Long options that take the next word. --replace, --eof and --max-lines take only an attached =value.
const XARGS_LONG = ["max-args", "max-procs", "delimiter", "arg-file", "max-chars", "process-slot-var"];
const GIT_VALUE = /^(-C|-c|--git-dir|--work-tree|--namespace|--exec-path|--super-prefix|--config-env)$/;

const isOpt = (v) => v.startsWith("-") && v !== "-";
const before = (words, stop = "--") => { const k = words.findIndex((w) => w.value === stop); return k < 0 ? words : words.slice(0, k); };
const range = (from, to) => Array.from({ length: Math.max(0, to - from) }, (_, k) => from + k);

/**
 * The first letter of a short-option bundle that takes a value: { ch, rest }, where rest is the value written in the
 * same word ("" when the value is the next word). null when no letter of the bundle takes a value.
 */
function shortValue(v, letters, optional = {}) {
  if (!/^-[^-]/.test(v)) return null;
  for (let j = 1; j < v.length; j++) {
    if (letters.includes(v[j])) return { ch: v[j], rest: v.slice(j + 1) };
    // A letter with an optional value (`-0777`, `-W0`) takes only what its pattern matches; the bundle goes on.
    if (optional[v[j]]) j += optional[v[j]].exec(v.slice(j + 1))[0].length;
  }
  return null;
}
/**
 * Index of the first word after options starting at k. `short` lists the letters that take a value (attached, as in
 * `-uroot`, or the next word) and `long` the long options that take the next word. A long option that is not known
 * and has no "=" is read as a flag; when `alts` is given, the index for reading it as taking a value is added there.
 */
function skipOptions(words, k, short = "", long = [], alts = null) {
  while (k < words.length) {
    const v = words[k].value;
    if (v === "--") return k + 1;
    if (!isOpt(v)) return k;
    if (v.startsWith("--")) {
      if (v.includes("=")) { k++; continue; }
      if (long.includes(v.slice(2))) { k += 2; continue; }
      if (alts) alts.push(skipOptions(words, k + 2, short, long));
      k++;
      continue;
    }
    const sv = shortValue(v, short);
    k += sv && !sv.rest ? 2 : 1;
  }
  return k;
}
/**
 * The shell command a wrapper's own option names (`script -c`, `npx --call`), searched only in its leading options
 * (from k up to `--` or the first operand): short letters in `call`, long names in `callLong`. undefined when none.
 */
function wrapperCall(words, k, short, long, call, callLong) {
  for (; k < words.length; k++) {
    const v = words[k].value;
    if (v === "--" || !isOpt(v)) return undefined;
    if (v.startsWith("--")) {
      const opt = v.slice(2).split("=")[0];
      if (callLong.includes(opt)) return v.includes("=") ? v.slice(v.indexOf("=") + 1) : words[k + 1]?.value || "";
      if (!v.includes("=") && long.includes(opt)) k++;
      continue;
    }
    const sv = shortValue(v, short + call);
    if (sv && call.includes(sv.ch)) return sv.rest || words[k + 1]?.value || "";
    if (sv && !sv.rest) k++;
  }
  return undefined;
}
/** Index of the first word after the options of `xargs` (the command it runs). */
const xargsCommand = (words, i) => skipOptions(words, i, XARGS_SHORT, XARGS_LONG);
/**
 * The replace string when xargs runs in -I mode, where each input line replaces it and nothing is appended; null when
 * words are appended (also when -J, -L, -l, -n or a long option makes the mode unclear).
 */
function xargsReplace(words, i) {
  let repl = null;
  for (let k = i; k < words.length; k++) {
    const v = words[k].value;
    if (v === "--" || !isOpt(v)) break;
    if (v.startsWith("--")) return null;
    const sv = shortValue(v, XARGS_SHORT);
    if (/l/.test(sv ? v.slice(1, v.length - sv.rest.length - 1) : v) || /^[JLn]$/.test(sv?.ch)) return null;
    if (sv?.ch === "I") repl = sv.rest || words[k + 1]?.value || null;
    if (sv && !sv.rest) k++;
  }
  return repl;
}
/** Index of the git subcommand after global options. */
function gitSubcommand(words, i = 1) {
  while (i < words.length) {
    const v = words[i].value;
    if (GIT_VALUE.test(v)) { i += 2; continue; }
    if (isOpt(v)) { i++; continue; }
    break;
  }
  return i;
}
const valueAfter = (words, from, re) => range(from, words.length).filter((k) => re.test(words[k - 1]?.value || "") && k > from);

// find primaries that take one value (two for -fprintf); a value is never read as an action.
const FIND_ONE = /^-(name|iname|path|ipath|wholename|iwholename|regex|iregex|lname|ilname|type|xtype|user|group|uid|gid|perm|size|[acmB](time|min)|newer|anewer|cnewer|Bnewer|newer[aBcmt][aBcmt]t?|maxdepth|mindepth|links|inum|samefile|fstype|used|context|flags|printf|fprint|fprint0|fls|regextype|files0-from)$/;
/**
 * Where the start paths of `find` begin, after its leading options (and `--`). Returns { at, paths, attached }:
 * paths are the word indexes of start paths named by BSD `-f <path>` (also bundled, `-Lf <path>`); attached is true
 * when a path is written in the option word itself (`-f~`, `-Lf~`), which the guard does not read.
 */
function findStart(values, i) {
  const paths = [];
  let attached = false;
  while (i < values.length) {
    const v = values[i];
    if (v === "--") { i++; break; }
    if (/^-[HLPEXsxd]*f$/.test(v)) { paths.push(i + 1); i += 2; continue; }
    if (/^-[HLPEXsxd]*f/.test(v)) { attached = true; i++; continue; }
    if (/^-[HLPEXsxd]+$/.test(v) || /^-O\d*$/.test(v)) { i++; continue; }
    if (v === "-D") { i += 2; continue; }
    break;
  }
  return { at: i, paths, attached };
}
// find primaries and operators that take no value.
const FIND_PRIMARY = /^(-(delete|print|print0|prune|quit|ls|exec|execdir|ok|okdir|empty|depth|d|not|o|a|or|and|true|false|xdev|x|mount|follow|nouser|nogroup|readable|writable|executable|noleaf|daystart|ignore_readdir_race|noignore_readdir_race|maxdepth|mindepth)|\(|!)$/;
/**
 * The actions of a find expression from index i: -delete, file writers, and -exec/-execdir/-ok/-okdir commands as
 * { from, to } (to is the terminator). Values of primaries are skipped, so `-name -delete` names a file.
 */
function findExpression(values, i) {
  const out = { del: false, writes: false, execs: [], at: i };
  while (i < values.length && !/^[-(!]/.test(values[i])) i++;
  out.at = i;
  for (let k = i; k < values.length; k++) {
    const v = values[k];
    if (v === "-delete") out.del = true;
    else if (/^-(exec|execdir|ok|okdir)$/.test(v)) {
      let e = k + 1;
      while (e < values.length && !(values[e] === ";" || (values[e] === "+" && values[e - 1] === "{}"))) e++;
      out.execs.push({ from: k + 1, to: e });
      k = e;
    } else if (/^-(fprint|fprint0|fls|fprintf)$/.test(v)) { out.writes = true; k += v === "-fprintf" ? 2 : 1; }
    else if (FIND_ONE.test(v)) k++;
  }
  return out;
}

// git -c keys that only change how output looks or who is named; any other override may point git at a program.
const GIT_SAFE_CONFIG = /^(color\.[\w.-]+|core\.quotepath|user\.(name|email))$/i;
/**
 * True when a git invocation can start another program: a -c / --config-env override outside GIT_SAFE_CONFIG,
 * --exec-path, or an external diff or text conversion (--ext-diff, --textconv, also abbreviated).
 */
function gitHelper(w, s) {
  for (let k = 1; k < s; k++) {
    const v = w[k].value;
    if (/^--exec-path/.test(v)) return true;
    const kv = v === "-c" ? w[k + 1]?.value : /^--config-env(=|$)/.test(v) ? (v.includes("=") ? v.slice(13) : w[k + 1]?.value) : /^-c./.test(v) ? v.slice(2) : null;
    if (kv !== null && !GIT_SAFE_CONFIG.test(String(kv).split("=")[0])) return true;
  }
  return w.slice(s + 1).some((x) => longOption(x.value, "ext-diff", 3) || longOption(x.value, "textconv", 5));
}
/** git grep -O / --open-files-in-pager (also abbreviated, or in a bundle such as `-iO`): grep runs a pager program. */
const pagerOpen = (values) => values.some((v) => longOption(v, "open-files-in-pager", 1) || shortValue(v, "OefABCm")?.ch === "O");
// gh api: only an issue or a comment on one, created by the default POST with literal title/body fields.
const GH_API_ENDPOINT = /^\/?repos\/[\w.-]+\/[\w.-]+\/issues(\/\d+\/comments)?$/;
const GH_API_FIELD = /^(title|body)=(?!@)/;

/**
 * The reviewed lift rules. A lift is granted to a rule family, not to a list of exact inputs: each rule names the
 * commands it covers and returns the indexes of the words that are prose (never run), or null when this invocation
 * is outside the rule. Every rule has paired pass/block fixtures in guard-cases.json (liftRules).
 */
export const LIFT_RULES = [
  { name: "search-pattern", commands: SEARCH, prose: (w) => range(1, w.length) },
  { name: "file-view", commands: VIEW, prose: (w) => range(1, w.length) },
  { name: "jq-filter", commands: new Set(["jq"]), prose: (w) => range(1, w.length) },
  { name: "print-text", commands: new Set(["echo", "printf"]), prose: (w) => range(1, w.length) },
  { name: "clipboard-sink", commands: new Set(["pbcopy"]), prose: () => [] },
  {
    name: "xargs-search", commands: new Set(["xargs"]),
    prose: (w) => { const k = xargsCommand(w, 1); return w[k] && (SEARCH.has(w[k].value) || VIEW.has(w[k].value)) ? range(k + 1, w.length) : null; },
  },
  {
    name: "find-exec-search", commands: new Set(["find"]),
    prose: (w) => {
      const values = w.map((x) => x.value);
      const start = findStart(values, 1);
      const ex = findExpression(values, start.at);
      if (start.paths.length || start.attached || ex.del || ex.writes || !ex.execs.length || ex.execs.some((e) => !SEARCH.has(values[e.from]))) return null;
      return ex.execs.flatMap((e) => range(e.from + 1, e.to));
    },
  },
  {
    name: "sed-print", commands: new Set(["sed"]),
    prose: (w) => {
      const args = w.slice(1).map((x) => x.value);
      const script = args.filter((v) => !isOpt(v));
      return args.includes("-n") && args.every((v) => !isOpt(v) || v === "-n") && script.length >= 1
        && /^(\/[^/\\;]*\/|\d+)(,(\/[^/\\;]*\/|\+?\d+|\$))?p$/.test(script[0]) ? [1 + args.indexOf(script[0])] : null;
    },
  },
  {
    name: "gh-message", commands: new Set(["gh"]),
    prose: (w) => {
      const sub = w[1]?.value;
      if (!(/^(pr|issue)$/.test(sub) && /^(create|comment|edit)$/.test(w[2]?.value)) && !(sub === "release" && /^(create|edit)$/.test(w[2]?.value))) return null;
      return [...valueAfter(w, 2, /^(--title|-t|--body|-b|--notes)$/), ...range(2, w.length).filter((k) => /^--(title|body|notes)=/.test(w[k].value))];
    },
  },
  {
    name: "gh-api-issue", commands: new Set(["gh"]),
    prose: (w) => {
      if (w[1]?.value !== "api" || !GH_API_ENDPOINT.test(w[2]?.value || "")) return null;
      const out = [];
      for (let k = 3; k < w.length; k++) {
        const v = w[k].value;
        if ((v === "-f" || v === "--raw-field") && GH_API_FIELD.test(w[k + 1]?.value || "")) out.push(++k);
        else if (/^--raw-field=/.test(v) && GH_API_FIELD.test(v.slice(12))) out.push(k);
        else return null;
      }
      return out.length ? out : null;
    },
  },
  {
    name: "git-message", commands: new Set(["git"]),
    prose: (w) => {
      const s = gitSubcommand(w);
      const sub = w[s]?.value;
      if (gitHelper(w, s)) return null;
      const message = () => [
        ...valueAfter(w, s + 1, /^(-[a-zA-Z]*m|--message)$/),
        ...range(s + 1, w.length).filter((k) => /^(-m.|--message=)/.test(w[k].value)),
      ];
      if (sub === "commit" || sub === "tag") return message();
      if (sub === "notes" && /^(add|append)$/.test(w[s + 1]?.value)) return message();
      if (sub === "stash" && /^(push|save)$/.test(w[s + 1]?.value)) return w[s + 1].value === "save" ? range(s + 2, w.length).filter((k) => !isOpt(w[k].value)) : message();
      return null;
    },
  },
  {
    name: "git-read", commands: new Set(["git"]),
    prose: (w) => {
      const s = gitSubcommand(w);
      const sub = w[s]?.value;
      if (!/^(log|show|shortlog|diff|blame|status|grep)$/.test(sub) || gitHelper(w, s)) return null;
      if (sub === "grep" && pagerOpen(before(w.slice(s + 1)).map((x) => x.value))) return null;
      return [
        ...range(s + 1, w.length).filter((k) => !isOpt(w[k].value) || /^(--grep=|--author=|--committer=|-S.|-G.)/.test(w[k].value)),
        ...valueAfter(w, s + 1, /^(-S|-G|-e|--grep|--author|--committer)$/),
      ];
    },
  },
];

/** Word indexes of a command that are prose (never run), or null when no lift rule covers the invocation. */
function proseWords(c) {
  const w = c.words;
  for (const rule of LIFT_RULES) {
    if (!rule.commands.has(w[0].value)) continue;
    const prose = rule.prose(w);
    if (prose) return prose;
  }
  return null;
}

/** True when v is the long option `full`, or (min letters or more) an abbreviation of it as git accepts. */
const longOption = (v, full, min = full.length) => { const m = /^--([a-z][a-z0-9-]*)(=|$)/.exec(v); return !!m && m[1].length >= min && full.startsWith(m[1]); };
/** Output that could create or overwrite a file, or run another program: an output option, or a redirect to a file. */
// Long options are also matched by prefix (git, getopt_long and Getopt::Long accept `--out`, `--pag`).
const writesOrRuns = (c) => c.words.some((w, k) => k > 0 && (["output", "pre", "pager", "hostname-bin"].some((o) => longOption(w.value, o, 3))
    || (/^-[a-zA-Z0-9]*o/.test(w.value) && !SEARCH.has(c.words[0].value))))
  || c.redirs.some((r) => r.target && /[>]/.test(r.op) && r.target.value !== "/dev/null")
  || c.redirs.some((r) => r.op === "<>");

/**
 * True when every command is in the plain subset, every command is lift-eligible (it has an allowlist rule, or it
 * carries its own confirmation marker), nothing writes a file or pipes into anything but a text sink, and the
 * original check passes once prose words are replaced, comments other than the marker are dropped, and each marker
 * is read with its own command only.
 */
export function allowlisted(cmd, cwd, root, lx = lex(cmd)) {
  if (lx.unknown || !lx.cmds.length) return false;
  const rules = lx.cmds.map((c) => (c.words.length ? proseWords(c) : null));
  for (const [idx, c] of lx.cmds.entries()) {
    if (c.header || c.assigns.length || c.docs.length || c.strings.length || c.subs.length || c.late || !c.words.length) return false;
    const w0 = c.words[0];
    if (w0.glob || w0.brace || w0.quoted || w0.value.includes("/")) return false;
    if (rules[idx] === null && (!c.marker || c.sep === "|" || c.pipeIn)) return false;
    if (writesOrRuns(c)) return false;
    if (c.sep === "|" && !SINK.has(lx.cmds[idx + 1]?.words[0]?.value)) return false;
    const prose = new Set(rules[idx] || []);
    for (const [k, w] of c.words.entries()) if (w.dyn || w.ansi || (w.doc !== null && !prose.has(k))) return false;
    if (c.redirs.some((r) => r.target && (r.target.dyn || r.target.glob || r.target.brace))) return false;
    const text = [...c.words.map((w, k) => (prose.has(k) ? "x" : w.raw)), ...c.redirs.map((r) => r.raw)].join(" ")
      + (c.marker ? ` # open-adhd:confirmed ${c.marker}` : "");
    if (legacyCheck(text, cwd, root)) return false;
  }
  return true;
}

// ---------- detection ----------

class Hit { constructor(rule, what = "", target = "") { this.rule = rule; this.what = what; this.target = target; } }
const hit = (rule, what, target) => { throw new Hit(rule, what, target); };

const SHELLS = new Set(["sh", "bash", "zsh", "dash", "ksh", "mksh", "fish", "tcsh", "csh", "yash", "posh", "busybox"]);
const SQL = new Set(["psql", "mysql", "mariadb", "sqlite3", "duckdb", "sqlcmd", "clickhouse-client", "clickhouse", "cockroach", "usql", "pgcli", "mycli", "litecli"]);
const CODE = new Set(["awk", "gawk", "mawk", "nawk", "perl", "python", "python2", "python3", "node", "ruby", "php", "osascript", "deno", "bun", "lua", "Rscript", "expect"]);
const WRITERS = new Set(["touch", "cp", "mv", "ln", "install", "tee", "mkdir", "dd", "rsync", "truncate", "export", "declare", "typeset", "local", "readonly", "launchctl", "setenv", "ditto"]);
const DELETERS = new Set(["rm", "unlink", "rmdir", "shred", "srm", "rimraf"]);
const OFF_PATH = /\.openadhd\/+off\b/;
/** A path whose last component is exactly the kill-switch file, with repeated slashes and `.`/`..` segments normalised. */
const offPath = (v) => /(^|\/)\.openadhd\/off\/?$/.test(path.posix.normalize(String(v)));
const OFF_ENV = /(^|\s)OPENADHD_OFF=1\b/;
const SCAN = [
  ["rm -rf", /(^|[^\w.-])rm[ \t]+([^\s;&|]+[ \t]+)*?(-[a-zA-Z]*[rR][a-zA-Z]*|--recursive)(?=[\s;&|)]|$)/],
  ["find -delete", /\bfind\b[^;&|\n]*\s-delete\b/],
  ["find -delete", /\bfind\b[^;&|\n]*\s-(exec|execdir|ok|okdir)\s+(\S*\/)?(rm|unlink)\b/],
  ["xargs rm", /\bxargs\b[^;&|\n]*\brm\b/],
  ["force push", /\bgit\b[^;&|\n]*\spush\b[^;&|\n]*\s(--force(?!-)|-[a-zA-Z]*f\b|--mirror\b|\+\S)/],
  ["git reset --hard", /\bgit\b[^;&|\n]*\sreset\b[^;&|\n]*\s--hard\b/],
  ["git clean -f", /\bgit\b[^;&|\n]*\sclean\b[^;&|\n]*\s-[a-zA-Z]*f/],
  ["git branch -D", /\bgit\b[^;&|\n]*\sbranch\b[^;&|\n]*\s-[a-zA-Z]*D\b/],
  ["DB drop/truncate", /\b(drop\s+(table|database|schema)|truncate\s+table)\b/i],
  ["disk overwrite", /\bdd\b[^;&|\n]*\bof=\/dev\/(?!null\b|stdout\b|stderr\b)/],
  ["infra destroy", /\b(terraform|tofu|pulumi)\b[^;&|\n]*\sdestroy\b|\bkubectl\b[^;&|\n]*\sdelete\s+(ns|namespaces?)\b/],
];

/** Code that is about to run (an -c script, stdin of a shell, eval text): any destructive pattern blocks. */
function scanCode(text) {
  const flat = String(text)
    .replace(/\$'((?:\\[\s\S]|[^'\\])*)'/g, (_, b) => ansiC(b))
    .replace(/\$"/g, '"')
    .replace(/\\([\s\S])/g, "$1")
    .replace(/['"]/g, "")
    .replace(/\/\*[\s\S]*?\*\//g, " ");
  if (OFF_PATH.test(flat) || /OPENADHD_OFF\s*=\s*1/.test(flat)) hit("killswitch");
  for (const [what, re] of SCAN) if (re.test(flat)) hit("unknown", what);
}

const home = () => os.homedir();
const inside = (base, abs) => { const r = path.relative(base, abs); return r === "" || (!r.startsWith("..") && !path.isAbsolute(r)); };
const encloses = (outer, inner) => outer !== inner && inside(outer, inner);
const norm = (v) => { const t = String(v).replace(/^["']|["']$/g, ""); return t ? path.posix.normalize(t).replace(/\/$/, "") || "/" : t; };
function markerWords(marker) {
  const first = lex(marker, true).cmds[0];
  const words = first ? first.words.map((w) => w.value) : marker.split(/\s+/);
  return new Set(words.filter(Boolean).map(norm));
}

/** A path with the symlinks of its longest existing prefix resolved. */
function realPath(abs) {
  const rest = [];
  for (let dir = abs; ; dir = path.dirname(dir)) {
    try { return path.join(fs.realpathSync(dir), ...rest); } catch {}
    if (path.dirname(dir) === dir) return abs;
    rest.unshift(path.basename(dir));
  }
}

/**
 * The path the kernel reaches for v from dir: every existing component is resolved (symlinks included) before the
 * next ".." is applied, so `link/../x` leads to the parent of the link's target, not to `x` beside the link.
 */
function physical(dir, v) {
  let cur = path.isAbsolute(v) ? "/" : realPath(dir);
  let exists = true;
  for (const part of String(v).split("/")) {
    if (!part || part === ".") continue;
    if (part === "..") { cur = path.dirname(cur); continue; }
    cur = path.join(cur, part);
    if (exists) { try { cur = fs.realpathSync(cur); } catch { exists = false; } }
  }
  return cur;
}
/** The paths v may name from dir: as written (what `cd` does logically) and as the kernel resolves it. */
const readings = (dir, v) => [...new Set([path.resolve(dir, v), physical(dir, v)])];

/** The directories a cd / git -C to w may reach (logical and physical), or null when they cannot be known. */
function moveTo(w, cwd) {
  if (!w) return [home()];
  const v = w.value;
  if (w.dyn || w.glob || w.brace || v === "-") return null;
  if (v === "~" || v.startsWith("~/")) return readings("/", home() + v.slice(1));
  if (v.startsWith("~")) return null;
  if (path.isAbsolute(v)) return readings("/", v);
  return cwd === null ? null : readings(cwd, v);
}

/**
 * Directories a command may run in, without repeats. null (unknown, which fails closed) when one is unknown or when
 * more than 32 are possible: every cd doubles them, as each one may fail.
 */
function dirSet(dirs) {
  if (!dirs || dirs.includes(null)) return null;
  const out = [...new Set(dirs)];
  return out.length > 32 ? null : out;
}
/** The directories after a cd / chdir to w from each of dirs (only the new ones; a cd may also fail), or null. */
const movedFrom = (dirs, w) => dirSet(dirs && dirs.flatMap((d) => moveTo(w, d) || [null]));

/** The words after the leaders the lexer also knows (`time [-p|--]`, `!`, `command`, `builtin`, `nohup`). */
const stripLeaders = (words) => words.slice(afterLeaders(words));
const COMPOUND = new Set(["{", "(", "((", "if", "while", "until", "for", "select", "case", "[["]);

// GNU parallel options that take the next word (short letters also take an attached value, as in `-j4`).
const PARALLEL_SHORT = "jPNnSICadE";
const PARALLEL_LONG = ["jobs", "max-procs", "max-args", "max-replace-args", "sshlogin", "sshloginfile", "slf", "colsep", "tagstring", "arg-file",
  "delimiter", "results", "res", "joblog", "workdir", "wd", "timeout", "delay", "retries", "tmpdir", "env", "memfree", "load", "halt",
  "basefile", "bf", "return", "transferfile", "tf", "block", "block-size", "recstart", "recend", "nice", "limit", "termseq", "seqreplace"];
const SUDO_LONG = ["user", "group", "close-from", "chdir", "host", "prompt", "chroot", "role", "type", "command-timeout", "other-user"];

class Detector {
  constructor(cwd, root) { this.cwd0 = cwd; this.root = root; this._base = undefined; this.alts = 0; }
  get base() { if (this._base === undefined) this._base = this.root || gitRoot(this.cwd0) || this.cwd0; return this._base; }

  walk(text, env, depth = 0, lx = lex(text, env.nested)) {
    if (depth > 6) hit("unknown", "nested shell");
    // Text the shell cannot read (a quote or substitution that never closes) is refused, not guessed.
    if (lx.incomplete) hit("unknown", "unreadable command (a quote or substitution is not closed)");
    for (const c of lx.cmds) {
      // In plainly read input, a command word with a leading "-" or a trailing ":" is pasted text, not a program.
      const w0 = c.words[0];
      if (!lx.unknown && depth === 0 && w0 && !w0.quoted && /^-.|.:$/.test(w0.value)) hit("unknown", "not a command: " + w0.value.slice(0, 40));
      const nested = { ...env, nested: true, xargs: null };
      for (const w of [...c.words, ...c.assigns, ...c.strings, ...c.redirs.map((r) => r.target).filter(Boolean)]) for (const sub of w.subs) this.walk(sub, nested, depth + 1);
      for (const sub of c.subs) this.walk(sub, nested, depth + 1);
      this.simple(c, env, depth);
    }
  }

  simple(c, env, depth) {
    for (const a of c.assigns) if (OFF_ENV.test(a.value)) hit("killswitch");
    for (const r of c.redirs) if (r.target && />/.test(r.op) && offPath(r.target.value)) hit("killswitch");
    if (c.shift && env.dialect !== "bash" && env.dialect !== "zsh") hit("unknown", "<< inside (( )), which sh reads as a heredoc");
    if (c.header || !c.words.length) return;
    const hasStdin = () => !!(c.pipeIn || c.docs.length || c.strings.length || c.redirs.some((r) => /^<[&>]?$/.test(r.op) && (!r.fd || r.fd === "0")));
    // Words that xargs or parallel add go to the command an `env -S`, watch or ssh payload names.
    this.run(c.words, c, env, { marker: c.marker, xargs: env.xargs || null, depth, stdin: () => this.stdin(c, depth), hasStdin });
  }

  /** stdin text of a command: heredoc bodies, here-strings, and what the command before the pipe prints. */
  stdin(c, depth) {
    const parts = [...c.docs.map((d) => d.body), ...c.strings.map((w) => w.value)];
    for (const r of c.redirs) if (r.op === "<" && r.target?.subs.length) parts.push(...r.target.subs);
    if (c.pipeIn) parts.push(this.printed(c.pipeIn, depth));
    return parts.join("\n");
  }
  /** True when stdin comes from echo/printf text with a character-code escape (\x, \u, \U, octal, \c) that can spell a word. */
  escapedPipe(c) {
    const words = c.pipeIn ? stripLeaders(c.pipeIn.words.map((w) => w.value)) : [];
    if (!/^(echo|printf)$/.test(path.posix.basename(words[0] || ""))) return false;
    return /\\(x[0-9a-fA-F]|u[0-9a-fA-F]|U[0-9a-fA-F]|[0-7]|c.)/.test(words.slice(1).join(" "));
  }
  printed(p, depth) {
    const words = stripLeaders(p.words.map((w) => w.value));
    const name = path.posix.basename(words[0] || "");
    if (name === "echo") {
      let k = 1;
      while (/^-[neE]+$/.test(words[k] || "")) k++;
      const t = words.slice(k).join(" ");
      return t + "\n" + decodeEscapes(t);
    }
    if (name === "printf") { const t = [words[1] || "", ...words.slice(2)].join(" "); return decodeEscapes(t.replace(/%[-+ #0-9.]*[a-zA-Z]/g, " ")); }
    return [words.join(" "), ...p.words.flatMap((w) => w.subs), this.stdin(p, depth)].join("\n");
  }

  /**
   * Code another shell runs. Its dialect is unknown ("") unless the caller knows it: `bash -c`/`zsh -c` name their
   * own, and eval, trap and source run in the current shell.
   */
  payload(text, env, depth, dialect = "", xargs = null) { scanCode(text); this.walk(text, { ...env, nested: true, dialect, xargs }, depth + 1); }

  /** Follow wrappers to the command that really runs, then check it. */
  run(words, c, env, o) {
    let i = 0;
    // Other readings of an unknown long option (as taking a value) are checked too.
    const alts = [];
    const skip = (short = "", long = [], k = i + 1) => skipOptions(words, k, short, long, alts);
    const also = () => {
      for (const k of new Set(alts.splice(0))) {
        if (k >= words.length) continue;
        if (++this.alts > 64) hit("unknown", "wrapper options");
        this.run(words.slice(k), c, env, { ...o, wrapped: true });
      }
    };
    while (i < words.length) {
      also();
      const w = words[i];
      if (!w.dyn && !w.glob && !w.brace && /^[A-Za-z_][A-Za-z0-9_]*=/.test(w.value) && (i > 0 || o.wrapped)) { if (OFF_ENV.test(w.value)) hit("killswitch"); i++; continue; }
      let name = path.posix.basename(w.value);
      if (w.glob && !w.dyn && !w.brace) {
        name = globName(name);
        if (!name && /\[[^\]]+\]/.test(w.value)) hit("unknown", "glob as a command word");
      }
      if (!name || w.dyn || w.brace) return this.dynamic(words.slice(i));
      const args = words.slice(i + 1);
      switch (name) {
        case "sudo": {
          // -h<host> names a host; a bare -h is help, or takes the host from the next word: the guard does not guess.
          // -s / -i hand the operands to a shell as one command line; -D runs it in another directory.
          let shell = false;
          for (let k = i + 1; k < words.length && isOpt(words[k].value) && words[k].value !== "--"; k++) {
            const v = words[k].value;
            if (v.startsWith("--")) {
              const opt = v.slice(2).split("=")[0];
              if (opt === "shell" || opt === "login") shell = true;
              if (opt === "chdir") env = this.chdir(env, v.includes("=") ? { ...words[k], value: v.slice(8) } : words[k + 1]);
              if (!v.includes("=") && SUDO_LONG.includes(opt)) k++;
              continue;
            }
            const sv = shortValue(v, "ugCDprtTURh");
            if (/[si]/.test(v.slice(1, sv ? v.length - sv.rest.length - 1 : v.length))) shell = true;
            if (sv?.ch === "D") env = this.chdir(env, sv.rest ? { ...words[k], value: sv.rest } : words[k + 1]);
            // Under xargs, parallel or find -exec more words are added when it runs, so -h is never bare there. xargs -I
            // only replaces its string, so -h stays bare when no word from sudo on holds that string.
            const appended = o.xargs === true || (o.xargs && words.slice(i).some((x) => x.value.includes(o.xargs)));
            if (sv?.ch === "h" && !sv.rest) { if (k === words.length - 1 && !appended) return; hit("unknown", "sudo -h (help, or a host in the next word)"); }
            if (sv && !sv.rest) k++;
          }
          i = skip("ugCDprtTURh", SUDO_LONG);
          if (shell) return this.payload(words.slice(i).map((x) => x.value).join(" "), env, o.depth, "", o.xargs);
          continue;
        }
        case "doas": i = skip("aCu"); continue;
        case "nice": i = skip("n", ["adjustment"]); continue;
        case "nohup": case "noglob": case "nocorrect": case "builtin": case "unbuffer": case "{": case "!":
        case "if": case "then": case "else": case "elif": case "while": case "until": case "do": i++; continue;
        case "coproc": i++; if (/^[A-Za-z_][A-Za-z0-9_]*$/.test(words[i]?.value || "") && COMPOUND.has(words[i + 1]?.value)) i++; continue;
        case "time": i = skip("fo", ["format", "output"]); continue;
        case "exec": i = skip("a"); continue;
        case "command": {
          let k = i + 1;
          for (; k < words.length && isOpt(words[k].value) && words[k].value !== "--"; k++) if (/[vV]/.test(words[k].value)) return;
          i = skip();
          continue;
        }
        case "stdbuf": i = skip("ioe", ["input", "output", "error"]); continue;
        case "caffeinate": i = skip("tw"); continue;
        case "arch": { let k = i + 1; while (k < words.length && isOpt(words[k].value)) k += /^-(arch|e|d)$/.test(words[k].value) ? 2 : 1; i = k; continue; }
        case "taskpolicy": i = skip("cdgtlp"); continue;
        case "ionice": i = skip("cnpPu", ["class", "classdata", "pid", "pgid", "uid"]); continue;
        case "chrt": i = skip() + 1; continue;
        case "sandbox-exec": i = skip("fnpD"); continue;
        case "script": {
          const long = ["log-io", "log-in", "log-out", "log-timing", "timing", "echo", "logging-format", "output-limit"];
          const call = wrapperCall(words, i + 1, "tFTEIOBo", long, "c", ["command"]);
          if (call !== undefined) return this.payload(call, env, o.depth);
          i = skip("tFTEIOBo", long) + 1;
          continue;
        }
        case "timeout": case "gtimeout": i = skip("sk", ["signal", "kill-after"]) + 1; continue;
        case "env": {
          let k = i + 1;
          while (k < words.length) {
            const v = words[k].value;
            if (v === "--") { k++; break; }
            const sv = shortValue(v, "uCPS");
            if (sv?.ch === "S" || /^--split-string(=|$)/.test(v)) {
              const first = sv ? sv.rest || words[k + 1]?.value || "" : v.includes("=") ? v.slice(v.indexOf("=") + 1) : words[k + 1]?.value || "";
              const from = (sv ? !sv.rest : !v.includes("=")) ? k + 2 : k + 1;
              return this.payload([first, ...words.slice(from).map((x) => x.value)].join(" "), env, o.depth, "", o.xargs);
            }
            if (sv?.ch === "C" || /^--chdir(=|$)/.test(v)) env = this.chdir(env, sv ? (sv.rest ? { ...words[k], value: sv.rest } : words[k + 1]) : v.includes("=") ? { ...words[k], value: v.slice(8) } : words[k + 1]);
            if (sv) { k += sv.rest ? 1 : 2; continue; }
            if (/^--(unset|chdir)$/.test(v)) { k += 2; continue; }
            if (v.startsWith("--") && !v.includes("=")) { alts.push(skipOptions(words, k + 2, "uCP", ["unset", "chdir"])); k++; continue; }
            if (isOpt(v)) { k++; continue; }
            if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(v)) { if (OFF_ENV.test(v)) hit("killswitch"); k++; continue; }
            break;
          }
          i = k;
          continue;
        }
        case "watch": return this.payload(words.slice(skip("ndgq", ["interval", "differences"])).map((x) => x.value).join(" "), env, o.depth, "", o.xargs);
        case "parallel": {
          // Its own options come first; every reading of an unknown long option is checked.
          const end = words.findIndex((x) => /^:::+$/.test(x.value));
          const from = [];
          from.push(skipOptions(words, i + 1, PARALLEL_SHORT, PARALLEL_LONG, from));
          for (const k of new Set(from)) this.run(words.slice(k, end < 0 ? words.length : end), c, env, { ...o, xargs: true });
          return;
        }
        // An inner xargs never clears the context of an outer one, which still appends its words.
        case "xargs": return this.run(words.slice(xargsCommand(words, i + 1)), c, env, { ...o, xargs: o.xargs ? true : xargsReplace(words, i + 1) || true });
        case "eval": return this.payload(args.map((x) => x.value).join(" "), env, o.depth, env.dialect);
        case "trap": {
          let k = 0;
          while (args[k] && /^-[lp]+$/.test(args[k].value)) k++;
          if (args[k]?.value === "--") k++;
          if (args[k] && args[k].value !== "-") this.payload(args[k].value, env, o.depth, env.dialect);
          return;
        }
        case "source": case ".": {
          const f = args[0]?.value === "--" ? args[1] : args[0];
          if (f && (f.dyn || /^(\/dev\/stdin|-|\/dev\/fd\/\d+)$/.test(f.value))) this.payload([o.stdin(), ...f.subs].join("\n"), env, o.depth, env.dialect);
          return;
        }
        case "su": {
          for (let k = 0; k < args.length; k++) {
            const v = args[k].value;
            if (/^--(command|session-command)=/.test(v)) this.payload(v.slice(v.indexOf("=") + 1), env, o.depth);
            else if (/^--(command|session-command)$/.test(v)) this.payload(args[++k]?.value || "", env, o.depth);
            else {
              const sv = shortValue(v, "cgGsw");
              if (sv?.ch === "c") this.payload(sv.rest || args[++k]?.value || "", env, o.depth);
              else if (sv && !sv.rest) k++;
            }
          }
          return;
        }
        case "ssh": {
          const k = skip("BbcDEeFIiJLlmOopQRSWw");
          const remote = words.slice(k + 1).map((x) => x.value).join(" ");
          // The remote command also reads this command's stdin (for example a local heredoc fed to a remote psql).
          if (remote) { this.payload(remote, env, o.depth, "", o.xargs); this.run(lex(remote, true).cmds[0]?.words || [], c, env, { ...o, marker: "" }); }
          return;
        }
        case "open-adhd": case "openadhd": case "openadhd.mjs": {
          const k = words.findIndex((x) => x.value === "--");
          if (args[0]?.value === "heavy" && k > i) { i = k + 1; continue; }
          return;
        }
        case "npx": case "bunx": {
          const call = wrapperCall(words, i + 1, "pw", ["package", "workspace"], "c", ["call"]);
          if (call !== undefined) return this.payload(call, env, o.depth);
          i = skip("pw", ["package", "workspace"]);
          continue;
        }
        case "npm": case "pnpm": case "yarn": {
          const k = skip("CwF", ["prefix", "dir", "workspace", "filter", "cwd"]);
          if (!/^(exec|dlx|x)$/.test(words[k]?.value)) return;
          const call = wrapperCall(words, k + 1, "pF", ["package", "filter"], "c", ["call"]);
          if (call !== undefined) return this.payload(call, env, o.depth);
          i = skip("pF", ["package", "filter"], k + 1);
          continue;
        }
        default:
          also();
          return this.final(name, args, c, env, o);
      }
    }
    also();
  }

  /** env with the command run from directory w (env -C, sudo -D): unknown when w is unknown or outside the repository. */
  chdir(env, w) {
    const to = movedFrom(env.cwds, w);
    return { ...env, cwds: to && !to.some((d) => this.outside(d)) ? to : null };
  }

  /** A command word that is not a literal: scan the whole command and refuse home or root as an argument. */
  dynamic(words) {
    scanCode(words.map((x) => x.value).join(" "));
    for (const w of words.slice(1)) {
      const v = w.value;
      if (/^(~[^/]*|\/|\$\{?HOME\}?)\/?$/.test(v) || (path.isAbsolute(v) && path.resolve(v) === home())) hit("forbidden-delete", "", v);
    }
  }

  final(name, args, c, env, o) {
    const values = args.map((x) => x.value);
    // Writer operands are normalised like redirect targets, also the path in a named operand (`of=…`, `--target=…`).
    if (WRITERS.has(name) && values.some((v) => OFF_PATH.test(v) || OFF_ENV.test(v) || offPath(v) || (v.includes("=") && offPath(v.slice(v.indexOf("=") + 1))))) hit("killswitch");
    if (name === "cd" || name === "pushd") {
      // A cd may fail or be skipped, so every directory reached so far stays possible; one unknown or outside makes all unknown.
      const arg = args.find((x) => !isOpt(x.value) || x.value === "-");
      const next = movedFrom(env.cwds, arg);
      env.cwds = !next || next.some((to) => this.outside(to)) ? null : dirSet([...env.cwds, ...next]);
      return;
    }
    if (name === "popd") { env.cwds = null; return; }
    if (DELETERS.has(name)) {
      if (o.xargs) hit("unknown", name === "rm" ? "xargs rm" : name);
      const opts = before(args).filter((x) => isOpt(x.value)).map((x) => x.value);
      const recursive = name === "rimraf" || (name === "rm" && opts.some((v) => /^-[a-zA-Z]*[rR]/.test(v) || /^--rec/.test(v)));
      if (!recursive) return;
      const k = args.findIndex((x) => x.value === "--");
      const targets = args.filter((x, j) => (k >= 0 && j > k) || (!isOpt(x.value) && (k < 0 || j < k)));
      return this.deletes("rm -rf", targets, env, o, false);
    }
    if (name === "find") return this.find(args, c, env, o);
    if (name === "git") return this.git(args, c, env, o);
    if (name === "dd") {
      if (values.some((v) => /^of=\/dev\//.test(v) && !/^of=\/dev\/(null|stdout|stderr)$/.test(v))) this.confirm("disk overwrite", ["/dev"], o);
      return;
    }
    if (/^(terraform|tofu|pulumi)$/.test(name)) {
      const sub = values.find((v) => !isOpt(v));
      if (sub === "destroy" || (sub === "apply" && values.some((v) => /^--?destroy$/.test(v)))) this.confirm("infra destroy", [], o);
      return;
    }
    if (name === "kubectl") {
      const k = values.indexOf("delete");
      if (k >= 0 && values.slice(k + 1).some((v) => /^(ns|namespaces?)(\/|$)/.test(v))) this.confirm("infra destroy", [], o);
      return;
    }
    if (SQL.has(name)) {
      const text = [...values, o.stdin()].join("\n").replace(/\/\*[\s\S]*?\*\//g, " ");
      if (/\b(drop\s+(table|database|schema)|truncate\s+(table\s+)?[A-Za-z_"`][\w"`.]*)/i.test(text)) this.confirm("DB drop/truncate", [], o);
      return;
    }
    if (SHELLS.has(name)) return this.shell(name, args, c, env, o);
    if (CODE.has(name)) {
      const code = codeOf(name, values, o);
      if (code === null) hit("unknown", name + " reads its program from stdin");
      if (code) scanCode(code);
    }
  }

  shell(name, args, c, env, o) {
    let i = 0, cmode = false, smode = false, noexec = false, toggled = false;
    const setNoexec = (on) => { if (!on && noexec) toggled = true; noexec = on; };
    // An option name set with -o (sign "-") or +o: case, "_" and "-" are ignored as zsh does, and a "no" prefix negates.
    const option = (raw, sign) => {
      let opt = raw.toLowerCase().replace(/[_-]/g, ""), neg = false;
      while (opt.startsWith("no")) { opt = opt.slice(2); neg = !neg; }
      if (opt === "exec") setNoexec((sign === "-") === neg);
    };
    while (i < args.length) {
      const v = args[i].value;
      if (v === "--" || v === "-") { i++; break; }
      // zsh: a long option name may follow `--` or `+-` (unset), and an attached -o/+o name may hold "_" or "-".
      if (name === "zsh" && /^[-+]-./.test(v)) { option(v.slice(2), v[0]); i++; continue; }
      // zsh also has digit short options (-0 to -9), which may come before o in a bundle.
      if (/^[-+][a-zA-Z]+$/.test(v) || (name === "zsh" && /^[-+][a-zA-Z0-9]*(o[\w-]+)?$/.test(v) && v.length > 1)) {
        let names = 0;
        for (let j = 1; j < v.length; j++) {
          const ch = v[j];
          // zsh: -o takes the rest of the word (`-oexec`) or the next word, and -O is a flag. Other shells: each o/O
          // takes the next word.
          if (ch === "o" && name === "zsh" && j < v.length - 1) { option(v.slice(j + 1), v[0]); break; }
          if (ch === "o" || (ch === "O" && name !== "zsh")) { option(args[i + 1 + names++]?.value || "", v[0]); continue; }
          if (ch === "c" && v[0] === "-") cmode = true;
          if (ch === "s" && v[0] === "-") smode = true; // the program is stdin; operands are $1, $2, …
          if (ch === "n" && name !== "busybox") setNoexec(v[0] === "-"); // +n turns execution back on
        }
        i += 1 + names;
        continue;
      }
      if (v.startsWith("--")) {
        i += /^--(rcfile|init-file)$/.test(v) ? 2 : 1;
        continue;
      }
      break;
    }
    if (name === "busybox") return this.run(args, c, env, o);
    if (toggled) hit("unknown", name + " -n turned off again");
    let text;
    if (cmode) text = args.slice(i).map((x) => x.value).join(" ");
    else {
      const file = args[i];
      if (!smode && file && !file.dyn && !/^(\/dev\/stdin|-|\/dev\/fd\/\d+)$/.test(file.value)) return;
      text = [o.stdin(), ...(file && !smode ? [file.value, ...file.subs] : [])].join("\n");
    }
    // With -n nothing runs, unless the code itself turns execution back on.
    if (noexec && !/\bset\s+(\+[a-zA-Z]*n|\+o\s+noexec)\b/.test(text)) return;
    if (!cmode && this.escapedPipe(c)) hit("unknown", "escaped text piped into " + name);
    // bash and zsh read `<<` inside `(( ))` as a shift; other shells may not.
    this.payload(text, env, o.depth, name === "bash" || name === "zsh" ? name : "");
  }

  find(args, c, env, o) {
    const values = args.map((x) => x.value);
    const start = findStart(values, 0);
    const ex = findExpression(values, start.at);
    if (start.attached) hit("unknown", "find -f<path> (a start path in the option word is not read)");
    // BSD `-f <path>` start paths come first.
    if (start.paths.some((k) => k >= args.length)) hit("unknown", "find -f without a path");
    const roots = [...start.paths.map((k) => args[k]), ...args.slice(start.at, ex.at)];
    let destructive = ex.del;
    for (const e of ex.execs) {
      const sub = args.slice(e.from, e.to);
      const head = path.posix.basename(sub[0]?.value || "");
      if (!DELETERS.has(head)) { if (sub.length) this.run(sub, c, env, { ...o, xargs: true, marker: "" }); continue; }
      destructive = true;
      // Only the found paths ({}) may be deleted; a confirmation of the start paths never covers other operands.
      const dash = sub.findIndex((x, j) => j > 0 && x.value === "--");
      for (const [j, t] of sub.entries()) {
        if (j === 0 || t.value === "{}" || ((dash < 0 || j < dash) && isOpt(t.value)) || j === dash) continue;
        const bad = this.forbidden(t, env, false);
        hit(bad ? "forbidden-delete" : "unknown", "find -exec " + head, bad || t.value);
      }
    }
    if (!destructive) return;
    // No start path: find uses ".", but only when every word before the expression was understood.
    if (!roots.length) {
      if (!FIND_PRIMARY.test(values[ex.at] || "") && !FIND_ONE.test(values[ex.at] || "")) hit("unknown", "find: start path unclear (" + String(values[ex.at]).slice(0, 40) + ")");
      roots.push({ value: ".", dyn: false, glob: false, brace: false, subs: [] });
    }
    this.deletes("find -delete", roots, env, o, true);
  }

  git(args, c, env, o) {
    let gitCwds = env.cwds, moved = null;
    const aliases = {};
    let i = 0;
    while (i < args.length) {
      const v = args[i].value;
      if (/^-C/.test(v)) {
        moved = v === "-C" ? args[i + 1] : { ...args[i], value: v.slice(2) };
        gitCwds = movedFrom(gitCwds, moved);
        i += v === "-C" ? 2 : 1;
        continue;
      }
      if (/^-c/.test(v)) {
        const kv = (v === "-c" ? args[i + 1]?.value : v.slice(2)) || "";
        const eq = kv.indexOf("=");
        const key = eq < 0 ? kv : kv.slice(0, eq), val = eq < 0 ? "" : kv.slice(eq + 1);
        if (/^alias\./i.test(key)) aliases[key.slice(6).toLowerCase()] = val;
        else scanCode(val);
        i += v === "-c" ? 2 : 1;
        continue;
      }
      if (GIT_VALUE.test(v)) { i += 2; continue; }
      if (isOpt(v)) { i++; continue; }
      break;
    }
    const sub = args[i]?.value;
    const rest = args.slice(i + 1);
    if (sub && aliases[sub.toLowerCase()] !== undefined) {
      const alias = aliases[sub.toLowerCase()];
      if (alias.startsWith("!")) return this.payload([alias.slice(1), ...rest.map((x) => x.value)].join(" "), env, o.depth);
      if ((o.aliasDepth || 0) > 3) hit("unknown", "git alias");
      return this.git([...(lex(alias, true).cmds[0]?.words || []), ...rest], c, env, { ...o, aliasDepth: (o.aliasDepth || 0) + 1 });
    }
    // git grep -O<pager> / --open-files-in-pager=<pager> runs the pager it names.
    if (sub === "grep") {
      for (const x of before(rest)) {
        const v = x.value, sv = shortValue(v, "OefABCm");
        if (sv?.ch === "O") scanCode(sv.rest);
        else if (longOption(v, "open-files-in-pager", 1) && v.includes("=")) scanCode(v.slice(v.indexOf("=") + 1));
      }
    }
    // A file written by --output (also abbreviated) must name a literal path, and never the kill switch. Words are read
    // left to right; a word is skipped only when it is surely the value of the option before it (a value option of the
    // subcommand such as `--grep '--output'` or `-e '--output'`, or --output itself). When that option follows an
    // option that is not a known flag, it may itself be a value: the binding is unclear, the next word is read too
    // (also a `--` after it), and a missing value after such an --output is not an error (git would stop). On
    // subcommands known to have no --output only the kill switch is checked.
    const [, valueOpt, flagOpt] = GIT_SCAN.find(([re]) => re.test(sub || "")) || [null, /$^/, /$^/];
    const noOutput = GIT_NO_OUTPUT.test(sub || "");
    let bound = -1;
    for (let k = 0; k < rest.length; k++) {
      if (k === bound) continue;
      const v = rest[k].value, prev = rest[k - 1]?.value || "";
      const pending = k > 0 && k - 1 !== bound && (valueOpt.test(prev) || (longOption(prev, "output", 3) && !prev.includes("=")));
      if (v === "--") { if (pending) continue; break; }
      // A short option with its value attached (`-n1`, `-U3`) or a count (`-5`) never takes the next word.
      const unsure = k > 0 && k - 1 !== bound && isOpt(prev) && !prev.includes("=") && !/^-[a-zA-Z]?\d+$/.test(prev) && !flagOpt.test(prev);
      if (valueOpt.test(v)) { if (!unsure) bound = k + 1; continue; }
      if (!longOption(v, "output", 3)) continue;
      const out = v.includes("=") ? { ...rest[k], value: v.slice(v.indexOf("=") + 1) } : rest[k + 1];
      if (!v.includes("=") && !unsure) bound = k + 1;
      if (out && offPath(out.value)) hit("killswitch");
      if (!noOutput && (out ? !out.value || out.dyn : !unsure)) hit("unknown", "git --output");
    }
    const { flags, plain, help, abbreviated } = gitOptions(sub, rest);
    if (help) return;
    // An abbreviated option that takes a value moves every later word; on push and clean the guard does not guess.
    if (abbreviated && (sub === "push" || sub === "clean")) hit("unknown", `abbreviated git ${sub} option`);
    const has = (re, ch) => flags.some((v) => re.test(v) || (ch && /^-[a-zA-Z0-9]$/.test(v) && v[1] === ch));
    // The last of -n / --dry-run / --no-dry-run wins; an abbreviated --no-d… turns dry-run off.
    let dry = false;
    for (const v of flags) { if (v === "-n" || v === "--dry-run") dry = true; else if (/^--no-d/.test(v)) dry = false; }
    let what = "", targets = null;
    if (sub === "reset" && has(/^--ha(rd?)?$/)) { what = "git reset --hard"; targets = plain; }
    if (sub === "clean" && has(/^--f(o(r(ce?)?)?)?$/, "f") && !dry) { what = "git clean -f"; targets = []; }
    if (sub === "push" && !dry) {
      if (has(/^--f(o(r(ce?)?)?)?$|^--mi(r(r(or?)?)?)?$/, "f") || plain.some((x) => x.value.startsWith("+"))) { what = "force push"; targets = plain; }
      else if (has(/^--del(e(te?)?)?$/, "d") || plain.some((x) => /^:./.test(x.value))) { what = "delete remote branch"; targets = plain; }
    }
    if (sub === "branch" && (has(/^-D$/, "D") || (has(/^--del(e(te?)?)?$/, "d") && has(/^--f(o(r(ce?)?)?)?$/, "f")))) { what = "git branch -D"; targets = plain; }
    if (!what) return;
    if (o.xargs) hit("unknown", what);
    if (moved && (!gitCwds || gitCwds.some((d) => this.outside(d)))) hit("forbidden-delete", "", moved.value);
    this.confirm(what, targets.map((x) => x.value), o);
  }

  deletes(what, targets, env, o, allowDot) {
    if (o.xargs) hit("unknown", what);
    for (const t of targets) {
      const bad = this.forbidden(t, env, allowDot);
      if (bad) hit("forbidden-delete", what, bad);
    }
    if (targets.some((t) => t.glob || t.brace)) hit("unknown", what);
    if (targets.length) this.confirm(what, targets.map((t) => t.value), o);
  }

  forbidden(t, env, allowDot) {
    const v = t.value;
    if (t.dyn || /[$`]/.test(v)) return v;
    if (v === "") return "";
    let abs;
    // Absolute and ~ paths keep their ".." so that the physical reading walks them component by component.
    if (v === "~" || v.startsWith("~/")) abs = home() + v.slice(1);
    else if (v.startsWith("~")) return v;
    else if (!(allowDot && (v === "." || v === "./")) && /^(\/|\*|\.\.?\/?\*?)$/.test(v)) return v;
    else if (path.isAbsolute(v)) abs = v;
    else if (!env.cwds) return v;
    const all = abs ? readings("/", abs) : env.cwds.flatMap((d) => readings(d, v));
    return all.some((a) => this.outside(a)) ? v : "";
  }

  /**
   * A path that is home, root, outside the repository, or an ancestor of the repository or of home, both as written
   * and with the symlinks of its existing part resolved.
   */
  outside(abs) {
    const check = (a, base, h) => a === h || a === "/" || !inside(base, a) || encloses(a, base) || encloses(a, h);
    const real = realPath(abs);
    // A path that is already physical is compared with the physical repository only.
    return (real !== abs && check(abs, this.base, home())) || check(real, realPath(this.base), realPath(home()));
  }

  confirm(what, targets, o) {
    const marker = o.marker || "";
    if (!marker) hit("irreversible", what, targets.join(" "));
    if (!targets.length) { if (marker.length < 3) hit("irreversible", what, ""); return; }
    const marks = markerWords(marker);
    if (!targets.every((t) => marks.has(norm(t)))) hit("irreversible", what, targets.join(" "));
  }
}

// For the --output scan, per subcommand: options whose next word is always their value (text, never an option of its
// own), and flags that never take the next word (checked against git: `git <sub> <flag> --bogus` still rejects
// --bogus, or git rejects the flag itself). Any other option may take the next word. On the log family -e, --format,
// --sort and --points-at take no next word, nor does shortlog's --committer; -n takes one, except in shortlog.
const GIT_LOG_FLAGS = "-[pusiEFPmcrtzwbRa]|--(" + [
  "all|oneline|stat|patch|numstat|shortstat|summary|name-only|name-status|raw|graph|decorate|no-decorate|merges",
  "no-merges|first-parent|reverse|full-history|regexp-ignore-case|fixed-strings|extended-regexp|perl-regexp",
  "basic-regexp|all-match|invert-grep|pickaxe-all|pickaxe-regex|branches|tags|remotes|source|date-order|topo-order",
  "author-date-order|left-right|cherry-pick|boundary|abbrev-commit|no-abbrev-commit|color|no-color|no-patch|quiet",
  "ignore-all-space|ignore-space-change|word-diff|minimal|full-index|binary|no-renames|find-renames|relative",
  "simplify-by-decoration|use-mailmap|mailmap|show-signature|parents|children|exit-code|check|compact-summary",
  "dirstat|histogram|patience|follow|no-walk|cached|staged|stdout|cover-letter|count|objects",
].join("|") + ")";
const GIT_GREP_FLAGS = "-[nFiEPGwvlLchHIoqzra]+|--(" + [
  "fixed-strings|line-number|ignore-case|extended-regexp|perl-regexp|basic-regexp|word-regexp|invert-match",
  "files-with-matches|files-without-match|count|cached|untracked|no-index|recurse-submodules|all-match|and|or|not",
  "full-name|break|heading|show-function|function-context|column|only-matching|null|quiet|text",
].join("|") + ")";
const GIT_REF_FLAGS = "-[lavrin]|-vv|--(list|all|remotes|verbose|no-color|color|column|no-column|omit-empty|ignore-case|" +
  "show-current|shell|perl|python|tcl)";
const GIT_SCAN = [
  [/^shortlog$/, /^(-[SG]|--(grep|author))$/, new RegExp(`^(${GIT_LOG_FLAGS}|-[nsec]+|--(numbered|email|committer))$`)],
  [/^(log|show|diff|diff-tree|diff-index|diff-files|format-patch|whatchanged|rev-list)$/, /^(-[SG]|--(grep|author|committer))$/,
    new RegExp(`^(${GIT_LOG_FLAGS})$`)],
  [/^grep$/, /^-e$/, new RegExp(`^(${GIT_GREP_FLAGS})$`)],
  [/^(branch|tag|for-each-ref)$/, /^--format$/, new RegExp(`^(${GIT_REF_FLAGS})$`)],
];
// Subcommands that reject --output, checked against git (blame, revert, cherry-pick, bundle, archive and the log and
// diff families accept it).
const GIT_NO_OUTPUT = /^(grep|branch|tag|for-each-ref|status|ls-files|ls-tree|cat-file|show-ref|rev-parse|describe|cherry|config|notes|remote|worktree|count-objects|commit|merge|add|checkout|switch|restore|apply|am)$/;
// Options of git subcommands that take a required value: short letters (attached or the next word) and long names.
const GIT_SUB_VALUE = {
  push: ["o", ["push-option", "repo", "receive-pack", "exec"]],
  clean: ["e", ["exclude"]],
  branch: ["u", ["format", "sort", "points-at", "set-upstream-to"]],
};
/**
 * Options of a git subcommand in order, one entry per flag (valid short bundles split into "-x"), the operands,
 * whether --help is a real option, and whether an abbreviation of a value option was used. A value option also
 * matches by unambiguous prefix (as git reads it), and its value is skipped; everything else is read as a flag.
 */
function gitOptions(sub, rest) {
  const [short, long] = GIT_SUB_VALUE[sub] || ["", []];
  const flags = [], plain = [];
  let help = false, abbreviated = false;
  for (let k = 0; k < rest.length; k++) {
    const v = rest[k].value;
    if (v === "--") { plain.push(...rest.slice(k + 1)); break; }
    if (!isOpt(v)) { plain.push(rest[k]); continue; }
    if (v.startsWith("--")) {
      const name = v.slice(2).split("=")[0];
      if (v === "--help") help = true;
      flags.push("--" + name);
      if (name && long.some((l) => l.startsWith(name))) {
        if (!long.includes(name)) abbreviated = true;
        if (!v.includes("=")) k++;
      }
      continue;
    }
    // Only letters and digits form a bundle; git stops at anything else with an error.
    for (let j = 1; j < v.length && /[a-zA-Z0-9]/.test(v[j]); j++) {
      flags.push("-" + v[j]);
      if (short.includes(v[j])) { if (j === v.length - 1) k++; break; }
    }
  }
  return { flags, plain, help, abbreviated };
}

// Interpreter options that take the next word as a value, so that it is not read as the script path.
const CODE_VALUE = {
  node: ["rC", ["require", "import", "loader", "experimental-loader", "input-type", "env-file", "conditions", "title", "watch-path", "env-file-if-exists",
    "dns-result-order", "redirect-warnings", "test-reporter", "test-reporter-destination", "test-name-pattern", "test-skip-pattern", "test-concurrency", "test-timeout", "test-shard"]],
  bun: ["rc", ["preload", "cwd", "env-file", "config"]],
  python: ["WXQm", ["check-hash-based-pycs"]],
  ruby: ["rICE", ["encoding", "external-encoding", "internal-encoding", "disable", "enable", "backtrace-limit", "crash-report", "dump", "parser"]], perl: ["IMm", []], php: ["cdz", []], lua: ["l", []], osascript: ["ls", []],
};
// Interpreters whose option list the guard reads: options after which nothing is read as a program, and long
// options known to take no value. Any other long option is read both ways (flag, or taking the next word).
const CODE_STRICT = {
  node: [/^(-v|--version|-h|--help|--test|--run|--v8-options|-c|--check)$/,
    /^--(no-[\w-]+|test-only|watch|inspect|inspect-brk|inspect-wait|enable-source-maps|expose-gc|trace-warnings|trace-deprecation|trace-uncaught|throw-deprecation|pending-deprecation|abort-on-uncaught-exception|preserve-symlinks|preserve-symlinks-main|experimental-(strip-types|transform-types|vm-modules|test-coverage|detect-module|require-module|sqlite|wasm-modules|import-meta-resolve))$/],
  python: [/^(-V+|--version|-h|--help|--help-env|--help-xoptions|--help-all)$/, /^$/],
  ruby: [/^(-v|--version|-h|--help)$/, /^--(verbose|yjit|jit|disable-gems|enable-gems)$/],
  perl: [/^(-v|-V(:.*)?|-h|--version|--help)$/, /^$/],
};
// Inline-code letters of python/ruby/perl, and the letters before which a bundle ends because they take the rest
// of the word (or the next word) as their value: `-c'code'` is code, `-Mmodule` and `-i.bak` are not.
const INLINE = { python: ["c", "WXQm"], ruby: ["e", "rICEFxi"], perl: ["eE", "IMmCDFxi"] };
// Letters with an optional value that the bundle continues after (checked against ruby and perl): `-W0e`, `-0777e`,
// `-l012e`, `-Kue`, `-dte` and `-Ve` all run the -e code; `-W:name`, `-d:Mod` and `-V:name` take the rest of the word.
const OPTIONAL = {
  ruby: { 0: /^[0-7]*/, W: /^(:.*|[0-7]?)/, T: /^\d*/, K: /^.?/ },
  perl: { 0: /^(x[0-9a-fA-F]*|[0-7]*)/, l: /^[0-7]*/, d: /^t?([:=].*)?/, V: /^(:.*)?/ },
};
// A python program that only prints string literals (`print("rm -rf")`): it names a command without running one.
const PY_STRING = String.raw`(?:"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*')`;
const PY_PRINT = String.raw`print\(\s*(?:${PY_STRING}(?:\s*,\s*${PY_STRING})*\s*)?\)`;
const PRINTS_LITERALS = new RegExp(String.raw`^\s*${PY_PRINT}(?:\s*[;\n]\s*${PY_PRINT})*\s*;?\s*$`);
// A ruby or perl program that only prints string literals or the current line, optionally under `if /regex/`: double
// quotes and regexes hold no $, @, # or braces (no interpolation, no embedded code).
const RP_STRING = String.raw`(?:'(?:[^'\\\n]|\\.)*'|"(?:[^"\\\n$@#{}]|\\[^\n])*")`;
const RP_PRINT = String.raw`(?:print|puts)(?:\s*\(\s*(?:${RP_STRING}(?:\s*,\s*${RP_STRING})*)?\s*\)|\s+${RP_STRING}(?:\s*,\s*${RP_STRING})*)?(?:\s+if\s+\/(?:[^/\\\n$@#{}]|\\[^\n])*\/[imsx]*)?`;
const RP_PRINTS = new RegExp(String.raw`^\s*${RP_PRINT}(?:\s*[;\n]\s*${RP_PRINT})*\s*;?\s*$`);
// An awk program that only selects lines with a /regex/ and prints them, or prints line numbers, fields and string
// literals: no system(), getline, pipe or redirect, so it reads and prints only.
const AWK_ITEM = String.raw`(?:NR|FNR|NF|FILENAME|\$(?:\d+|NF)|"(?:[^"\\\n]|\\.)*")`;
const AWK_READS = new RegExp(String.raw`^\s*(?=\S)(?:\/(?:[^/\\\n]|\\.)+\/)?\s*(?:\{\s*print(?:\s+${AWK_ITEM}(?:\s*,?\s*${AWK_ITEM})*)?\s*;?\s*\})?\s*$`);

/**
 * Where each reading of an interpreter command line ends: "done" (nothing is read as a program), "script", or
 * "stdin". An unknown long option is also read as taking the next word.
 */
function codeReadings(key, values) {
  const [short, long] = CODE_VALUE[key] || ["", []];
  const [done, flag] = CODE_STRICT[key];
  const out = new Set();
  // Each option index is read once: every reading from the same index ends the same way (linear in the words).
  const seen = new Set();
  const read = (k) => {
    for (;;) {
      if (seen.has(k)) return;
      seen.add(k);
      if (k >= values.length || !isOpt(values[k])) break;
      const v = values[k];
      if (v === "--") { k++; break; }
      if (done.test(v.split("=")[0])) return out.add("done");
      if (v.startsWith("--")) {
        if (v.includes("=") || flag.test(v)) { k++; continue; }
        if (long.includes(v.slice(2))) { k += 2; continue; }
        read(k + 2);
        k++;
        continue;
      }
      const sv = shortValue(v, short);
      if (sv?.ch === "m" && key === "python") return out.add("done"); // -m runs a module
      k += sv && !sv.rest ? 2 : 1;
    }
    out.add(k < values.length && values[k] !== "-" ? "script" : "stdin");
  };
  read(0);
  return out;
}

/**
 * The code an interpreter runs: -e/-c text, an awk program, or stdin when no script file is named (or when some
 * reading of the options names none). null when every reading takes the program from a stdin the guard cannot read.
 */
function codeOf(name, values, o) {
  if (/awk$/.test(name)) return AWK_READS.test(values[0] || "") ? "" : values.join(" ");
  const flag = {
    node: /^(-e|--eval|-p|--print)$/, bun: /^(-e|--eval|-p|--print)$/, deno: /^(-e|--eval|eval)$/,
    php: /^-r$/, osascript: /^-e$/, lua: /^-e$/, Rscript: /^-e$/, expect: /^-c$/,
  }[name];
  const key = /^python/.test(name) ? "python" : name;
  const [short, long] = CODE_VALUE[key] || ["", []];
  const code = [];
  let inPlace = false, script = null;
  // Every interpreter reads its options up to the script path (or "-", stdin); later words are the script's argv.
  for (let k = 0; k < values.length; k++) {
    const v = values[k];
    if (v === "-") { script = v; break; }
    if (v === "--") { script = values[k + 1] ?? null; break; }
    if (INLINE[key]) {
      // python, ruby and perl: python also stops at its -c code and at -m.
      if (!isOpt(v)) { script = v; break; }
      const sv = shortValue(v, INLINE[key].join(""), OPTIONAL[key]);
      if (sv && INLINE[key][0].includes(sv.ch)) {
        if (sv.rest || k + 1 < values.length) code.push(sv.rest || values[++k]);
        if (key === "python") break;
        continue;
      }
      if (sv?.ch === "m" && key === "python") break;
      if (sv?.ch === "i") inPlace = true;
      // A value in the next word is taken even when it starts with "-" (`python3 -W -cx`: -cx is the -W value).
      if ((sv && !sv.rest && short.includes(sv.ch)) || (v.startsWith("--") && !v.includes("=") && long.includes(v.slice(2)))) k++;
      continue;
    }
    // node also takes -pe and -ep (print and eval), which run the next word.
    if (flag && (flag.test(v) || (/^(node|bun)$/.test(key) && /^-(pe|ep)$/.test(v)))) { if (k + 1 < values.length) code.push(values[++k]); continue; }
    if (/^--(eval|print)=/.test(v)) { code.push(v.replace(/^--(eval|print)=/, "")); continue; }
    if (!isOpt(v)) {
      // `deno run` and `bun run` name the script next. After an unknown long option the word may be its value, so the
      // words after it are still read as options.
      if (/^(deno|bun)$/.test(key) && v === "run" && !values.slice(0, k).some((x) => !isOpt(x))) continue;
      const prev = values[k - 1] || "";
      const strict = CODE_STRICT[key];
      const unclear = /^--[^=]+$/.test(prev) && !long.includes(prev.slice(2)) && !(strict && (strict[0].test(prev) || strict[1].test(prev)));
      if (!unclear) { script = v; break; }
      continue;
    }
    const sv = shortValue(v, short);
    if ((sv && !sv.rest) || (v.startsWith("--") && !v.includes("=") && long.includes(v.slice(2)))) k++;
  }
  if (code.length) return (key === "python" ? PRINTS_LITERALS.test(code[0]) : /^(ruby|perl)$/.test(key) && !inPlace && RP_PRINTS.test(code.join("\n"))) ? "" : code.join("\n");
  if (CODE_STRICT[key]) {
    const ends = codeReadings(key, values);
    if (!ends.has("stdin")) return "";
    if (o.hasStdin()) return o.stdin();
    // Every reading takes the program from a stdin the guard cannot see (inside a payload, stdin is the outer one).
    return ends.size === 1 && !o.depth ? null : "";
  }
  return !script || script === "-" ? o.stdin() : "";
}

const KNOWN = ["rm", "find", "git", "dd", "unlink", "rmdir", "xargs", "eval", "sh", "bash", "zsh", "dash", "ksh", "psql", "mysql", "sqlite3", "terraform", "kubectl"];
/** The known command a glob command word can match (linear-time matcher), or null. */
function globName(glob) {
  const toks = [];
  for (let k = 0; k < glob.length; k++) {
    const ch = glob[k];
    if (ch === "*") { if (toks[toks.length - 1] !== "*") toks.push("*"); }
    else if (ch === "?") toks.push("?");
    else if (ch === "[") {
      const e = glob.indexOf("]", k + 1);
      if (e < 0) return null;
      try { toks.push(new RegExp("[" + glob.slice(k + 1, e).replace(/^!/, "^").replace(/\\/g, "\\\\") + "]")); } catch { return null; }
      k = e;
    } else toks.push({ ch });
  }
  const match = (name) => {
    let dp = Array(name.length + 1).fill(false);
    dp[0] = true;
    for (const t of toks) {
      const next = Array(name.length + 1).fill(false);
      if (t === "*") { let any = false; for (let j = 0; j <= name.length; j++) next[j] = any = any || dp[j]; }
      else for (let j = 1; j <= name.length; j++) next[j] = dp[j - 1] && (t === "?" || (t instanceof RegExp ? t.test(name[j - 1]) : t.ch === name[j - 1]));
      dp = next;
    }
    return dp[name.length];
  };
  return KNOWN.find(match) || null;
}

/**
 * New detections. Returns null or { rule, what, target }; rule is killswitch, forbidden-delete, irreversible or unknown.
 * `lx` is the top-level reading of cmd when the caller already has it.
 */
export function detect(cmd, cwd, root, lx = lex(cmd)) {
  const d = new Detector(cwd, root);
  try {
    d.walk(cmd, { cwds: [cwd], nested: false }, 0, lx);
    return null;
  } catch (e) {
    if (e instanceof Hit) return { rule: e.rule, what: e.what, target: e.target };
    throw e;
  }
}

/** Simple commands of a shell text (top level, from `lx` when given, and substitutions), for heavy-job detection. */
export function commandWords(cmd, lx = lex(cmd)) {
  const out = [];
  const visit = (cmds, depth) => {
    if (depth > 4) return;
    for (const c of cmds) {
      if (c.words.length && !c.header) out.push(c.words);
      for (const w of c.words) for (const s of w.subs) visit(lex(s, true).cmds, depth + 1);
    }
  };
  visit(lx.cmds, 0);
  return out;
}
