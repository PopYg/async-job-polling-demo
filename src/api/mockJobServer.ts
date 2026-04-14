import type {
  JobStatus,
  JobStatusResponse,
  JobTemplate,
  JobTemplateId,
  StartJobRequest,
  StartJobResponse,
} from "../types/job";

type JobRecord = {
  jobId: string;
  templateId: JobTemplateId;
  status: JobStatus;
  progressPercent: number;
  pollCount: number;
  createdAt: number;
  updatedAt: number;
  message: string;
};

// 템플릿별 종료 시나리오를 고정해두면,
// 면접/스터디 시 "성공/실패 흐름"을 반복적으로 같은 방식으로 재현할 수 있다.
export const JOB_TEMPLATES: JobTemplate[] = [
  {
    id: "ocr_extraction",
    title: "OCR 데이터 추출",
    summary: "스캔 문서에서 텍스트를 추출하고 필드를 정규화합니다.",
    expectedPollsUntilTerminal: 6,
    terminalOutcome: "success",
  },
  {
    id: "document_bundle_export",
    title: "문서 묶음 내보내기",
    summary: "대량 문서를 ZIP 묶음으로 생성하고 배포 링크를 발급합니다.",
    expectedPollsUntilTerminal: 5,
    terminalOutcome: "failed",
  },
  {
    id: "compliance_audit",
    title: "컴플라이언스 점검",
    summary: "제출 문서 규칙 위반 여부를 비동기 점검합니다.",
    expectedPollsUntilTerminal: 7,
    terminalOutcome: "success",
  },
];

const templateMap: Record<JobTemplateId, JobTemplate> = JOB_TEMPLATES.reduce(
  (acc, template) => {
    acc[template.id] = template;
    return acc;
  },
  {} as Record<JobTemplateId, JobTemplate>,
);

const jobStore = new Map<string, JobRecord>();

function delay(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

function randomNetworkDelay(): number {
  return 220 + Math.floor(Math.random() * 180);
}

function generateJobId(): string {
  return `job-${crypto.randomUUID().slice(0, 8)}`;
}

function assertTemplateExists(templateId: JobTemplateId): JobTemplate {
  const template = templateMap[templateId];
  if (!template) {
    throw new Error(`Unknown job template: ${templateId}`);
  }
  return template;
}

// 진행률 계산은 "terminal 직전에는 95%를 넘지 않게" 제한한다.
// 실제 서비스에서도 완료 처리 직전 UI가 100%를 먼저 찍지 않도록 조정하는 패턴을 자주 사용한다.
function calculateProgress(pollCount: number, terminalPollCount: number): number {
  if (pollCount <= 0) {
    return 0;
  }

  if (pollCount >= terminalPollCount) {
    return 100;
  }

  const ratio = pollCount / terminalPollCount;
  return Math.min(95, Math.max(5, Math.floor(ratio * 100)));
}

function getProcessingMessage(templateTitle: string, pollCount: number): string {
  if (pollCount <= 1) {
    return `${templateTitle} 작업이 큐에 등록되었습니다.`;
  }

  if (pollCount <= 3) {
    return `${templateTitle} 1차 처리 단계 진행 중입니다.`;
  }

  return `${templateTitle} 후처리 및 결과 정리 중입니다.`;
}

export async function startJobOnMockServer(
  payload: StartJobRequest,
): Promise<StartJobResponse> {
  await delay(randomNetworkDelay());

  const template = assertTemplateExists(payload.templateId);
  const now = Date.now();
  const jobId = generateJobId();

  const record: JobRecord = {
    jobId,
    templateId: template.id,
    status: "pending",
    progressPercent: 5,
    pollCount: 0,
    createdAt: now,
    updatedAt: now,
    message: `${template.title} 작업이 생성되었습니다.`,
  };

  jobStore.set(jobId, record);

  return {
    jobId,
    queuedAt: now,
  };
}

export async function getJobStatusFromMockServer(
  jobId: string,
): Promise<JobStatusResponse> {
  await delay(randomNetworkDelay());

  const record = jobStore.get(jobId);
  if (!record) {
    throw new Error("존재하지 않는 작업 ID입니다.");
  }

  // terminal 상태라면 더 이상 진행률/상태를 바꾸지 않고 현재 스냅샷만 반환한다.
  if (record.status === "success" || record.status === "failed") {
    return { ...record };
  }

  const template = assertTemplateExists(record.templateId);
  const nextPollCount = record.pollCount + 1;
  const now = Date.now();
  const progressPercent = calculateProgress(
    nextPollCount,
    template.expectedPollsUntilTerminal,
  );

  let nextStatus: JobStatus = "processing";
  let nextMessage = getProcessingMessage(template.title, nextPollCount);

  if (nextPollCount >= template.expectedPollsUntilTerminal) {
    nextStatus = template.terminalOutcome;
    nextMessage =
      nextStatus === "success"
        ? `${template.title} 작업이 정상 완료되었습니다.`
        : `${template.title} 작업이 실패했습니다. 재시도를 권장합니다.`;
  }

  const nextRecord: JobRecord = {
    ...record,
    pollCount: nextPollCount,
    progressPercent,
    status: nextStatus,
    message: nextMessage,
    updatedAt: now,
  };

  jobStore.set(jobId, nextRecord);
  return { ...nextRecord };
}
