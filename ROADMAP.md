# open-adhd 로드맵 — 다섯 단계, 관문, 그리고 판정 (`v0.5.0`)

```text
0 정하기 ──▶ 1 증명 ──▶ 2 출시 ──▶ 3 배우기 ──▶ 4 키우기
 frame       prove       ship        learn        grow
   ▲           │           │           │
   └── pivot ──┴── narrow · stop ──────┘   (open-adhd verdict, 어느 단계에서든)
```

각 단계에는 **해도 되는 일**, **아직 하지 않는 일**, **나가는 관문**, **도와주는 스킬과 역할 에이전트**가 있다. `[auto]` 항목은 `open-adhd check`가 저장소를 보고 판단하고, `[근거]` 항목은 사람이 4자 이상의 근거 메모(파일 · 링크 · 누가 · 언제 권장)와 함께 체크한다.

어느 단계에서든 `open-adhd verdict continue | narrow | pivot | stop`으로 판정할 수 있다. **접는 것도 진전이다.**

---

## 0. 정하기 (frame) — 누구의 어떤 고통을, 어떻게 만나서, 무엇으로 덜어 주나
- **스킬 · 역할:** `/open-adhd:ship`(aim 참고 문서), `agents/sharpener.md`
- **해도 되는 일:** 대상 인터뷰, 기존 대안 직접 써 보기, 북극성 문장, 판매 경로 가설, 고객 여정
- **아직 하지 않는 일:** 디자인 시스템, 인증, 결제, 두 번째 기능
- **나가는 관문:** `[auto]` 북극성 한 문장 · `[auto]` 하지 않을 것 3개 이상(권장, 미만은 경고만 나고 통과) · `[근거]` 대상의 시간/돈/평판 투입 · `[근거]` 대안 직접 사용 기록 · `[근거]` 첫 판매 경로 가설

## 1. 증명 (prove) — 만들기 전에 재고, 가장 얇게 만들어 한 사람에게
- **스킬 · 역할:** `/open-adhd:ship`(probe·stack 참고 문서), `/open-adhd:focus`, `agents/sharpener.md`, `agents/verifier.md`
- **해도 되는 일:** 가짜 시제품(pretotype), 한 장짜리 설계, 화면부터 저장까지 관통하는 가장 얇은 트레이서 불릿, 주 1~2회 데모, 외부 대기 일(서명·결제·심사) 선신청
- **아직 하지 않는 일:** 화면 늘리기, 조기 최적화, 설정 화면, 팀 기능
- **나가는 관문:** `[근거]` 가짜 시제품 수요 검증 · `[근거]` 핵심 흐름 관통 데모 · `[근거]` 외부 1명 사용 · `[근거]` 외부 대기 일 신청 · `[auto]` 범위 예산 안

## 2. 출시 (ship) — 모르는 사람이 설치하고, 돈을 내고, 업데이트를 받는다
**기능 동결**이 기본이다. 내기 밖 새 파일 생성은 훅이 차단한다.
- **스킬 · 역할:** `/open-adhd:ship`(deliver 참고 문서), `agents/verifier.md`
- **나가는 관문:** `[auto]` PR CI · `[auto]` 결제 빈 값 없음 · `[auto]` 비밀 키 없음 · `[auto]` 개인 경로·사설 IP 없음 · `[근거]` 깨끗한 기기 설치→결제→업데이트 · `[근거]` 서명/공증 또는 공개 HTTPS

## 3. 배우기 (learn) — 사람을 데려오고, 숫자로 안다
- **스킬 · 역할:** `/open-adhd:ship`(경로), `/open-adhd:focus` + `agents/coach.md`(주간 패턴 정리)
- **나가는 관문:** `[근거]` 판매 경로 1개 실집행 · `[근거]` 주간 핵심 지표 1개 측정 · `[근거]` 재방문 또는 유료 사용자

## 4. 키우기 (grow) — 한 번에 하나씩 넓힌다
넓힐 때마다 0단계 질문에 다시 답하고 `open-adhd decide` 영수증을 남긴다. 범위 예산은 유지한다.

---

## 빌더 리듬 & 적응형 루프 (`open-adhd patterns` + `open-adhd-mcp`)

| 언제 | 무엇을 | 도구 / 역할 |
|---|---|---|
| 매일 시작 · 끝 | `NOW` 1개 설정 → 끝에 `done` / `not` 솔직 마감 | `open-adhd now`, `openadhd_act` |
| 작업 시작 전 | 모호한 작업 재정의 · 실험/취향 분리 · 검증 오라클 고정 | `agents/sharpener.md`, `workflows/tracer-cycle.py` |
| 끌림 발생 시 | 30초 5단계 판정 → `NOW / NOT NOW / NEVER` | `/open-adhd:focus`, `open-adhd triage` |
| 작업 완료 전 | 독립 읽기전용 범위·테스트·품질 검증 (자기 채점 금지) | `agents/verifier.md`, `openadhd_codemode` |
| 막힘 · 패턴 경보 시 | `failure_loop`, `pull_storm`, `scope_drift`, `marathon_rot` 감지 시 즉시 축소/전환 | `open-adhd patterns --json`, `/open-adhd:focus` |
| 배우고 싶을 때 | 예측 → 손으로 실행 → 비교 → 내 말로 설명 (점 하나만) | `/open-adhd:learn` |
| 주 1~2회 / 매주 | 눈에 보이는 데모 기록 + 30분 주간 패턴 정리 & 교훈 승격 | `open-adhd demo`, `agents/coach.md`, `workflows/weekly-sweep.py` |
