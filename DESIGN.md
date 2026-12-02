# Keel 설계

## 한눈에

```mermaid
flowchart LR
  subgraph Agents[에이전트]
    CC[Claude Code<br/>plugin hooks]
    CX[Codex<br/>hooks.json]
    OC[OpenCode / Rune 엔진<br/>plugin]
    PI[Pi / omp<br/>extension]
  end
  CC -- "node keel.mjs hook <event>" --> CORE
  CX -- "node keel.mjs hook <event>" --> CORE
  OC -- import --> CORE
  PI -- import --> CORE
  CORE[core/keel.mjs<br/>의존성 0 · fail-open] --> STATE[(.keel/<br/>keel.json · decisions.jsonl · parking.md)]
  CORE --> LOCK[(~/.keel/heavy.lock)]
  CLI[keel CLI] --> CORE
  SK[skills/ 7개] -. 에이전트가 읽음 .-> Agents
```

- **코어 한 파일**(`core/keel.mjs`): CLI, 정책 판단(`evaluateToolCall`), 나침반(`compass`), 저장소 점검(`check`), 관문(`gate`), 훅 응답(`hookResponse`)이 모두 여기 있다. 법전 A12(같은 일은 한 벌)에 맞춰 어댑터는 얇게, 판단은 코어 한 곳에서만 한다.
- **상태는 저장소 안 한 곳**(`.keel/`): `keel.json`(북극성 · 단계 · 내기 · 관문 체크), `decisions.jsonl`(결정 영수증), `parking.md`(주차장). git에 함께 커밋해 세션이 끊겨도 남게 한다(법전 A8). `runtime/`과 `off`만 git에서 뺀다.
- **기기 잠금**: `~/.keel/heavy.lock`(pid가 살아 있을 때만 유효).

## 정책 — 무엇을 막고 무엇을 알리나

| 상황 | 동작 | 근거 |
|---|---|---|
| 되돌릴 수 없는 명령 (`rm -rf`, 강제 push, `reset --hard`, `clean -f`, `branch -D`, DROP/TRUNCATE, `dd of=/dev/`) | **막음** → 대상을 보여 준 뒤 `# keel:confirmed <대상>`을 붙여 다시 | 법전 A28 |
| 무거운 명령 중인데 또 무거운 명령 | **막음** | 기기당 1개 규칙, 12-03 부하 300 |
| 무거운 명령 (잠금 없음) | 알림: `keel heavy run --`으로 감싸라 | 같음 |
| 출시 단계 · 동결 켜짐 · 내기 밖 **새 파일** | **막음** | 출시 단계 기능 동결 |
| 내기 밖 파일 수정 | 알림 + 딴길 프로토콜 안내 | 범위 예산 |
| 0~1단계인데 내기가 없음 | 알림: 먼저 내기를 적어라 | 단계 사다리 |
| 문서 · `.keel/` · README · AGENTS.md · `.github/` | 항상 통과 | 기록은 막지 않는다 |
| Keel 내부 오류 | 통과(fail-open) | 하네스가 일을 막으면 안 된다 |

## 플랫폼별 연결

| 플랫폼 | 나침반 주입 | 막기 | 알림 | 마치기 알림 | 설치 위치 |
|---|---|---|---|---|---|
| Claude Code | SessionStart · UserPromptSubmit `additionalContext` | PreToolUse `permissionDecision: deny` | PostToolUse `additionalContext` | Stop `systemMessage` | 플러그인(저장소 루트가 곧 플러그인) |
| Codex | 같은 JSON (Claude 호환 hooks.json) | 같음 | 같음 | 같음 | `~/.codex/hooks.json`에 병합(백업) + `~/.codex/skills/` |
| OpenCode | `experimental.chat.system.transform` | `tool.execute.before`에서 throw | `tool.execute.after`에서 출력 뒤에 덧붙임 | — | `~/.config/opencode/plugins/keel.js` + `skills/` |
| Pi / omp | `before_agent_start` (호스트가 systemPrompt를 줄 때만) | `tool_call` → `{block, reason}` | — | — | `~/.omp/agent/extensions/keel.ts`, `~/.pi/agent/…` + `skills/` |

### 확인한 것 / 아직 확인 못 한 것 (v0.1.0)
- ✅ 코어 단위 테스트 9개 통과 (`node --test core/keel.test.mjs`).
- ✅ `keel check`를 우리 제품 5개 저장소에 읽기 전용으로 돌려, 사람 평가와 같은 문제를 찾음: 투두(커밋 안 한 변경 130 · CI 없음 · 결제 빈 값 `PolarConfig.swift`), 크루보드(CI 없음 · 테스트 2% · 출시 코드에 Tailscale IP), 상세(로컬 브랜치 1,501개).
- ✅ Claude Code 훅 JSON 모양은 설치된 공식 플러그인의 hooks.json과 같은 형식.
- ✅ Codex는 `~/.codex/hooks.json`에 Claude와 같은 이벤트 이름 · 형식을 쓰는 것을 로컬에서 확인. 단 **응답 JSON의 의미(deny · additionalContext)가 Claude와 같은지는 실제 실행으로 아직 확인 안 함.**
- ✅ OpenCode 훅 이름 · 인자는 설치된 `@opencode-ai/plugin` 타입 정의에서 확인. **throw로 도구를 막는 동작은 실제 실행으로 아직 확인 안 함.**
- ✅ Pi/omp `tool_call → {block, reason}`은 대표님 확장(`ss-no-tmp.ts`)과 같은 꼴. **`before_agent_start`가 systemPrompt를 돌려받는지는 추정.**
- ⬜ 심볼릭 링크된 어댑터가 `../../core/keel.mjs`를 실제 경로 기준으로 푸는지(Bun 런타임) — 설치 후 확인 필요.

## 왜 이렇게 정했나 (결정 영수증)
| 질문 | 고른 것 | 이유 | 되돌리기 |
|---|---|---|---|
| 형태 | 스킬팩 + 관문 훅 | 스킬만으로는 강제력이 없고, 별도 앱은 만들고 지키는 비용이 큼 (대표님 선택) | 훅만 끄면 스킬팩 |
| 언어 | Node 단일 파일, 의존성 0 | 4개 에이전트 모두 Node/Bun이 있음. 설치 · 공급망 위험 0 | — |
| 기본 동작 | 대부분 알림, 막는 건 3가지 | 사람의 결정을 대신하지 않는다. 막는 건 되돌릴 수 없거나 기기를 망가뜨리거나 출시를 망치는 것만 | `KEEL_OFF=1` |
| 스킬 수 | 7개 상한 | 3,222개 카탈로그의 반대. 고르는 일을 사용자에게 넘기지 않는다 | — |
| 설치 | 기본 미리보기, `--apply`에만 적용 · 백업 | REA setup의 dry-run → 승인 → 적용 | `--uninstall` |
| 이름 | Keel | 속도가 아니라 방향을 지키는 부품 | 이름만 바꾸면 됨 |

## 다음 (v0.2 후보)
- 실제 4개 에이전트에서 왕복 확인 후 위 ⬜ 해소
- 대표님 법전(ss-canon)과 연결: `keel` 나침반에 저장소별 법전 줄 붙이기
- `keel review`가 지난주 git log · 결정 · 주차장을 모아 초안 만들기
- 공개용: 영어 문서, 예제 저장소, `npx keel-harness`