// JobStatus는 백엔드 비동기 작업의 진행 상태를 나타낸다.
// pending: 작업 큐에 들어갔지만 본격 처리 전
// processing: 실제 처리 중
// success: 정상 완료
// failed: 처리 실패(재시도 가능)
export type JobStatus = "pending" | "processing" | "success" | "failed";

// UI에서 선택 가능한 데모 작업 종류.
// 실제 서비스에서는 작업 유형별 파라미터가 더 복잡할 수 있지만,
// 데모에서는 polling 흐름 설명이 목적이므로 템플릿 ID 정도로 단순화한다.
export type JobTemplateId =
  | "ocr_extraction"
  | "document_bundle_export"
  | "compliance_audit";

// 작업 시작 요청 모델.
export interface StartJobRequest {
  templateId: JobTemplateId;
}

// 작업 시작 응답 모델.
// jobId는 이후 polling에서 조회 키로 사용한다.
export interface StartJobResponse {
  jobId: string;
  queuedAt: number;
}

// 작업 상태 조회 응답 모델.
// progressPercent는 사용자에게 직관적인 진행률을 제공하기 위한 필드다.
export interface JobStatusResponse {
  jobId: string;
  templateId: JobTemplateId;
  status: JobStatus;
  progressPercent: number;
  pollCount: number;
  createdAt: number;
  updatedAt: number;
  message: string;
}

// 템플릿 메타데이터.
// terminalOutcome을 템플릿별로 지정하면 성공/실패 시나리오를 고정 재현할 수 있다.
export interface JobTemplate {
  id: JobTemplateId;
  title: string;
  summary: string;
  expectedPollsUntilTerminal: number;
  terminalOutcome: "success" | "failed";
}

// UI에서 이벤트 로그를 남길 때 사용하는 구조.
export interface JobEventLog {
  id: string;
  timestamp: number;
  level: "info" | "warning" | "error";
  message: string;
}
