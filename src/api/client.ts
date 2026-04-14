import {
  getJobStatusFromMockServer,
  JOB_TEMPLATES,
  startJobOnMockServer,
} from "./mockJobServer";
import type { JobStatusResponse, StartJobRequest, StartJobResponse } from "../types/job";

// 실제 API 클라이언트 계층을 흉내 내기 위해 별도 함수로 감싼다.
// 현재는 mock server 직접 호출이지만, 나중에 fetch/axios로 교체해도
// 컴포넌트와 훅(useJobPolling)은 같은 인터페이스를 유지할 수 있다.
export async function startAsyncJob(
  payload: StartJobRequest,
): Promise<StartJobResponse> {
  return startJobOnMockServer(payload);
}

export async function fetchAsyncJobStatus(
  jobId: string,
): Promise<JobStatusResponse> {
  return getJobStatusFromMockServer(jobId);
}

export function fetchJobTemplates() {
  return JOB_TEMPLATES;
}
