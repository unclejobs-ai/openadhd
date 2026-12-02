# openadhd 설계

## 한눈에

```mermaid
flowchart LR
  subgraph Agents[에이전트]
    CC[Claude Code<br/>plugin hooks]
    CX[Codex<br/>hooks.json]
    OC[OpenCode / Rune 엔진<br/>plugin]
    PI[Pi / omp<br/>extension]
  end
  CC -- "node openadhd.mjs hook <event>" --> CORE
  CX -- "node openadhd.mjs hook <event>" --> CORE
  OC -- import --> CORE
  PI -- import --> CORE
  CORE[core/openadhd.mjs<br/>의존성 0 · fail-open] --> STATE[(.openadhd/<br/>state.json · days · pulls · decisions · lessons · demos · parking · refs)]
  CORE --> LOCK[(~/.openadhd/heavy.lock.d)]
  CLI[openadhd CLI] --> CORE
  SK[skills/ 7개] -. 에이전트가 읽음 .-> Agents
```

- **코어 한 파일**(`core/openadhd.mjs`): CLI, 정책 판단(`evaluateToolCall`), 나침반(`compass`), 저장소 점검(`check`), 관문(`gate`), 훅 응답(`hookResponse`)이 모두 여기 있다. 법전 A12(같은 일은 한 벌)에 맞춰 어댑터는 얇게, 판단은 코어 한 곳에서만 한다.
- **상태는 저장소 안 한 곳**(`.openadhd/`): `state.json`(북극성 · 단계 · 경로 · 내기 · 관문), `decisions.jsonl`(결정 영수증 · 판정), `lessons.jsonl`(실수 → 규칙, AGENTS.md에 반영), `demos.jsonl`, `parking.md`, `refs.md`(레퍼런스 · 라이브러리). git에 함께 커밋해 세션이 끊겨도 남게 한다(법전 A8). `runtime/`과 `off`만 git에서 뺀다.
- **기기 잠금**: `~/.openadhd/heavy.lock.d` — `mkdir`로 원자적으로 잡고, 주인 pid와 시작 시각을 함께 적어 죽은 · 재사용된 pid를 가려낸다. 감싸지 않은 무거운 프로세스도 `ps`로 찾는다.

## 정책 — 무엇을 막고 무엇을 알리나

| 상황 | 동작 | 근거 |
|---|---|---|
| 되돌릴 수 없는 명령 (`rm -rf`, `find -delete`, `xargs rm`, 강제 push · `+ref` · `--mirror`, 원격 브랜치 삭제, `reset --hard`, `clean -f`, `branch -D`, DROP/TRUNCATE, `dd of=/dev`, `terraform destroy`) | **막음** → 대상을 보여 준 뒤 `# openadhd:confirmed <그 대상>`. 명령을 `; && \|\| \|`로 나눠 **조각마다** 확인하고, 표시는 적은 대상에만 적용 | 법전 A28, 리서치(표시 하나로 전체 통과하던 버그) |
| 루트 · 홈 · 프로젝트 밖 · 알 수 없는 변수 삭제 | **막음, 확인 불가** — 사람이 직접 | 리서치: 실제 사고는 프로젝트 밖 삭제 |
| `--force-with-lease` (+ `--force-if-includes`) | 통과 | 가장 안전한 강제 push |
| 에이전트가 `.openadhd/off` · `OPENADHD_OFF=1`을 만들려 함 | **막음** | 끄는 건 사람만 |
| 무거운 명령 중인데 또 무거운 명령 (감싼 것 · 안 감싼 것 모두) | **막음** | 기기당 1개 |
| 무거운 명령 (다른 것 없음) | 6시간에 한 번 알림: `openadhd heavy run --`으로 감싸라 (줄 서기) | 경고 피로 |
| 출시 단계 · 동결 · 내기 밖 **새 파일** (패치의 Add File 포함) | **막음** | 기능 동결 |
| 내기 밖 파일 수정 | **경로마다 6시간에 한 번** 알림 | 경고는 두 번째부터 효과가 떨어짐 |
| 패치 도구(`apply_patch` · `patch` · omp hashline edit) | 명령 검사 안 함, 패치 머리글에서 경로를 꺼내 범위 검사 | Codex · OpenCode V2 · omp 형식 |
| 문서 · `.openadhd/` · README · AGENTS.md · `.github/` | 항상 통과 | 기록은 막지 않는다 |
| openadhd 내부 오류 | 통과(fail-open) | 하네스가 일을 막으면 안 된다 |

막고 알린 기록은 `.openadhd/runtime/events.jsonl`에 남고 `openadhd stats`로 본다. 자주 무시되는 규칙은 고치거나 뺀다.

## 플랫폼별 연결 (v0.2, 공식 문서 대조)

| 플랫폼 | 나침반 | 막기 | 알림 | 마치기 알림 | 설치 |
|---|---|---|---|---|---|
| Claude Code | SessionStart(항상) · UserPromptSubmit(상태가 바뀌었을 때만) `additionalContext` | PreToolUse `deny` (matcher `Bash\|PowerShell\|Monitor\|Write\|Edit\|NotebookEdit`) | PostToolUse `additionalContext` | Stop `systemMessage` (사용자에게만 보임) | 플러그인 = 저장소 루트 |
| Codex | 같음 | PreToolUse `deny` (matcher `Bash\|apply_patch`) | PostToolUse | Stop | `~/.codex/hooks.json` 병합(백업) · 첫 실행 때 신뢰 승인 |
| OpenCode | V2 `ctx.session.hook("context")` / V1 `experimental.chat.system.transform` | V2 `ctx.tool.hook("execute.before")` throw / V1 `tool.execute.before` throw | V2 `execute.after` `e.result.output` / V1 `output.output` | — | `~/.config/opencode/plugins/openadhd.js` (default export `{id, setup, server}`) |
| Pi | `before_agent_start` → `systemPrompt` 문자열 | `tool_call` → `{block, reason}` | — | — | `~/.pi/agent/extensions/openadhd.ts` |
| omp | `before_agent_start` → `systemPrompt` **배열** | 같음 | — | — | `~/.omp/agent/extensions/openadhd.ts` |
| 스킬 (Codex · OpenCode · Pi · omp) | — | — | — | — | `~/.agents/skills/` 한 곳 |

