import { useEffect, useRef, useState } from "react";
import type { JobStatusResponse } from "../types/job";

type PollingOptions = {
  intervalMs: number;
  maxAttempts: number;
};

type StartPollingParams = {
  jobId: string;
  options?: Partial<PollingOptions>;
};

const DEFAULT_OPTIONS: PollingOptions = {
  intervalMs: 1200,
  maxAttempts: 20,
};

type UseJobPollingParams = {
  fetchStatus: (jobId: string) => Promise<JobStatusResponse>;
};

type UseJobPollingResult = {
  jobSnapshot: JobStatusResponse | null;
  isPolling: boolean;
  pollAttempts: number;
  pollingError: string | null;
  activeJobId: string | null;
  startPolling: (params: StartPollingParams) => Promise<void>;
  stopPolling: () => void;
};

function isTerminalStatus(status: JobStatusResponse["status"]): boolean {
  return status === "success" || status === "failed";
}

export function useJobPolling({
  fetchStatus,
}: UseJobPollingParams): UseJobPollingResult {
  const [jobSnapshot, setJobSnapshot] = useState<JobStatusResponse | null>(null);
  const [isPolling, setIsPolling] = useState(false);
  const [pollAttempts, setPollAttempts] = useState(0);
  const [pollingError, setPollingError] = useState<string | null>(null);
  const [activeJobId, setActiveJobId] = useState<string | null>(null);

  // setTimeout ID와 현재 polling 컨텍스트를 ref로 관리한다.
  // 이유:
  // 1) 렌더와 무관하게 값이 유지되어야 함
  // 2) cleanup 시 즉시 clearTimeout 해야 함
  // 3) 비동기 루프 내부에서 최신 값을 신뢰할 수 있어야 함
  const timeoutIdRef = useRef<number | null>(null);
  const activeRunIdRef = useRef(0);
  const optionsRef = useRef<PollingOptions>(DEFAULT_OPTIONS);
  const currentJobIdRef = useRef<string | null>(null);

  const clearScheduledPoll = () => {
    if (timeoutIdRef.current !== null) {
      window.clearTimeout(timeoutIdRef.current);
      timeoutIdRef.current = null;
    }
  };

  const stopPolling = () => {
    clearScheduledPoll();
    // runId를 증가시키면, 기존 비동기 루프가 뒤늦게 돌아와도 무시된다.
    activeRunIdRef.current += 1;
    setIsPolling(false);
    setActiveJobId(null);
    currentJobIdRef.current = null;
  };

  const runSinglePoll = async (
    runId: number,
    jobId: string,
    nextAttempt: number,
  ): Promise<void> => {
    // start/stop가 교차로 호출되면 runId가 바뀌므로, 오래된 루프는 즉시 종료한다.
    if (runId !== activeRunIdRef.current) {
      return;
    }

    try {
      const snapshot = await fetchStatus(jobId);

      // await 이후에도 runId가 유효한지 다시 확인해야 안전하다.
      if (runId !== activeRunIdRef.current) {
        return;
      }

      setJobSnapshot(snapshot);
      setPollAttempts(nextAttempt);
      setPollingError(null);

      // terminal 도달 시 polling을 종료한다.
      if (isTerminalStatus(snapshot.status)) {
        clearScheduledPoll();
        setIsPolling(false);
        setActiveJobId(jobId);
        return;
      }

      // maxAttempts 초과 시 무한 polling을 방지하고 명시적으로 종료한다.
      if (nextAttempt >= optionsRef.current.maxAttempts) {
        setIsPolling(false);
        setPollingError(
          `최대 폴링 횟수(${optionsRef.current.maxAttempts})에 도달하여 자동 중지되었습니다.`,
        );
        return;
      }

      timeoutIdRef.current = window.setTimeout(() => {
        void runSinglePoll(runId, jobId, nextAttempt + 1);
      }, optionsRef.current.intervalMs);
    } catch (error) {
      if (runId !== activeRunIdRef.current) {
        return;
      }

      setIsPolling(false);
      setPollingError(
        error instanceof Error
          ? error.message
          : "작업 상태 조회 중 알 수 없는 오류가 발생했습니다.",
      );
    }
  };

  const startPolling = async ({ jobId, options }: StartPollingParams) => {
    // 새 polling 시작 전에 이전 polling 루프를 확실히 정리한다.
    stopPolling();

    const mergedOptions: PollingOptions = {
      ...DEFAULT_OPTIONS,
      ...options,
    };

    optionsRef.current = mergedOptions;
    currentJobIdRef.current = jobId;

    const nextRunId = activeRunIdRef.current + 1;
    activeRunIdRef.current = nextRunId;

    setIsPolling(true);
    setPollAttempts(0);
    setPollingError(null);
    setActiveJobId(jobId);
    setJobSnapshot(null);

    // 첫 poll은 즉시 실행해서 사용자가 빠르게 상태를 볼 수 있게 한다.
    await runSinglePoll(nextRunId, jobId, 1);
  };

  useEffect(() => {
    // 컴포넌트 unmount 시 타이머 정리.
    return () => {
      clearScheduledPoll();
      activeRunIdRef.current += 1;
    };
  }, []);

  return {
    jobSnapshot,
    isPolling,
    pollAttempts,
    pollingError,
    activeJobId,
    startPolling,
    stopPolling,
  };
}
