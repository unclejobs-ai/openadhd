// open-adhd core · repo check. Split out of openadhd.mjs; the entry file re-exports everything here.
import fs from "node:fs";
import path from "node:path";
import { resolveLang, t } from "./i18n.mjs";
import { load, days, git, lines } from "./state.mjs";

// ---------- repo check ----------
const EXCLUDE = ["*/node_modules/*", "node_modules/*", "dist/*", "*/dist/*", "*.lock", "*package-lock.json", ".openadhd/*"].map((g) => ":(exclude)" + g);
const CODE_ONLY = [...EXCLUDE, ...["*.md", "*.txt", "*.css", "*.svg", "*.json", ".claude/*", ".codex/*", "docs/*", "design/*", "drivers/*", "*__tests__*", "test/*", "*/test/*", "tests/*", "*/tests/*", "Tests/*", "*/Tests/*", "e2e/*", "*/e2e/*", "*fixtures*", "*.test.*", "*.spec.*", "*_test.*", "*Tests.swift"].map((g) => ":(exclude)" + g)];
const SECRET_RE = "(AKIA[0-9A-Z]{16}|sk-ant-[A-Za-z0-9_-]{20,}|sk-(proj-)?[A-Za-z0-9]{32,}|ghp_[A-Za-z0-9]{36}|github_pat_[A-Za-z0-9_]{40,}|xox[baprs]-[A-Za-z0-9-]{10,}|AIza[0-9A-Za-z_-]{35}|-----BEGIN ([A-Z]+ )?PRIVATE KEY-----|polar_(oat|pat|at)_[A-Za-z0-9]{20,}|sk_live_[A-Za-z0-9]{20,})";
const isCode = (f) => /\.(ts|tsx|js|jsx|mjs|cjs|swift|rs|go|py|kt|java|rb|c|cc|cpp|vue|svelte)$/.test(f) && !/(^|\/)(node_modules|dist|build|vendor)\//.test(f);
const isTest = (f) => /(^|\/)(tests?|__tests__|spec|Tests|e2e)\/|[._-](test|spec)\.|Tests?\.swift$|_test\.(go|py|rs)$/.test(f);

