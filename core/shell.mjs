// open-adhd core · shell reader for the command guard. It follows bash quoting, comments, substitutions and
// heredocs closely enough to find every command a line may run, and it flags anything outside a plain subset
// (`unknown`) so that only plainly understood commands can ever be allowlisted.

// Control characters other than tab and newline, and every non-ASCII space or format character.
const ODD = /[\0-\x08\x0b-\x1f\x7f\u0085\u00a0\u1680\u180e\u2000-\u200f\u2028-\u202f\u205f-\u2064\u3000\ufeff]/;
const BREAK = " \t\n;&|()<>";
const REDIRECT = /^(\d*)(<<<|<<-|<<|<&|<>|<|>>|>&|>\||>)|^(&>>|&>)/;
const KEYWORDS = new Set(["if", "then", "else", "elif", "fi", "do", "done", "while", "until", "{", "}", "!", "[[", "]]", "esac"]);
// Reserved words that run the command after them: kept as words so the guard follows them, never allowlisted.
const LEADERS = new Set(["time", "coproc"]);
const HEADERS = new Set(["for", "select", "case", "function"]);
const MARKER = /^#\s*open-adhd:confirmed\s+(.+)$/;

const ESC = { a: "\x07", b: "\b", e: "\x1b", E: "\x1b", f: "\f", n: "\n", r: "\r", t: "\t", v: "\v", "\\": "\\", "'": "'", '"': '"', "?": "?" };
/** Decode the escapes of a `$'..'` body or of printf/echo -e text. */
export function decodeEscapes(text) {
  return String(text).replace(/\\(x[0-9a-fA-F]{1,2}|u[0-9a-fA-F]{1,4}|U[0-9a-fA-F]{1,8}|0?[0-7]{1,3}|c.|[\s\S])/g, (m, e) => {
    if (/^x/.test(e)) return String.fromCharCode(parseInt(e.slice(1), 16));
    if (/^[uU]/.test(e)) return String.fromCodePoint(Math.min(parseInt(e.slice(1), 16), 0x10ffff));
    if (/^[0-7]/.test(e)) return String.fromCharCode(parseInt(e, 8) & 255);
    if (/^c/.test(e)) return String.fromCharCode(e.charCodeAt(1) & 31);
    return e in ESC ? ESC[e] : m;
  });
}
/** A `$'..'` body as bash reads it: escapes decoded, and the string ends at the first NUL. */
export function ansiC(text) {
  const d = decodeEscapes(text);
  const z = d.indexOf("\0");
  return z < 0 ? d : d.slice(0, z);
}

function word() {
  return { raw: "", value: "", bare: "", quoted: false, dyn: false, glob: false, brace: false, ansi: false, subs: [], doc: null };
}
function command() {
  return { words: [], assigns: [], redirs: [], docs: [], strings: [], subs: [], header: "", marker: "", sep: "", pipeIn: null, late: false, shift: false };
}

const MAX_DEPTH = 16; // deeper substitutions are kept as raw text (and are never allowlisted)

class Reader {
  // `incomplete`: a quote, backtick or substitution that never closes; the shell would reject the text.
  constructor(s, nested, depth = 0) { this.s = s; this.n = s.length; this.nested = nested; this.depth = depth; this.unknown = ODD.test(s); this.incomplete = false; }
  open() { this.unknown = true; this.incomplete = true; }

