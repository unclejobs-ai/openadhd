// open-adhd core · shell command guard. Three parts:
// 1. `legacyCheck` is the original text check, unchanged. Whatever it blocks stays blocked unless
// 2. `allowlisted` proves the block came only from prose in a plainly understood command (commit messages, search
//    patterns, echo text, comments, a marker on another line), and
// 3. `detect` adds what the text check misses: quoting, wrappers, interpreters, xargs/find -exec, cd, ~user.
import os from "node:os";
import path from "node:path";
import { DESTRUCTIVE, KILL_SWITCH_TOUCH, segments, forbiddenTarget, gitRoot } from "./commands.mjs";
import { lex, decodeEscapes } from "./shell.mjs";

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
const VIEW = new Set(["cat", "head", "tail", "wc", "ls", "stat", "file", "test", "["]);
const SINK = new Set(["wc", "pbcopy", "head", "tail", "grep", "egrep", "fgrep", "rg", "sort", "uniq", "cat", "jq", "tr", "cut"]);
const XARGS_VALUE = /^(-[IJLnPsEdaRS]|--(max-args|max-lines|max-procs|delimiter|arg-file|max-chars|process-slot-var))$/;
const GIT_VALUE = /^(-C|-c|--git-dir|--work-tree|--namespace|--exec-path|--super-prefix|--config-env)$/;

const isOpt = (v) => v.startsWith("-") && v !== "-";
const before = (words, stop = "--") => { const k = words.findIndex((w) => w.value === stop); return k < 0 ? words : words.slice(0, k); };
const range = (from, to) => Array.from({ length: Math.max(0, to - from) }, (_, k) => from + k);