export function check(root, { lang = resolveLang() } = {}) {
  const ko = resolveLang(lang) === "ko";
  const r = { root, items: [] };
  const add = (id, status, label, detail = "") => r.items.push({ id, status, label, detail });
  const isGit = git(root, ["rev-parse", "--is-inside-work-tree"]).trim() === "true";
  let s = null;
  try { s = load(root); } catch {}

  if (s) {
    add("northStar", s.northStar?.sentence ? "ok" : "fail", ko ? "북극성 한 문장" : "One-sentence north star", s.northStar?.sentence || (ko ? "/open-adhd:ship으로 정하세요" : "Set via /open-adhd:ship"));
    add("nonGoals", (s.nonGoals?.length || 0) >= 3 ? "ok" : "warn", ko ? "하지 않을 것 3개 이상" : "At least 3 non-goals", `${s.nonGoals?.length || 0}`);
    const active = s.bets.filter((b) => b.status === "active");
    add("budget", active.length <= s.budget ? "ok" : "fail", ko ? "진행 중인 내기" : "Active bet budget", `${active.length}/${s.budget}`);
    const overdue = active.filter((b) => b.due && new Date(b.due) < new Date());
    add("overdue", overdue.length ? "warn" : "ok", ko ? "기한 지난 내기" : "Overdue bets", overdue.length ? overdue.map((b) => `${b.id} ${b.title}`).join(", ") + (ko ? " → 끝내기·좁히기·접기 중 하나" : " -> finish, narrow, or drop") : t("none", {}, lang));
  } else {
    add("state", "warn", ko ? "open-adhd 상태 없음" : "No open-adhd state", "open-adhd init");
  }
  if (!isGit) { add("git", "warn", ko ? "git 저장소 아님" : "Not a git repository", ""); return finish(r); }

  const status = lines(git(root, ["status", "--porcelain"]));
  let oldest = 0;
  for (const l of status.slice(0, 400)) {
    const f = l.slice(3).split(" -> ").pop().replace(/^"|"$/g, "");
    try { const age = days(Date.now() - fs.statSync(path.join(root, f)).mtimeMs); if (age > oldest) oldest = age; } catch {}
  }
  const dirtyBad = status.length > 50 || (status.length > 0 && oldest > 7);
  add("dirty", dirtyBad ? (status.length > 50 ? "fail" : "warn") : "ok", ko ? "커밋 안 한 변경" : "Uncommitted changes", `${status.length}${status.length ? (ko ? `, 가장 오래된 것 ${Math.floor(oldest)}일` : `, oldest ${Math.floor(oldest)}d`) : ""}`);

  const br = lines(git(root, ["for-each-ref", "--format=%(committerdate:unix) %(refname:short)", "refs/heads"]));
  const fresh = br.filter((l) => days(Date.now() - Number(l.split(" ")[0]) * 1000) <= 14).length;
  add("branches", fresh <= 3 ? "ok" : "warn", ko ? "최근 2주 활동 브랜치 (권장 3개 이하)" : "Active branches in 14d (<=3 recommended)", `${fresh} / ${br.length}`);
  const behind = git(root, ["rev-list", "--count", "HEAD..@{u}"]).trim();
  if (behind) add("behind", Number(behind) === 0 ? "ok" : "warn", ko ? "원격보다 뒤처짐 (마지막 fetch 기준)" : "Commits behind upstream", `${behind}`);

  const files = lines(git(root, ["ls-files"]));
  const wf = files.filter((f) => /^\.github\/workflows\/.+\.ya?ml$/.test(f) || f === ".gitlab-ci.yml" || f.startsWith(".circleci/"));
  add("ci", wf.length ? "ok" : "fail", ko ? "자동 검사(CI) 설정" : "CI configuration", wf.length ? wf.slice(0, 3).join(", ") : t("none", {}, lang));

  const log = git(root, ["log", "-n", "20", "--name-only", "--format=@@%h"]).split("@@").slice(1);
  let codeOnly = 0, codeCommits = 0;
  for (const c of log) {
    const fs_ = lines(c).slice(1);
    const code = fs_.filter((f) => isCode(f) && !isTest(f)).length;
    if (!code) continue;
    codeCommits++;
    if (!fs_.some(isTest)) codeOnly++;
  }
  if (codeCommits) add("testsWithChanges", codeOnly / codeCommits <= 0.7 ? "ok" : "warn", ko ? "최근 코드 커밋 중 테스트 없이 바뀐 비율" : "Recent code commits without tests", `${codeOnly}/${codeCommits}`);

  const versions = collectVersions(root, files);
  const uniq = [...new Set(versions.map((v) => v.version))];
  if (versions.length) add("versions", uniq.length <= 1 ? "ok" : "warn", ko ? "앱 버전 표기 한 가지" : "Single consistent app version", versions.map((v) => `${v.file}=${v.version}`).slice(0, 6).join(", "));

  const personal = lines(git(root, ["grep", "-I", "-l", "-E", "(/Users/|/home/)[A-Za-z0-9._-]+/|[A-Za-z]:\\\\Users\\\\[A-Za-z0-9._-]+", "--", ".", ...CODE_ONLY]));
  add("personalPaths", personal.length ? "warn" : "ok", ko ? "출시 코드에 개인 경로" : "Personal paths in shipped code", personal.length ? `${personal.length}: ${personal.slice(0, 4).join(", ")}` : t("none", {}, lang));
  const ips = lines(git(root, ["grep", "-I", "-l", "-E", "(^|[^0-9.])(100\\.(6[4-9]|[7-9][0-9]|1[01][0-9]|12[0-7])|192\\.168|10\\.[0-9]{1,3}|172\\.(1[6-9]|2[0-9]|3[01]))\\.[0-9]{1,3}\\.[0-9]{1,3}([^0-9]|$)", "--", ".", ...CODE_ONLY]));
  add("privateIPs", ips.length ? "warn" : "ok", ko ? "출시 코드에 사설 IP" : "Private IPs in shipped code", ips.length ? `${ips.length}: ${ips.slice(0, 4).join(", ")}` : t("none", {}, lang));
  const empty = lines(git(root, ["grep", "-I", "-n", "-i", "-E", "(product_?id|organi[sz]ation_?id|org_?id|price_?id|checkout_?url|merchant_?id|store_?id)[\"']?[[:space:]]*[:=][[:space:]]*[\"'][\"']", "--", ".", ...CODE_ONLY]));
  add("emptyPayment", empty.length ? "fail" : "ok", ko ? "결제 설정 빈 값" : "Empty payment config values", empty.length ? empty.slice(0, 3).map((l) => l.split(":").slice(0, 2).join(":")).join(", ") : t("none", {}, lang));
  const secrets = lines(git(root, ["grep", "-I", "-l", "-E", SECRET_RE, "--", ".", ...EXCLUDE, ...["*gitleaks*", "*fixtures*", "*.snap", "*/testdata/*"].map((g) => ":(exclude)" + g)]));
  add("secrets", secrets.length ? "fail" : "ok", ko ? "저장소에 비밀 키 모양 문자열" : "Secret-like tokens in repository", secrets.length ? `${secrets.length}: ${secrets.slice(0, 4).join(", ")} (values redacted; re-check with gitleaks)` : t("none", {}, lang));
  return finish(r);
}
function finish(r) {
  const w = { ok: 1, warn: 0.5, fail: 0 };
  r.score = r.items.length ? Math.round((r.items.reduce((n, i) => n + w[i.status], 0) / r.items.length) * 100) : 0;
  return r;
}
function collectVersions(root, files) {
  const out = [];
  const read = (f) => { try { return fs.readFileSync(path.join(root, f), "utf8"); } catch { return ""; } };
  for (const f of files) {
    const base = path.basename(f);
    if (/(^|\/)(node_modules|vendor|examples?|fixtures?|tests?|services|packages|tools|scripts|site|promo[^/]*)\//.test(f)) continue;
    const depth = f.split("/").length;
    if (base === "package.json" && depth <= 2) { const m = read(f).match(/"version"\s*:\s*"([^"]+)"/); if (m && m[1] !== "0.0.0") out.push({ file: f, version: m[1] }); }
    else if (base === "Cargo.toml" && depth <= 3) { const m = read(f).match(/^\s*version\s*=\s*"([^"]+)"/m); if (m) out.push({ file: f, version: m[1] }); }
    else if (base === "Info.plist" && depth <= 4) { const m = read(f).match(/CFBundleShortVersionString<\/key>\s*<string>([^<$]+)<\/string>/); if (m) out.push({ file: f, version: m[1] }); }
    else if (base === "pyproject.toml" && depth <= 2) { const m = read(f).match(/^\s*version\s*=\s*"([^"]+)"/m); if (m) out.push({ file: f, version: m[1] }); }
  }
  return out.slice(0, 12);
}
