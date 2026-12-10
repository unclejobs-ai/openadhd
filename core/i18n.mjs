// Zero-dependency locale helpers for open-adhd (en / ko).
// Resolution order: OPENADHD_LANG -> LC_ALL / LC_MESSAGES / LANG -> "en".

export function resolveLang(explicit) {
  const raw = String(explicit || process.env.OPENADHD_LANG || "").trim().toLowerCase();
  if (raw.startsWith("ko")) return "ko";
  if (raw.startsWith("en")) return "en";
  const envLang = String(process.env.LC_ALL || process.env.LC_MESSAGES || process.env.LANG || "").trim().toLowerCase();
  if (envLang.startsWith("ko")) return "ko";
  return "en";
}

export const STAGE_LABELS = {
  en: { frame: "frame", prove: "prove", ship: "ship", learn: "learn", grow: "grow", stopped: "stopped" },
  ko: { frame: "정하기", prove: "증명", ship: "출시", learn: "배우기", grow: "키우기", stopped: "멈춤" },
};

export const VERDICT_LABELS = {
  en: { now: "NOW (taking focus)", notnow: "NOT NOW (parked)", never: "NEVER (dropped)" },
  ko: { now: "NOW (지금 바꿔 들임)", notnow: "NOT NOW (미룸)", never: "NEVER (버림)" },
};

export function stageLabel(stage, lang = resolveLang()) {
  const l = resolveLang(lang);
  return (STAGE_LABELS[l] && STAGE_LABELS[l][stage]) || stage;
}

export function verdictLabel(v, lang = resolveLang()) {
  const l = resolveLang(lang);
  return (VERDICT_LABELS[l] && VERDICT_LABELS[l][v]) || "";
}