  /** Read commands from i. With `stop`, end at an unmatched ")" and return its index (-1 when none closes). */
  list(i, stop = false) {
    const { s, n } = this;
    const cmds = [];
    // Inside `case … in`, patterns are read up to their ")" (never the end of a substitution) and `esac` closes the case.
    let depth = 0, pending = [], cur = command(), cases = 0, pattern = false;
    const patterns = () => { pattern = true; cur.header = "case"; };
    const end = (sep) => {
      const prev = cur;
      const pushed = !!(prev.words.length || prev.assigns.length || prev.redirs.length || prev.header);
      if (pushed) { prev.sep = sep; cmds.push(prev); }
      cur = command();
      if ((sep === "|" || sep === "|&") && pushed) cur.pipeIn = prev;
      else if (!pushed && sep === "\n" && prev.pipeIn) cur.pipeIn = prev.pipeIn; // `a |` newline `b`
    };
    while (i < n) {
      const c = s[i];
      if (c === " " || c === "\t") { i++; continue; }
      if (c === "\\" && s[i + 1] === "\n") { this.unknown = true; i += 2; continue; }
      if (c === "\n") {
        end("\n");
        if (pattern) cur.header = "case";
        i = this.bodies(pending, i + 1);
        pending = [];
        continue;
      }
      if (c === "#") {
        const j = s.indexOf("\n", i);
        const text = s.slice(i, j < 0 ? n : j);
        const m = MARKER.exec(text);
        if (m && !this.nested && !stop && cur.words.length) cur.marker = m[1].trim();
        i = j < 0 ? n : j;
        continue;
      }
      if ((c === "<" || c === ">") && s[i + 1] === "(") {
        const w = word();
        const at = i;
        i = this.substitution(i + 1, w);
        w.raw = w.value = s.slice(at, i);
        cur.words.push(w);
        continue;
      }
      if (c === "(" && s[i + 1] === "(" && !cur.header && leaderOnly(cur.words)) {
        // `(( expr ))` is arithmetic in bash and zsh: `<<` in it is a shift, never a heredoc (sh reads one: `shift`).
        const e = arithmeticEnd(s, i + 2);
        if (e > 0) {
          this.unknown = true;
          cur.header = "((";
          cur.shift = /<</.test(s.slice(i + 2, e - 2));
          // Also read the text as commands, for shells that would run it as nested subshells.
          cur.subs.push(s.slice(i + 2, e - 2), ...substitutionsIn(s.slice(i + 2, e - 2), this.depth + 1));
          i = e;
          continue;
        }
      }
      const r = REDIRECT.exec(s.slice(i, i + 8));
      if (r) { i = this.redirect(i, r, cur, pending); continue; }
      const op = /^(;;&|;;|;&|&&|\|\||\|&|[;&|()])/.exec(s.slice(i, i + 3));
      if (op) {
        const o = op[1];
        if (pattern && (o === "(" || o === "|")) { i++; continue; }
        if (pattern && o === ")") { end(""); pattern = false; i++; continue; }
        if (cases && /^(;;&?|;&)$/.test(o)) { end(o); patterns(); i += o.length; continue; }
        if (o === "(") { depth++; this.unknown = true; end("("); i++; continue; }
        if (o === ")") {
          if (stop && depth === 0) { end(")"); return { cmds, end: i, unknown: this.unknown, incomplete: this.incomplete }; }
          depth = Math.max(0, depth - 1);
          this.unknown = true; end(")"); i++; continue;
        }
        if (!/^(;|&&|\|\||\|)$/.test(o)) this.unknown = true;
        end(o);
        i += o.length;
        continue;
      }
      const at = i;
      const w = word();
      i = this.word(i, w);
      if (i === at) { i++; continue; }
      if (cases && w.raw === "esac" && !cur.words.length && (pattern || !cur.header)) { cases--; pattern = false; cur.header = ""; continue; }
      // `function name` is followed by its body: a new command (`{`, `while …`, `if …`).
      if (cur.header === "function" && cur.words.length) end("");
      this.place(w, cur);
      if (cur.header === "case" && !pattern && cur.words.length === 2 && w.raw === "in") { end(""); cases++; patterns(); }
    }
    end("");
    if (pending.length) this.bodies(pending, n);
    if (stop) this.incomplete = true; // no ")" closes the substitution
    return { cmds, end: stop ? -1 : n, unknown: this.unknown, incomplete: this.incomplete };
  }

