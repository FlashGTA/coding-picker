# 자동화 테스트 실행 가이드 (Playwright)

## 1. 목적

이 문서는 사용자 여정 검수를 자동화하기 위해,
`vibecoding_extension/tests/e2e/vc-handoff.spec.js`를 실행하는 방법을 정의합니다.

## 2. 사전 준비

```bash
cd vibecoding_extension
npm install
npm run test:e2e:install
```

## 3. 실행 명령

```bash
# 전체 E2E
npm run test:e2e

# 여정 검수 스펙만 실행
npm run test:e2e:journey

# UI 확인을 위한 headed 모드
npm run test:e2e:headed

# 샌드박스(브라우저 런치 제한)에서만 스킵 허용 실행
npm run test:e2e:journey:sandbox
```

## 4. 테스트 커버리지

| Journey | 설명 | 테스트 케이스 |
| :--- | :--- | :--- |
| J-01 | 요소 선택 후 브릿지/저장 성공 | `J-01: 운영자가 요소를 선택하면...` |
| J-02 | Webhook 실패 시 로컬 저장 유지 | `J-02: Webhook 전송 실패 시에도...` |

## 5. 결과 산출물

- HTML 리포트: `vibecoding_extension/playwright-report`
- 실패 산출물: `vibecoding_extension/test-results` (trace/video/screenshot)

## 6. 게이트 판정 규칙

- 두 Journey 테스트 모두 PASS일 때만 자동화 게이트 통과
- 실패 시 `02_User_Journey_Mapping_QA_Checklist.md` 결함 표에 이슈 등록

## 7. 실행 환경 이슈 (Sandbox/CI)

- 일부 샌드박스 환경에서는 Chromium 런치가 `chrome_crashpad_handler: --database is required` 오류로 실패할 수 있습니다.
- 기본 실행(`test:e2e:journey`)은 런치 실패를 `FAIL`로 처리합니다.
- 샌드박스 전용 명령(`test:e2e:journey:sandbox`)만 `SKIP`을 허용합니다.
- 실제 릴리스 게이트 판정은 Chrome GUI 실행이 가능한 로컬/CI 러너에서 수행하세요.
