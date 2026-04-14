# async-job-polling-demo

비동기 백그라운드 작업을 시작한 뒤, polling으로 상태를 추적하고 종료 조건에서 자동 중지하는 흐름을 재현한 React 데모입니다.

## 이 데모를 만든 이유

실무에서 백엔드 작업이 즉시 끝나지 않는 경우가 자주 있습니다.

- 문서 OCR
- 대량 내보내기(export)
- 규칙 점검/검증 작업

이때 프론트엔드는 작업 시작 이후 상태를 주기적으로 조회하고, 성공/실패/최대 재시도 초과 같은 종료 조건을 안정적으로 처리해야 합니다.  
이 데모는 그 구조를 작은 단위로 분리해 설명 가능한 형태로 정리한 예제입니다.

## 데모에서 확인할 수 있는 내용

1. 작업 템플릿 선택 후 작업 시작
2. polling hook으로 상태 주기 조회
3. `pending -> processing -> success|failed` 상태 전이
4. terminal 상태 도달 시 polling 자동 중지
5. 최대 polling 횟수 초과 시 자동 중지 + 에러 표시
6. 실패 시 같은 템플릿으로 재시도
7. 처리 중 중복 시작 방지(버튼 비활성화)

## 기술 스택

- React 19
- TypeScript
- Vite

## 폴더 구조

```txt
src
├─ api
│  ├─ client.ts           # API 추상 계층
│  └─ mockJobServer.ts    # 비동기 작업 mock 서버
├─ hooks
│  └─ useJobPolling.ts    # polling 제어 훅(시작/중지/종료조건)
├─ types
│  └─ job.ts              # 상태/응답/템플릿 타입
├─ App.tsx                # 화면 및 사용자 인터랙션
├─ main.tsx
└─ styles.css
```

## 핵심 설계

### 1) 상태 분리

- 서버 시뮬레이션: `mockJobServer.ts`
- polling 제어: `useJobPolling.ts`
- UI/이벤트: `App.tsx`

이렇게 분리하면 polling 로직을 여러 화면에서 재사용하기 쉽고, UI 변경과 polling 정책 변경을 독립적으로 다룰 수 있습니다.

### 2) single loop polling

`setInterval` 대신 `setTimeout` 재귀 방식으로 구현해, 이전 요청이 끝난 뒤 다음 요청을 스케줄링합니다.  
이 방식은 네트워크 지연이 길어져도 요청 중첩(overlap)을 줄이는 데 유리합니다.

### 3) 안전한 중지

- `runId`(ref)로 오래된 비동기 루프 무효화
- unmount 시 timer 정리
- terminal 상태/최대 횟수 도달 시 자동 중지

## 실행 방법

```bash
npm install
npm run dev
```

브라우저 접속: `http://localhost:5173`

## 빌드 검증

```bash
npm run build
```

## 검증 시나리오

1. `OCR 데이터 추출` 템플릿 선택 후 시작
- 성공 시 terminal 상태에서 자동 중지 확인

2. `문서 묶음 내보내기` 템플릿 선택 후 시작
- 실패 상태 확인
- `같은 템플릿으로 재시도` 동작 확인

3. 처리 중 `폴링 중지` 클릭
- 즉시 polling 중지되는지 확인

## 트레이드오프

- 실제 네트워크/백엔드 환경이 아닌 mock 기반 데모
- 작업 히스토리 저장은 최소화(현재 상태 중심)
- 지수 백오프/서킷브레이커 등 고급 재시도 정책은 범위 밖

## 확장 아이디어

- 작업 목록 화면 + 다중 job 동시 polling
- 지수 백오프(예: 1s -> 2s -> 4s)
- SSE/WebSocket 버전과 polling 버전 비교 구현
- 테스트 코드(훅 단위 테스트, terminal/timeout 경계 케이스)