  place(w, cur) {
    if (cur.redirs.length) cur.late = true;
    const plain = !w.quoted && !w.dyn && w.value === w.raw;
    if (!cur.words.length && !cur.header && plain && KEYWORDS.has(w.value)) { this.unknown = true; return; }
    if (!cur.words.length && !cur.header && plain && LEADERS.has(w.value)) { this.unknown = true; cur.words.push(w); return; }
    if (!cur.words.length && !cur.header && plain && HEADERS.has(w.value)) { this.unknown = true; cur.header = w.value; return; }
    if (cur.header) { cur.words.push(w); return; }
    if (!cur.words.length && /^[A-Za-z_][A-Za-z0-9_]*(\[[^\]]*\])?\+?=/.test(w.raw)) { this.unknown = true; cur.assigns.push(w); return; }
    cur.words.push(w);
  }

  redirect(i, r, cur, pending) {
    const { s } = this;
    const fd = r[1] || "", op = r[2] || r[3];
    const from = i;
    i += r[0].length;
    while (s[i] === " " || s[i] === "\t") i++;
    if (op === ">&" || op === "<&") {
      const d = /^(\d+|-)(?=[\s;&|()<>]|$)/.exec(s.slice(i));
      if (d) {
        if (op === "<&" || d[1] === "-") this.unknown = true;
        cur.redirs.push({ fd, op, dup: d[1], target: null, raw: s.slice(from, i + d[1].length) });
        return i + d[1].length;
      }
    }
    const w = word();
    const at = i;
    if ((s[i] === "<" || s[i] === ">") && s[i + 1] === "(") {
      i = this.substitution(i + 1, w);
      w.raw = w.value = s.slice(at, i);
      cur.redirs.push({ fd, op, dup: "", target: w, raw: s.slice(from, i) });
      return i;
    }
    i = this.word(i, w);
    if (i === at) this.unknown = true;
    if (op === "<<" || op === "<<-") {
      this.unknown = true;
      const doc = { delim: w.value, quoted: w.quoted || /\\/.test(w.raw), strip: op === "<<-", body: "", cmd: cur };
      cur.docs.push(doc);
      pending.push(doc);
      return i;
    }
    if (op === "<<<") { this.unknown = true; cur.strings.push(w); return i; }
    if (!/^(>|>>|<|&>|&>>|>&)$/.test(op) || (fd && !/^[012]$/.test(fd)) || w.dyn || w.glob || w.brace || w.ansi) this.unknown = true;
    cur.redirs.push({ fd, op, dup: "", target: w, raw: s.slice(from, i) });
    return i;
  }

  /** Heredoc bodies start after the newline that ends their command line. */
  bodies(pending, i) {
    const { s, n } = this;
    for (const doc of pending) {
      const start = i;
      for (;;) {
        if (i >= n) { doc.body = s.slice(start); i = n; break; }
        const e = s.indexOf("\n", i);
        const stopAt = e < 0 ? n : e;
        const ln = doc.strip ? s.slice(i, stopAt).replace(/^\t+/, "") : s.slice(i, stopAt);
        if (ln === doc.delim) { doc.body = s.slice(start, i); i = e < 0 ? n : e + 1; break; }
        i = stopAt + 1;
      }
      if (!doc.quoted) doc.cmd.subs.push(...substitutionsIn(doc.body, this.depth + 1));
    }
    return i;
  }

  /** Read one word starting at i into w; returns the index after it. */
  word(i, w) {
    const { s, n } = this;
    const start = i;
    const doc = /^"\$\(cat <<(['"])([A-Za-z_][A-Za-z0-9_]*)\1\n/.exec(s.slice(i, i + 80));
    if (doc) {
      const known = this.catDoc(i, doc, w);
      if (known > 0) return known;
    }
    while (i < n) {
      const c = s[i];
      if (BREAK.includes(c)) break;
      if (c === "'") {
        const j = s.indexOf("'", i + 1);
        w.quoted = true;
        if (j < 0) { this.open(); w.value += s.slice(i + 1); i = n; break; }
        w.value += s.slice(i + 1, j);
        i = j + 1;
        continue;
      }
      if (c === '"') { i = this.dquote(i + 1, w); continue; }
      if (c === "\\") {
        this.unknown = true;
        if (s[i + 1] === "\n") { i += 2; continue; }
        if (i + 1 < n) { w.value += s[i + 1]; w.quoted = true; }
        i += 2;
        continue;
      }
      if (c === "$") { i = this.dollar(i, w, false); continue; }
      if (c === "`") { i = this.backtick(i, w); continue; }
      if (c === "#" && i > start) this.unknown = true;
      if (c === "*" || c === "?" || c === "[") w.glob = true;
      w.bare += c;
      w.value += c;
      i++;
    }
    w.raw = s.slice(start, i);
    if (w.raw === "[") w.glob = false; // the test builtin, not a pattern
    if (/\{[^{}]*(,|\.\.)[^{}]*\}/.test(w.bare)) w.brace = true;
    return i;
  }

  /**
   * The commit/PR body form "$(cat <<'EOF' … EOF\n)": a literal body, no expansion. Returns 0 when it does not fit.
   * Old shells find the end of $( ) by counting quotes and parentheses, so the body must keep them balanced and
   * must not contain a quote, backtick, $ or backslash that could end the outer string early (bash 3.2 rejects a
   * lone apostrophe there).
   */
  catDoc(i, m, w) {
    const { s } = this;
    const delim = m[2];
    let j = i + m[0].length;
    const bodyStart = j;
    for (;;) {
      const e = s.indexOf("\n", j);
      if (e < 0) return 0;
      if (s.slice(j, e) === delim) break;
      j = e + 1;
    }
    const body = s.slice(bodyStart, j);
    if (/["'`$\\]/.test(body)) return 0;
    const after = j + delim.length + 1;
    if (s.slice(after, after + 2) !== ')"' || (after + 2 < s.length && !BREAK.includes(s[after + 2]))) return 0;
    let depth = 0;
    for (const ch of body) { if (ch === "(") depth++; if (ch === ")" && --depth < 0) return 0; }
    if (depth !== 0) return 0;
    w.quoted = true;
    w.doc = body;
    w.value = body.replace(/\n$/, "");
    w.raw = s.slice(i, after + 2);
    return after + 2;
  }

  dquote(i, w) {
    const { s, n } = this;
    w.quoted = true;
    while (i < n && s[i] !== '"') {
      const c = s[i];
      if (c === "\\") {
        this.unknown = true;
        const d = s[i + 1];
        if (d !== undefined && "$`\"\\\n".includes(d)) { if (d !== "\n") w.value += d; i += 2; } else { w.value += c; i++; }
        continue;
      }
      if (c === "$") { i = this.dollar(i, w, true); continue; }
      if (c === "`") { i = this.backtick(i, w); continue; }
      w.value += c;
      i++;
    }
    if (i >= n) this.open();
    return i + 1;
  }

  dollar(i, w, inQuotes) {
    const { s, n } = this;
    const d = s[i + 1];
    if (!inQuotes && d === "'") {
      this.unknown = true;
      w.ansi = true;
      w.quoted = true;
      let j = i + 2;
      while (j < n && s[j] !== "'") j += s[j] === "\\" ? 2 : 1;
      if (j >= n) this.open();
      w.value += ansiC(s.slice(i + 2, Math.min(j, n)));
      return j + 1;
    }
    if (!inQuotes && d === '"') { this.unknown = true; w.ansi = true; return this.dquote(i + 2, w); }
    if (d === "(" && s[i + 2] === "(") {
      const e = arithmeticEnd(s, i + 3);
      if (e > 0) {
        this.unknown = true;
        w.dyn = true;
        w.subs.push(...substitutionsIn(s.slice(i + 3, e - 2), this.depth + 1));
        w.value += s.slice(i, e);
        return e;
      }
    }
    if (d === "(") return this.substitution(i + 1, w, true);
    if (d === "{" || d === "[") {
      this.unknown = true;
      w.dyn = true;
      const e = d === "{" ? braceEnd(s, i + 2, this.depth, inQuotes) : s.indexOf("]", i + 2);
      if (e < 0) { this.open(); w.subs.push(s.slice(i + 2)); w.value += s.slice(i); return n; }
      w.subs.push(...substitutionsIn(s.slice(i + 2, e), this.depth + 1));
      w.value += s.slice(i, e + 1);
      return e + 1;
    }
    const v = /^\$([A-Za-z_][A-Za-z0-9_]*|[0-9@*#?$!-])/.exec(s.slice(i, i + 256));
    if (v) { this.unknown = true; w.dyn = true; w.value += v[0]; return i + v[0].length; }
    w.value += "$";
    return i + 1;
  }

  /** `$(` or `<(` / `>(`: i points at "(". */
  substitution(i, w, dollar = false) {
    const { s, n } = this;
    this.unknown = true;
    w.dyn = true;
    const inner = this.depth < MAX_DEPTH ? new Reader(s.slice(i + 1), true, this.depth + 1).list(0, true) : { end: -1 };
    if (inner.incomplete) this.open();
    if (inner.end < 0) { w.subs.push(s.slice(i + 1)); w.value += s.slice(dollar ? i - 1 : i); return n; }
    const e = i + 1 + inner.end;
    w.subs.push(s.slice(i + 1, e));
    w.value += s.slice(dollar ? i - 1 : i, e + 1);
    return e + 1;
  }

  backtick(i, w) {
    const { s, n } = this;
    this.unknown = true;
    w.dyn = true;
    let j = i + 1;
    while (j < n && s[j] !== "`") j += s[j] === "\\" ? 2 : 1;
    if (j >= n) this.open();
    w.subs.push(s.slice(i + 1, Math.min(j, n)).replace(/\\([\\`$])/g, "$1"));
    w.value += s.slice(i, j + 1);
    return Math.min(j + 1, n);
  }
}

/** Index of the first word after leading `time [-p] [--]`, `!`, `command`, `builtin` and `nohup` (one definition for the lexer and the guard). */
export function afterLeaders(v) {
  let k = 0;
  for (;;) {
    if (v[k] === "time") { k++; while (v[k] === "-p" || v[k] === "--") k++; continue; }
    if (/^(!|command|builtin|nohup)$/.test(v[k] || "")) { k++; continue; }
    return k;
  }
}

/** True when the words so far are only leaders (see afterLeaders) or `coproc [NAME]`, so a compound command may follow. */
function leaderOnly(words) {
  const v = words.map((w) => w.raw);
  if (v[0] === "coproc") return v.length === 1 || (v.length === 2 && /^[A-Za-z_][A-Za-z0-9_]*$/.test(v[1]));
  return afterLeaders(v) === v.length;
}

/**
 * `$((` or `((`: index after the closing "))", or -1 when the parentheses say it is a command substitution or a
 * subshell instead. Like bash, it spans lines and skips quoted text.
 */
function arithmeticEnd(s, i) {
  let depth = 0;
  for (; i < s.length; i++) {
    const c = s[i];
    if (c === "\\") { i++; continue; }
    if (c === "'" || c === "`") { const j = s.indexOf(c, i + 1); if (j < 0) return -1; i = j; continue; }
    if (c === '"') { let j = i + 1; while (j < s.length && s[j] !== '"') j += s[j] === "\\" ? 2 : 1; if (j >= s.length) return -1; i = j; continue; }
    if (c === "(") depth++;
    else if (c === ")") {
      if (depth === 0) return s[i + 1] === ")" ? i + 2 : -1;
      depth--;
    }
  }
  return -1;
}

/** End of `${…}`. Inside double quotes a single quote is literal there. */
function braceEnd(s, i, depth0, inQuotes = false) {
  let depth = 1;
  for (; i < s.length; i++) {
    const c = s[i];
    if (c === "\\") { i++; continue; }
    if (c === "'" && !inQuotes) { const j = s.indexOf("'", i + 1); if (j < 0) return -1; i = j; continue; }
    if (c === '"') { let j = i + 1; while (j < s.length && s[j] !== '"') j += s[j] === "\\" ? 2 : 1; if (j >= s.length) return -1; i = j; continue; }
    if (c === "$" && s[i + 1] === "{") { depth++; i++; continue; }
    if (c === "$" && s[i + 1] === "(") {
      if (depth0 >= MAX_DEPTH) return -1;
      const inner = new Reader(s.slice(i + 2), true, depth0 + 1).list(0, true);
      if (inner.end < 0) return -1;
      i = i + 2 + inner.end;
      continue;
    }
    if (c === "}" && --depth === 0) return i;
  }
  return -1;
}

/** Command substitutions inside text that is expanded but not split into commands (heredoc bodies, ${…}, $((…))). */
function substitutionsIn(text, depth) {
  if (depth > MAX_DEPTH) return [String(text)];
  const r = new Reader(String(text), true, depth);
  const w = word();
  for (let i = 0; i < r.n;) {
    const c = r.s[i];
    if (c === "\\") { i += 2; continue; }
    if (c === "$") { i = r.dollar(i, w, true); continue; }
    if (c === "`") { i = r.backtick(i, w); continue; }
    i++;
  }
  return w.subs;
}

/**
 * Split shell text into commands. Each command has words (raw text and value after quote removal), assignments,
 * redirections, heredocs (`docs`), here-strings (`strings`), command substitutions (`subs`), the confirmation
 * marker on its own line (`marker`), and the command feeding it through a pipe (`pipeIn`).
 * `unknown` is true when anything outside the plain subset appears, and `incomplete` when a quote, backtick or
 * substitution never closes (the shell cannot read the text). `nested` text never carries a marker.
 */
export function lex(text, nested = false) {
  const r = new Reader(String(text), nested);
  const out = r.list(0, false);
  return { cmds: out.cmds, unknown: r.unknown, incomplete: r.incomplete };
}