const STRINGS = {
  en: {
    none: "none",
    notSet: "not set yet",
    noNowHint: "none — set with `open-adhd now \"<one thing>\"`",
    dueOverdue: "{n}d overdue",
    dueLeft: "{n}d left",
    compassLine1: "open-adhd — {name}: stage {idx}{stage}. North star: {north}.",
    compassLine2: "Active bet: {bet}. Queued {queued} · NOT NOW {parked}.{nonGoals}",
    compassNonGoals: " Non-goals: {items}.",
    compassLine3: "NOW: {now}.",
    pullNote: "This prompt may be a new pull. NOW: {now}. If doing it would replace or delay NOW, say so in one line and offer to park it: open-adhd park \"<idea>\". If the user has already decided, or it is part of NOW, carry on.",
    betBudgetExceeded: "Scope budget exceeded: active {active}/{budget}, queued {queued}/{qmax}. Finish (`open-adhd bet done`), drop (`open-adhd bet drop`), or park (`open-adhd notnow`).",
    betNotFound: "Bet {id} not found.",
    verdictInvalid: "Verdict must be one of: continue | narrow | pivot | stop",
    verdictWhyRequired: "--why is required. What evidence drove this verdict?",
    lessonUsage: 'open-adhd lesson "<mistake>" --rule "<guard rule>"',
    lessonOlder: "{n} older in .openadhd/lessons.jsonl",
    nowMissing: 'No active NOW. Set one first: open-adhd now "<one thing>"',
    triageInvalid: "Verdict must be one of: now | notnow | never",
    triageUsage: 'open-adhd triage "<thing>" --verdict now|notnow|never --why "<reason>"',
    evidenceRequired: 'Evidence is required. Pass --evidence "<file, link, who, when>"',
    gateItemMissing: "No manual gate item '{id}' in stage '{stage}'.",
    stageStopped: "Currently in '{stage}' state. Run `open-adhd set stage frame` to restart.",
    stageLast: "Already at the final stage.",
    gateBlocked: "Gate not passed yet:\n{miss}\nUse --force --why \"<reason>\" to override (writes a decision receipt), or run `open-adhd verdict` to narrow/stop.",
    forceWhyRequired: "--force requires --why.",
    killSwitchBlock: "open-adhd (kill switch) — only a human may disable open-adhd directly in a terminal. Agents cannot turn it off.",
    forbiddenDeleteBlock: "open-adhd (forbidden target: {target}) — filesystem root, home, outside-project paths, or unexpanded variables cannot be confirmed away by an agent. Ask the user to run it directly.",
    irreversibleBlock: "open-adhd (irreversible command: {what}) — first show the exact target (ls, git status, git log, SELECT count). Then re-run ending with `# open-adhd:confirmed {target}`.",
    unknownTargetBlock: "open-adhd (irreversible command: {what}) — the target cannot be determined. Name the exact targets in the command before confirming.",
    heavyBlock: "open-adhd (one heavy job per machine) — already running: pid {pid} `{cmd}`. Wait for it or queue via `open-adhd heavy run -- <cmd>`.",
    heavyScanBlock: "open-adhd (one heavy job per machine) — the process list could not be read, so a running heavy job cannot be ruled out. Queue it via `open-adhd heavy run -- <cmd>`.",
    guardTimeoutBlock: "open-adhd — the guard did not finish checking this command in time, so it is blocked. Run it again, or split it into simpler commands.",
    heavyLockBlock: "open-adhd (one heavy job per machine) — {path} holds entries open-adhd did not write (or is a link), so it is left alone and no heavy job can start. Check it, then remove it yourself.",
    heavyWarn: "open-adhd: heavy command detected. Wrap future runs with `open-adhd heavy run -- <cmd>` so they queue cleanly.",
    installWarn: "open-adhd (triage) — installing a new tool while NOW is ({now}). Run the 5-step check and record `open-adhd triage \"<tool>\" --verdict now|notnow|never`.",
    shipFreezeBlock: "open-adhd (ship-stage feature freeze) — {rel} is a new file outside the active bet. Add it via `open-adhd bet add` if release-critical, or park it with `open-adhd notnow`.",
    noBetWarn: 'open-adhd: no active bet yet. Define scope with `open-adhd bet add "<title>" --paths "<glob>"` to guard against drift.',
    scopeWarn: 'open-adhd (scope) — {paths} is outside active bet ({bets}). If it is a detour, park with `open-adhd notnow "<idea>"` and return to NOW; otherwise make it the thread with /open-adhd:focus.',
    failureLoopWarn: "open-adhd (failure loop) — `{sig}` failed {count} times in a row. Stop retrying it unchanged: read the full error and the official docs for the version in use, or build a minimal repro of about ten lines.",
    noStateErr: "No open-adhd state found. Run `open-adhd init` at the repo root first.",
    heavyTimeout: "[open-adhd] timed out waiting for the other heavy job to finish.",
    heavyQueued: "[open-adhd] queued: waiting for {owner} to finish.",
    threadSet: 'open-adhd · thread for this session: {text} · refine: open-adhd now "<line>" · close: open-adhd done|not|drop',
    threadLastUser: "open-adhd · last thread here ({age}): {text}{more} · continue, done, or drop?",
    threadLastModel: "open-adhd · last thread here ({age}, not closed): {text}{more} · if the user closes it: open-adhd done|not|drop --thread {id}",
    threadMore: " · {n} open",
    threadDropped: "Dropped the thread: {text}",
    ageToday: "today",
    ageYesterday: "yesterday",
    ageDays: "{n}d ago",
    pullPark: 'open-adhd · thread: {thread} · park this instead? open-adhd park "<idea>"',
    parkUsage: 'open-adhd park "<idea>"',
    parkedSaved: "Parked: {text}{back}",
    parkedBack: " · back to: {thread}",
    parkedLine: "{id} · {age} · {text}",
    parkedNone: "Nothing parked here.",
    parkedHint: '{n} parked · resume: open-adhd now <id> · drop: open-adhd drop <id> --why "<reason>"',
    dropUsage: 'open-adhd drop "<idea>" --why "<reason>"',
    droppedSaved: "Dropped: {text} · open-adhd will say so if it comes up again",
    droppedRecallUser: "open-adhd · you dropped {name} here {age}: {why}",
    droppedRecallModel: "open-adhd · {name} was dropped in this repo {age} (why: {why}) · tell the user in one line before acting on it; if they still want it, go ahead",
    closeAskUser: 'open-adhd · close the thread "{text}"? reply: done <artifact> · not done · drop · keep for next time',
    closeAskModel: 'open-adhd · the user was just asked to close the thread "{text}" · if this prompt answers it, run one: open-adhd done "<artifact>" --thread {id} · open-adhd not --thread {id} · open-adhd drop --thread {id} · open-adhd keep --thread {id}',
    threadKept: 'Kept for next time: {text} · it is shown at the next session start',
    weekHeader: "open-adhd week · {repo} · {from} to {to}",
    weekThreads: "threads: {closed} closed ({how}) · {open} still open",
    weekParked: "parked: {added} added · {closed} · {open} still open ({old} older than {days}d)",
    weekDropped: "dropped ideas: {n}",
    weekNoNotes: "notes: none fired",
    weekNote: "{name}: fired {fired} → {outcomes}",
    weekMonday: "Monday line: shown {shown}× · {closed} parked ideas closed within 7 days after it",
    mondayLine: "open-adhd · last week here: {closed} threads closed · {added} parked · {dropped} dropped · {open} still open{old} · details: open-adhd week",
    mondayOld: " · {n} parked over {days}d (review: open-adhd parked)",
  },
  ko: {
    none: "없음",
    notSet: "아직 정하지 않음",
    noNowHint: "없음 — open-adhd now로 정하기",
    dueOverdue: "기한 {n}일 지남",
    dueLeft: "{n}일 남음",
    compassLine1: "open-adhd 상태 — {name}: {idx}{stage} 단계. 북극성: {north}.",
    compassLine2: "진행 중인 내기: {bet}. 대기 {queued} · NOT NOW {parked}.{nonGoals}",
    compassNonGoals: " 하지 않기로 한 것: {items}.",
    compassLine3: "NOW: {now}.",
    pullNote: "이 요청은 새 것에 끌린 것일 수 있다. NOW: {now}. NOW를 바꾸거나 늦추는 일이면 한 줄로 알리고 미뤄 두기를 권한다: open-adhd park \"<아이디어>\". 사용자가 이미 정했거나 NOW에 속한 일이면 그대로 진행한다.",
    betBudgetExceeded: "범위 예산 초과: 진행 {active}/{budget}, 대기 {queued}/{qmax}. 하나를 끝내거나(open-adhd bet done) 접거나(open-adhd bet drop) NOT NOW로 미루세요(open-adhd notnow).",
    betNotFound: "내기 {id}를 찾지 못했습니다.",
    verdictInvalid: "판정: continue(계속) | narrow(좁히기) | pivot(방향 바꾸기) | stop(멈추기)",
    verdictWhyRequired: "--why가 필요합니다. 무엇을 보고 그렇게 판단했나요?",
    lessonUsage: 'open-adhd lesson "<에이전트가 한 실수>" --rule "<다시 안 하게 하는 규칙>"',
    lessonOlder: "이전 {n}개는 .openadhd/lessons.jsonl",
    nowMissing: 'NOW가 없습니다. 먼저 open-adhd now "<지금 할 하나>"',
    triageInvalid: "판정은 하나: now | notnow | never",
    triageUsage: 'open-adhd triage "<끌린 것>" --verdict now|notnow|never --why "<5단계에서 정해진 이유>"',
    evidenceRequired: '근거 없이 체크할 수 없습니다. --evidence "파일·링크·누가·언제"',
    gateItemMissing: "{stage} 단계에 사람이 체크하는 항목 {id}가 없습니다.",
    stageStopped: "지금은 {stage} 상태입니다. 다시 시작하려면 open-adhd set stage frame.",
    stageLast: "이미 마지막 단계입니다.",
    gateBlocked: "관문을 아직 못 넘었습니다.\n{miss}\n억지로 넘기려면 --force --why \"이유\" (결정 영수증이 남습니다). 접거나 좁히려면 open-adhd verdict.",
    forceWhyRequired: "--force에는 --why가 필요합니다.",
    killSwitchBlock: "open-adhd(끄기 스위치) — openadhd를 끄는 일은 사람이 직접 터미널에서 합니다. 에이전트는 끌 수 없습니다. 필요하면 사용자에게 이유와 함께 요청하세요.",
    forbiddenDeleteBlock: "open-adhd(지울 수 없는 대상: {target}) — 파일 시스템 루트·홈 폴더·프로젝트 밖·알 수 없는 변수는 확인 표시로도 지울 수 없습니다. 꼭 필요하면 사용자가 직접 터미널에서 하게 하세요.",
    irreversibleBlock: "open-adhd(되돌릴 수 없는 명령: {what}) — 먼저 대상을 보여 주세요(ls, git log, git status, SELECT count 등). 그다음 같은 명령 끝에 `# open-adhd:confirmed {target}`처럼 지울 대상을 그대로 적어 다시 실행하세요. 확인 표시는 그 대상에만 적용됩니다.",
    unknownTargetBlock: "open-adhd(되돌릴 수 없는 명령: {what}) — 대상을 확인할 수 없습니다. 명령에 정확한 대상을 적은 뒤 확인하세요.",
    heavyBlock: "open-adhd(무거운 작업은 기기당 하나) — 이미 돌고 있습니다: pid {pid} `{cmd}`. 끝날 때까지 기다리거나(`open-adhd heavy run -- <명령>`은 줄 서서 기다립니다) 다른 기기에서 실행하세요.",
    heavyScanBlock: "open-adhd(무거운 작업은 기기당 하나) — 프로세스 목록을 읽지 못해 돌고 있는 무거운 작업이 없는지 알 수 없습니다. `open-adhd heavy run -- <명령>`으로 줄 서서 실행하세요.",
    guardTimeoutBlock: "open-adhd — 가드가 이 명령을 제때 다 확인하지 못해 막았습니다. 다시 실행하거나 더 단순한 명령으로 나눠 실행하세요.",
    heavyLockBlock: "open-adhd(무거운 작업은 기기당 하나) — {path} 에 open-adhd가 쓰지 않은 항목(또는 링크)이 있어 건드리지 않았고, 무거운 작업을 시작할 수 없습니다. 확인한 뒤 직접 지우세요.",
    heavyWarn: "open-adhd: 무거운 명령입니다. 다음부터는 `open-adhd heavy run -- <명령>`으로 감싸면 다른 무거운 일과 겹치지 않게 줄을 섭니다.",
    installWarn: 'open-adhd(triage) — 새 도구를 들이는 중입니다. NOW({now})과 관계있나요? 5단계(누가 원했나 · 있는 걸로 되나 · 가장 작은 판 · 오늘 끝나나 · 손으로 3번 했나)로 판정하고 `open-adhd triage "<도구>" --verdict now|notnow|never`로 남기세요.',
    shipFreezeBlock: "open-adhd(출시 단계 기능 동결) — {rel}은 진행 중인 내기 밖의 새 파일입니다. 출시에 꼭 필요하면 `open-adhd bet add`로 내기에 넣고, 아니면 `open-adhd notnow`로 미뤄 두세요.",
    noBetWarn: 'open-adhd: 진행 중인 내기가 없습니다. 지금 하는 일을 `open-adhd bet add "<제목>" --paths "<경로>"`로 적어 두면 범위를 지키기 쉽습니다.',
    scopeWarn: 'open-adhd(범위) — {paths}은 진행 중인 내기({bets}) 밖입니다. 딴길이면 `open-adhd notnow "<아이디어>"`에 적고 NOW로 돌아가고, 꼭 필요하면 /open-adhd:focus로 지금 하는 일을 바꾸세요.',
    failureLoopWarn: "open-adhd(반복 실패) — `{sig}`가 {count}번 연속 실패했습니다. 같은 명령을 그대로 다시 돌리지 말고, 전체 오류와 쓰고 있는 버전의 공식 문서를 읽거나 열 줄쯤의 최소 재현을 만드세요.",
    noStateErr: "open-adhd 상태가 없습니다. 저장소 맨 위에서 `open-adhd init`을 먼저 실행하세요.",
    heavyTimeout: "[open-adhd] 기다리다 시간 초과. 다른 무거운 작업이 아직 돌고 있습니다.",
    heavyQueued: "[open-adhd] 줄 서는 중: {owner} 이 끝나면 시작합니다.",
  },
};

export function t(key, vars = {}, lang = resolveLang()) {
  const l = resolveLang(lang);
  const tmpl = (STRINGS[l] && STRINGS[l][key]) || STRINGS.en[key] || key;
  return tmpl.replace(/\{(\w+)\}/g, (_, k) => (vars[k] !== undefined && vars[k] !== null ? String(vars[k]) : ""));
}