### 확인한 것 (2026-12-03, 테스트 저장소에서 실제 실행)
| 에이전트 | 막기 | 나침반(NOW) | 비고 |
|---|---|---|---|
| Claude Code (`--plugin-dir`) | ✅ `rm -rf build` 차단 (PreToolUse deny) | ✅ SessionStart로 들어감 | |
| Codex | ✅ `apply_patch`의 Add File 경로를 읽어 출시 동결 차단 | ✅ | `rm`은 사용자 AGENTS.md 규칙이 먼저 막아 훅까지 안 감 |
| OpenCode 2.4.3 (V2 플러그인) | ✅ Code Mode 안의 write까지 차단 | ✅ `session.hook("context")` | 이 세션 자신도 `rm -rf "$T"`(알 수 없는 변수)를 막힘 |
| omp 19.2.1 | ✅ `tool_call` 차단 | ✅ systemPrompt 배열 | |
| Pi | ✅ | ✅ | jiti에서 심볼릭 링크 import 정상 |
| 스킬 | — | — | `~/.agents/skills` 한 곳 설치로 OpenCode 세션에 7개가 바로 나타남 |
- 코어 단위 테스트 16개.
- 남은 것: 대표님이 Claude Code에서 `/plugin marketplace add ~/project/openadhd` → `/plugin install openadhd@openadhd`. Codex는 첫 실행 때 훅 신뢰 승인.

## 왜 이렇게 정했나 (결정 영수증)
| 질문 | 고른 것 | 이유 | 되돌리기 |
|---|---|---|---|
| 이름 | openadhd (Aim · Decide · Hold · Deliver), 공개명 openadhd. 키워드 NOW / NOT NOW / NEVER | Keel은 지키는 쪽만 담고 멘토 · 관통을 못 담음, 동명 도구 다수. 대표님: ADHD · open이 들어간 이름 (12-03) | 이름만 바꾸면 됨 |
| 나침반 주입 | 스킬은 불릴 때 ``!`openadhd status` ``, 훅은 세션 시작 · 상태 변화 때만 | Claude Code 동적 컨텍스트 주입 | — |
| 형태 | 스킬팩 + 관문 훅 | 스킬만으로는 강제력이 없고, 별도 앱은 비쌈 (대표님 선택). Anthropic도 "예외 없는 규칙은 훅으로" | 훅만 끄면 스킬팩 |
| 역할 | 점검자 + 멘토 | 대표님: 문제 점검과 함께 길을 보여 줘야 한다 (12-03) | — |
| 스킬 구조 | 7개, 동사 하나씩, 트레이서 불릿 순서 (v0.4: aim · probe · stack · trace · deliver · triage · learn) — aiforui 워크플로 방식, 스킬 이름이 곧 명령어(Claude Code 문서) | 비슷한 설명이 많으면 스킬 선택이 무너짐(리서치). v0.2: pretotype · architect · rhythm. v0.3: scope → 길잡이에 합침, 격물 포크(/openadhd:triage · /openadhd:learn), 디자인 · 백엔드 · 인프라는 architect 참고 문서 | git 이력 |
| 격물 | 포크해서 넣되 대표님 격물 저장소가 있으면 그 파일을 씀 | "자꾸 뭔가를 더하지 않게" (대표님 12-03), 두 벌 금지(A12) | `OPENADHD_LEARN_HOME` |
| 끌림 감지 | 프롬프트 · 설치 명령에서 감지 → 판정 권유(막지 않음) | ADHD 끌림 끊기를 사람이 기억하지 않아도 되게 | `OPENADHD_OFF` |
| 내기 | 진행 1 · 대기 2 · 기한 2주 | DORA WIP, Shape Up appetite · circuit breaker | `openadhd set budget` |
| 나침반 | 사실 두 줄, 시작할 때와 바뀔 때만 | 매 턴 287바이트도 22턴에 4만 토큰(리서치), 명령조는 프롬프트 주입 방어에 걸림(공식 문서) | — |
| 확인 표시 | 조각별 · 대상 이름 필수 · 루트/홈/밖은 불가 | 리서치가 찾은 우회 버그 | — |
| 끄기 | 사람만 | 에이전트가 스스로 끄는 구멍 | — |
| 관문 숫자 | 숫자보다 질(헌신 신호) | 숫자에 출처 없음(리서치) | — |
| 출시 관문 | 짧게, 바깥 대기 일은 증명 단계로 | 가치 증명 전 과한 준비, 남의 대기열 | — |
| 설치 | 기본 미리보기, `--apply` · 백업 | REA setup 방식 | `--uninstall` |

## 다음 (v0.3 후보)
- 네 에이전트 실제 왕복 후 ⬜ 해소
- 위험 명령 전 자동 스냅샷(`git stash` 또는 브랜치), Claude Code `ask`로 사람이 직접 승인하는 모드
- 대표님 법전(ss-canon) 연결
- 공개용 영어 문서 · 예제 저장소 · `npx openadhd`