/** Index of the first word after the options of `xargs` (the command it runs). */
function xargsCommand(words, i) {
  while (i < words.length) {
    const v = words[i].value;
    if (!isOpt(v)) break;
    if (v === "--") return i + 1;
    if (XARGS_VALUE.test(v) || /^-[0-9a-zA-Z]*[IJLnPsEdaRS]$/.test(v) && v.length > 2) i += 2;
    else i++;
  }
  return i;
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
const shortHas = (v, ch) => /^-[a-zA-Z0-9]+$/.test(v) && v.includes(ch);
const valueAfter = (words, from, re) => range(from, words.length).filter((k) => re.test(words[k - 1]?.value || "") && k > from);

/** Word indexes of a command that are prose (never run), or null when the command has no allowlist rule. */
function proseWords(cmds, idx) {
  const c = cmds[idx];
  const w = c.words;
  const name = w[0].value;
  const all = range(1, w.length);
  if (SEARCH.has(name)) return w.some((x) => /^--(pre|pager|hostname-bin)/.test(x.value)) ? null : all;
  if (VIEW.has(name) || name === "jq") return all;
  if (name === "echo" || name === "printf") return all;
  if (name === "xargs") {
    const k = xargsCommand(w, 1);
    return w[k] && (SEARCH.has(w[k].value) || VIEW.has(w[k].value)) ? range(k + 1, w.length) : null;
  }
  if (name === "find") {
    const out = [];
    for (let k = 1; k < w.length; k++) {
      if (!/^-(exec|execdir|ok|okdir)$/.test(w[k].value)) continue;
      if (!w[k + 1] || !SEARCH.has(w[k + 1].value)) return null;
      for (k += 2; k < w.length && !/^[;+]$/.test(w[k].value); k++) out.push(k);
    }
    return out.length ? out : null;
  }
  if (name === "sed") {
    const args = w.slice(1).map((x) => x.value);
    const script = args.filter((v) => !isOpt(v));
    return args.includes("-n") && args.every((v) => !isOpt(v) || v === "-n") && script.length >= 1
      && /^(\/[^/\\;]*\/|\d+)(,(\/[^/\\;]*\/|\+?\d+|\$))?p$/.test(script[0]) ? [1 + args.indexOf(script[0])] : null;
  }
  if (name === "gh") {
    const sub = w[1]?.value;
    if (/^(pr|issue|release)$/.test(sub)) return [...valueAfter(w, 2, /^(--title|-t|--body|-b|--notes)$/), ...range(2, w.length).filter((k) => /^--(title|body|notes)=/.test(w[k].value))];
    if (sub === "api") return [...valueAfter(w, 2, /^(-f|-F|--field|--raw-field)$/), ...range(2, w.length).filter((k) => /^--(field|raw-field)=/.test(w[k].value))];
    return null;
  }
  if (name === "dd") {
    const of = range(1, w.length).filter((k) => /^of=/.test(w[k].value));
    return of.length && of.every((k) => /^of=\/dev\/(null|stdout|stderr)$/.test(w[k].value)) ? of : null;
  }
  if (name !== "git") return null;
  const s = gitSubcommand(w);
  const sub = w[s]?.value;
  const rest = range(s + 1, w.length);
  const opts = before(w.slice(s + 1)).map((x) => x.value);
  if (/^(clean|push)$/.test(sub) && opts.some((v) => v === "--dry-run" || shortHas(v, "n"))) {
    return rest.filter((k) => /^(--force|--mirror|--delete)$/.test(w[k].value) || shortHas(w[k].value, "f") || shortHas(w[k].value, "d") || /^[+:]/.test(w[k].value));
  }
  const message = () => [
    ...valueAfter(w, s + 1, /^(-[a-zA-Z]*m|--message)$/),
    ...rest.filter((k) => /^(-m.|--message=)/.test(w[k].value)),
  ];
  if (sub === "commit" || sub === "tag") return message();
  if (sub === "notes" && /^(add|append)$/.test(w[s + 1]?.value)) return message();
  if (sub === "stash" && /^(push|save)$/.test(w[s + 1]?.value)) return sub === "stash" && w[s + 1].value === "save" ? range(s + 2, w.length).filter((k) => !isOpt(w[k].value)) : message();
  if (/^(log|show|shortlog|diff|blame|status|grep)$/.test(sub)) {
    if (sub === "grep" && w.some((x) => /^(-O|--open-files-in-pager)/.test(x.value))) return null;
    return [
      ...rest.filter((k) => !isOpt(w[k].value) || /^(--grep=|--author=|--committer=|-S.|-G.)/.test(w[k].value)),
      ...valueAfter(w, s + 1, /^(-S|-G|-e|--grep|--author|--committer)$/),
    ];
  }
  return null;
}

const writesFile = (c) => c.words.some((w) => /^--output/.test(w.value))
  || c.redirs.some((r) => r.target && /^(>|>>|&>|&>>|>\|)$/.test(r.op) && !/^\/dev\/(null|stdout|stderr)$/.test(r.target.value));

/**
 * True when every command is in the plain subset and the original check passes once prose words are replaced,
 * comments other than the marker are dropped, and each marker is read with its own command only. Prose can only
 * flow on into plain text sinks: a command with prose may pipe only into SINK commands, and when it writes a file,
 * every command in the input must be one with an allowlist rule.
 */
export function allowlisted(cmd, cwd, root) {
  const lx = lex(cmd);
  if (lx.unknown || !lx.cmds.length) return false;
  const rules = lx.cmds.map((c, idx) => (c.words.length ? proseWords(lx.cmds, idx) : null));
  for (const [idx, c] of lx.cmds.entries()) {
    if (c.header || c.assigns.length || c.docs.length || c.strings.length || c.subs.length || c.late || !c.words.length) return false;
    const w0 = c.words[0];
    if (w0.glob || w0.brace || w0.quoted || w0.value.includes("/")) return false;
    const prose = new Set(rules[idx] || []);
    if (prose.size) {
      for (let k = idx; lx.cmds[k] && lx.cmds[k].sep === "|"; k++) if (!SINK.has(lx.cmds[k + 1]?.words[0]?.value)) return false;
      if (writesFile(c) && rules.some((r) => r === null)) return false;
    }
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
  ["DB drop/truncate", /\b(drop\s+(table|database|schema)|truncate\s+(table\s+)?[A-Za-z_"`][\w"`.]*)/i],
  ["disk overwrite", /\bdd\b[^;&|\n]*\bof=\/dev\/(?!null\b|stdout\b|stderr\b)/],
  ["infra destroy", /\b(terraform|tofu|pulumi)\b[^;&|\n]*\sdestroy\b|\bkubectl\b[^;&|\n]*\sdelete\s+(ns|namespaces?)\b/],
];

/** Code that is about to run (an -c script, stdin of a shell, eval text): any destructive pattern blocks. */
function scanCode(text) {
  const flat = String(text)
    .replace(/\$'((?:\\[\s\S]|[^'\\])*)'/g, (_, b) => decodeEscapes(b))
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

/** A literal directory for cd / git -C, or null when it cannot be known. */
function moveTo(w, cwd) {
  if (!w) return home();
  const v = w.value;
  if (w.dyn || w.glob || w.brace || v === "-") return null;
  if (v === "~" || v.startsWith("~/")) return path.join(home(), v.slice(1));
  if (v.startsWith("~")) return null;
  if (path.isAbsolute(v)) return path.resolve(v);
  return cwd === null ? null : path.resolve(cwd, v);
}

class Detector {
  constructor(cwd, root) { this.cwd0 = cwd; this.root = root; this._base = undefined; }
  get base() { if (this._base === undefined) this._base = this.root || gitRoot(this.cwd0) || this.cwd0; return this._base; }

  walk(text, env, depth = 0) {
    if (depth > 6) hit("unknown", "nested shell");
    const lx = lex(text, env.nested);
    for (const c of lx.cmds) {
      const nested = { ...env, nested: true };
      for (const w of [...c.words, ...c.assigns, ...c.strings, ...c.redirs.map((r) => r.target).filter(Boolean)]) for (const sub of w.subs) this.walk(sub, nested, depth + 1);
      for (const sub of c.subs) this.walk(sub, nested, depth + 1);
      this.simple(c, env, depth);
    }
  }

  simple(c, env, depth) {
    for (const a of c.assigns) if (OFF_ENV.test(a.value)) hit("killswitch");
    for (const r of c.redirs) if (r.target && />/.test(r.op) && OFF_PATH.test(r.target.value)) hit("killswitch");
    if (c.header || !c.words.length) return;
    this.run(c.words, c, env, { marker: c.marker, xargs: false, depth, stdin: () => this.stdin(c, depth) });
  }

  /** stdin text of a command: heredoc bodies, here-strings, and what the command before the pipe prints. */
  stdin(c, depth) {
    const parts = [...c.docs.map((d) => d.body), ...c.strings.map((w) => w.value)];
    for (const r of c.redirs) if (r.op === "<" && r.target?.subs.length) parts.push(...r.target.subs);
    if (c.pipeIn) parts.push(this.printed(c.pipeIn, depth));
    return parts.join("\n");
  }
  printed(p, depth) {
    const words = p.words.map((w) => w.value);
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

  payload(text, env, depth) { scanCode(text); this.walk(text, { ...env, nested: true }, depth + 1); }

  /** Follow wrappers to the command that really runs, then check it. */
  run(words, c, env, o) {
    let i = 0;
    // Index of the first word after a wrapper's options; valueFlag names the options that take a value.
    const skip = (valueFlag, k = i + 1) => {
      while (k < words.length) {
        const v = words[k].value;
        if (v === "--") return k + 1;
        if (!isOpt(v)) return k;
        k += valueFlag && valueFlag.test(v) ? 2 : 1;
      }
      return k;
    };
    while (i < words.length) {
      const w = words[i];
      if (!w.dyn && !w.glob && !w.brace && /^[A-Za-z_][A-Za-z0-9_]*=/.test(w.value) && i > 0) { if (OFF_ENV.test(w.value)) hit("killswitch"); i++; continue; }
      let name = path.posix.basename(w.value);
      if (w.glob && !w.dyn && !w.brace) name = globName(name);
      if (!name || w.dyn || w.brace) return this.dynamic(words.slice(i));
      const args = words.slice(i + 1);
      switch (name) {
        case "sudo": i = skip(/^-[a-zA-Z]*[ugCDhprtTU]$/); continue;
        case "doas": i = skip(/^-[a-zA-Z]*[uC]$/); continue;
        case "nice": i = skip(/^-n$/); continue;
        case "nohup": case "noglob": case "nocorrect": case "builtin": case "unbuffer": case "coproc": i++; continue;
        case "time": i = skip(null); continue;
        case "exec": i = skip(/^-a$/); continue;
        case "command": if (args.some((x) => /^-[a-zA-Z]*[vV]/.test(x.value))) return; i = skip(null); continue;
        case "stdbuf": i = skip(/^-[ioe]$/); continue;
        case "caffeinate": i = skip(/^-[a-zA-Z]*[tw]$/); continue;
        case "arch": i = skip(/^-[ed]$/); continue;
        case "taskpolicy": i = skip(/^-[cdgtlp]$/); continue;
        case "ionice": i = skip(/^-[cnt]$/); continue;
        case "chrt": i = skip(null) + 1; continue;
        case "sandbox-exec": i = skip(/^-[fnpD]$/); continue;
        case "script": { i = skip(/^-[tF]$/); i++; continue; }
        case "timeout": case "gtimeout": i = skip(/^-[sk]$/) + 1; continue;
        case "env": {
          let k = i + 1;
          while (k < words.length) {
            const v = words[k].value;
            if (v === "--") { k++; break; }
            if (/^(-S|--split-string)$/.test(v) || /^-[a-zA-Z]*S$/.test(v)) return this.payload([words[k + 1]?.value || "", ...words.slice(k + 2).map((x) => x.value)].join(" "), env, o.depth);
            if (/^(-S.|--split-string=)/.test(v)) return this.payload([v.replace(/^(-S|--split-string=)/, ""), ...words.slice(k + 1).map((x) => x.value)].join(" "), env, o.depth);
            if (/^-[a-zA-Z]*[uCP]$/.test(v) || /^--(unset|chdir)$/.test(v)) { k += 2; continue; }
            if (isOpt(v)) { k++; continue; }
            if (/^[A-Za-z_][A-Za-z0-9_]*=/.test(v)) { if (OFF_ENV.test(v)) hit("killswitch"); k++; continue; }
            break;
          }
          i = k;
          continue;
        }
        case "watch": return this.payload(words.slice(skip(/^-[ndgq]$/)).map((x) => x.value).join(" "), env, o.depth);
        case "parallel": { const k = words.findIndex((x) => /^:::+$/.test(x.value)); return this.run(words.slice(i + 1, k < 0 ? words.length : k), c, env, { ...o, xargs: true }); }
        case "xargs": return this.run(words.slice(xargsCommand(words, i + 1)), c, env, { ...o, xargs: true });
        case "eval": return this.payload(args.map((x) => x.value).join(" "), env, o.depth);
        case "trap": if (args[0] && !isOpt(args[0].value)) this.payload(args[0].value, env, o.depth); return;
        case "source": case ".": {
          const f = args[0];
          if (f && (f.dyn || /^(\/dev\/stdin|-|\/dev\/fd\/\d+)$/.test(f.value))) this.payload([o.stdin(), ...f.subs].join("\n"), env, o.depth);
          return;
        }
        case "su": {
          const k = args.findIndex((x) => /^(-c|--command)$/.test(x.value));
          if (k >= 0) this.payload(args[k + 1]?.value || "", env, o.depth);
          const eq = args.find((x) => /^--command=/.test(x.value));
          if (eq) this.payload(eq.value.slice(10), env, o.depth);
          return;
        }
        case "ssh": {
          const k = skip(/^-[a-zA-Z]*[bcDEeFIiJLlmOopQRSWw]$/);
          const remote = words.slice(k + 1).map((x) => x.value).join(" ");
          // The remote command also reads this command's stdin (for example a local heredoc fed to a remote psql).
          if (remote) { this.payload(remote, env, o.depth); this.run(lex(remote, true).cmds[0]?.words || [], c, env, { ...o, marker: "" }); }
          return;
        }
        case "open-adhd": case "openadhd": case "openadhd.mjs": {
          const k = words.findIndex((x) => x.value === "--");
          if (args[0]?.value === "heavy" && k > i) { i = k + 1; continue; }
          return;
        }
        case "npx": case "bunx": {
          const k = args.findIndex((x) => /^(-c|--call)$/.test(x.value));
          if (k >= 0) return this.payload(args[k + 1]?.value || "", env, o.depth);
          i = skip(/^(-p|--package|-w|--workspace)$/);
          continue;
        }
        case "npm": case "pnpm": case "yarn": {
          let k = skip(/^(--prefix|-C|--dir|-w|--workspace|--filter|-F|--cwd)$/);
          if (!/^(exec|dlx|x)$/.test(words[k]?.value)) return;
          const call = words.slice(k + 1).findIndex((x) => /^(-c|--call)$/.test(x.value));
          if (call >= 0) return this.payload(words[k + 2 + call]?.value || "", env, o.depth);
          i = skip(/^(-p|--package|--filter|-F)$/, k + 1);
          continue;
        }
        default:
          return this.final(name, args, c, env, o);
      }
    }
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
    if (WRITERS.has(name) && values.some((v) => OFF_PATH.test(v) || OFF_ENV.test(v))) hit("killswitch");
    if (name === "cd" || name === "pushd") {
      const to = moveTo(args.find((x) => !isOpt(x.value) || x.value === "-"), env.cwd);
      env.cwd = to === null || to === home() || encloses(to, this.base) ? null : to;
      return;
    }
    if (name === "popd") { env.cwd = null; return; }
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
    if (CODE.has(name)) { const code = codeOf(name, values, o); if (code) scanCode(code); }
  }

  shell(name, args, c, env, o) {
    let i = 0, cmode = false, noexec = false;
    while (i < args.length) {
      const v = args[i].value;
      if (v === "--" || v === "-") { i++; break; }
      if (/^[-+][a-zA-Z]+$/.test(v)) {
        if (v[0] === "-" && v.includes("c")) cmode = true;
        if (v[0] === "-" && v.includes("n") && name !== "busybox") noexec = true;
        i += /[oO]$/.test(v) ? 2 : 1;
        continue;
      }
      if (v.startsWith("--")) { i += /^--(rcfile|init-file)$/.test(v) ? 2 : 1; continue; }
      break;
    }
    if (name === "busybox") return this.run(args, c, env, o);
    if (noexec) return;
    if (cmode) return this.payload(args.slice(i).map((x) => x.value).join(" "), env, o.depth);
    const file = args[i];
    if (!file || file.dyn || /^(\/dev\/stdin|-|\/dev\/fd\/\d+)$/.test(file.value)) this.payload([o.stdin(), ...(file ? [file.value, ...file.subs] : [])].join("\n"), env, o.depth);
  }

  find(args, c, env, o) {
    let i = 0;
    const roots = [];
    while (i < args.length) {
      const v = args[i].value;
      if (v === "-f" && args[i + 1]) { roots.push(args[i + 1]); i += 2; continue; }
      if (/^-[HLPEXsxd]+$/.test(v)) { i++; continue; }
      break;
    }
    while (i < args.length && !/^[-(!]/.test(args[i].value)) roots.push(args[i++]);
    let destructive = args.slice(i).some((x) => x.value === "-delete");
    for (let k = i; k < args.length; k++) {
      if (!/^-(exec|execdir|ok|okdir)$/.test(args[k].value)) continue;
      let e = k + 1;
      while (e < args.length && !/^[;+]$/.test(args[e].value)) e++;
      const sub = args.slice(k + 1, e);
      const head = path.posix.basename(sub[0]?.value || "");
      if (DELETERS.has(head)) destructive = true;
      else if (sub.length) this.run(sub, c, env, { ...o, xargs: true, marker: "" });
      k = e;
    }
    if (!destructive) return;
    if (!roots.length) roots.push({ value: ".", dyn: false, glob: false, brace: false, subs: [] });
    this.deletes("find -delete", roots, env, o, true);
  }

  git(args, c, env, o) {
    let gitCwd = env.cwd, moved = null;
    const aliases = {};
    let i = 0;
    while (i < args.length) {
      const v = args[i].value;
      if (v === "-C") { moved = args[i + 1]; gitCwd = moveTo(args[i + 1], gitCwd); i += 2; continue; }
      if (v === "-c") {
        const kv = args[i + 1]?.value || "";
        const eq = kv.indexOf("=");
        const key = eq < 0 ? kv : kv.slice(0, eq), val = eq < 0 ? "" : kv.slice(eq + 1);
        if (/^alias\./i.test(key)) aliases[key.slice(6).toLowerCase()] = val;
        else scanCode(val);
        i += 2;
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
    const opts = before(rest).filter((x) => isOpt(x.value)).map((x) => x.value);
    if (opts.includes("--help")) return;
    const plain = rest.filter((x) => !isOpt(x.value));
    const has = (re, ch) => opts.some((v) => re.test(v) || (ch && /^-[a-zA-Z]+$/.test(v) && v.includes(ch)));
    let what = "", targets = null;
    if (sub === "reset" && has(/^--ha(rd?)?$/)) { what = "git reset --hard"; targets = plain; }
    if (sub === "clean" && has(/^--f(o(r(ce?)?)?)?$/, "f") && !has(/^--d(r(y(-(r(un?)?)?)?)?)?$/, "n")) { what = "git clean -f"; targets = []; }
    if (sub === "push" && !has(/^--dry-run$/, "n")) {
      if (has(/^--f(o(r(ce?)?)?)?$|^--mi(r(r(or?)?)?)?$/, "f") || plain.some((x) => x.value.startsWith("+"))) { what = "force push"; targets = plain; }
      else if (has(/^--del(e(te?)?)?$/, "d") || plain.some((x) => /^:./.test(x.value))) { what = "delete remote branch"; targets = plain; }
    }
    if (sub === "branch" && (has(/^-[a-zA-Z]*D/) || (has(/^--del(e(te?)?)?$/, "d") && has(/^--f(o(r(ce?)?)?)?$/, "f")))) { what = "git branch -D"; targets = plain; }
    if (!what) return;
    if (o.xargs) hit("unknown", what);
    if (moved && (gitCwd === null || !inside(this.base, gitCwd))) hit("forbidden-delete", "", moved.value);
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
    if (v === "~" || v.startsWith("~/")) abs = path.join(home(), v.slice(1));
    else if (v.startsWith("~")) return v;
    else if (!(allowDot && (v === "." || v === "./")) && /^(\/|\*|\.\.?\/?\*?)$/.test(v)) return v;
    else if (path.isAbsolute(v)) abs = path.resolve(v);
    else if (env.cwd === null) return v;
    else abs = path.resolve(env.cwd, v);
    if (abs === home() || abs === "/" || !inside(this.base, abs) || encloses(abs, this.base) || encloses(abs, home())) return v;
    return "";
  }

  confirm(what, targets, o) {
    const marker = o.marker || "";
    if (!marker) hit("irreversible", what, targets.join(" "));
    if (!targets.length) { if (marker.length < 3) hit("irreversible", what, ""); return; }
    const marks = markerWords(marker);
    if (!targets.every((t) => marks.has(norm(t)))) hit("irreversible", what, targets.join(" "));
  }
}

/** The code an interpreter runs: -e/-c text, an awk program, or stdin when no script file is named. */
function codeOf(name, values, o) {
  if (/awk$/.test(name)) return values.join(" ");
  const flag = {
    node: /^(-e|--eval|-p|--print)$/, bun: /^(-e|--eval|-p|--print)$/, deno: /^(-e|--eval|eval)$/, python: /^-[a-zA-Z]*c$/, python2: /^-[a-zA-Z]*c$/, python3: /^-[a-zA-Z]*c$/,
    perl: /^-[a-zA-Z]*[eE]$/, ruby: /^-[a-zA-Z]*e$/, php: /^-r$/, osascript: /^-e$/, lua: /^-e$/, Rscript: /^-e$/, expect: /^-c$/,
  }[name];
  const code = [];
  for (let k = 0; k < values.length; k++) {
    if (flag && flag.test(values[k]) && k + 1 < values.length) code.push(values[++k]);
    else if (/^--(eval|print)=/.test(values[k])) code.push(values[k].replace(/^--(eval|print)=/, ""));
  }
  if (code.length) return code.join("\n");
  const script = values.find((v) => !isOpt(v) || v === "-");
  return !script || script === "-" ? o.stdin() : "";
}

const KNOWN = ["rm", "find", "git", "dd", "unlink", "rmdir", "xargs", "eval", "sh", "bash", "zsh", "dash", "ksh", "psql", "mysql", "sqlite3", "terraform", "kubectl"];
function globName(glob) {
  let re = "";
  for (let k = 0; k < glob.length; k++) {
    const ch = glob[k];
    if (ch === "*") re += ".*";
    else if (ch === "?") re += ".";
    else if (ch === "[") { const e = glob.indexOf("]", k + 1); if (e < 0) return null; re += "[" + glob.slice(k + 1, e).replace(/^!/, "^").replace(/\\/g, "\\\\") + "]"; k = e; }
    else re += ch.replace(/[.+^${}()|\\]/g, "\\$&");
  }
  try { const r = new RegExp("^" + re + "$"); return KNOWN.find((n) => r.test(n)) || null; } catch { return null; }
}

/** New detections. Returns null or { rule, what, target }; rule is killswitch, forbidden-delete, irreversible or unknown. */
export function detect(cmd, cwd, root) {
  const d = new Detector(cwd, root);
  try {
    d.walk(cmd, { cwd, nested: false });
    return null;
  } catch (e) {
    if (e instanceof Hit) return { rule: e.rule, what: e.what, target: e.target };
    throw e;
  }
}

/** Simple commands of a shell text (top level and substitutions), for heavy-job detection. */
export function commandWords(cmd) {
  const out = [];
  const visit = (text, depth) => {
    if (depth > 4) return;
    for (const c of lex(text, true).cmds) {
      if (c.words.length && !c.header) out.push(c.words);
      for (const w of c.words) for (const s of w.subs) visit(s, depth + 1);
    }
  };
  visit(cmd, 0);
  return out;
}
