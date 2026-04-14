import { useState } from "react";
import { fetchAsyncJobStatus, fetchJobTemplates, startAsyncJob } from "./api/client";
import { useJobPolling } from "./hooks/useJobPolling";
import type { JobEventLog, JobTemplate, JobTemplateId } from "./types/job";

const templates = fetchJobTemplates();

function formatTime(timestamp: number): string {
  return new Date(timestamp).toLocaleTimeString("ko-KR", {
    hour12: false,
  });
}

function buildLog(level: JobEventLog["level"], message: string): JobEventLog {
  return {
    id: `log-${crypto.randomUUID()}`,
    timestamp: Date.now(),
    level,
    message,
  };
}

function App() {
  const [selectedTemplateId, setSelectedTemplateId] = useState<JobTemplateId>(
    templates[0].id,
  );
  const [startedJobId, setStartedJobId] = useState<string | null>(null);
  const [isStarting, setIsStarting] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);
  const [eventLogs, setEventLogs] = useState<JobEventLog[]>([]);

  const {
    jobSnapshot,
    isPolling,
    pollAttempts,
    pollingError,
    activeJobId,
    startPolling,
    stopPolling,
  } = useJobPolling({
    fetchStatus: fetchAsyncJobStatus,
  });

  const selectedTemplate = templates.find(
    (template) => template.id === selectedTemplateId,
  ) as JobTemplate;

  const appendLog = (nextLog: JobEventLog) => {
    setEventLogs((prev) => [nextLog, ...prev].slice(0, 24));
  };

  const handleStartJob = async () => {
    setIsStarting(true);
    setStartError(null);

    try {
      // 1) 작업 생성 API 호출
      // 2) 생성된 jobId를 저장
      // 3) 즉시 polling 시작
      const started = await startAsyncJob({ templateId: selectedTemplateId });

      setStartedJobId(started.jobId);
      appendLog(
        buildLog(
          "info",
          `[${formatTime(started.queuedAt)}] 작업 생성 완료: ${started.jobId}`,
        ),
      );

      await startPolling({
        jobId: started.jobId,
        options: {
          intervalMs: 1200,
          maxAttempts: 20,
        },
      });
    } catch (error) {
      const message =
        error instanceof Error ? error.message : "작업 시작 중 오류가 발생했습니다.";
      setStartError(message);
      appendLog(buildLog("error", `작업 시작 실패: ${message}`));
    } finally {
      setIsStarting(false);
    }
  };

  const handleRetrySameTemplate = async () => {
    // 실패 케이스에서 "같은 템플릿 재시작"을 쉽게 검증할 수 있도록 분리한 핸들러.
    await handleStartJob();
  };

  const canStart = !isPolling && !isStarting;
  const canStop = isPolling;
  const showRetryButton = jobSnapshot?.status === "failed" && !isPolling;

  const statusLabelMap = {
    pending: "대기 중",
    processing: "처리 중",
    success: "완료",
    failed: "실패",
  } as const;

  return (
    <main className="page">
      <header className="page-header">
        <h1>Async Job Polling Demo</h1>
        <p>
          백그라운드 처리 작업을 시작하고, polling으로 상태를 추적해 종료 조건에서
          자동 중지하는 흐름을 재현한 데모입니다.
        </p>
      </header>

      <section className="panel stack">
        <h2>작업 시작</h2>
        <label className="label" htmlFor="job-template">
          작업 템플릿
        </label>
        <select
          id="job-template"
          className="input"
          value={selectedTemplateId}
          onChange={(event) => setSelectedTemplateId(event.target.value as JobTemplateId)}
          disabled={isPolling || isStarting}
        >
          {templates.map((template) => (
            <option key={template.id} value={template.id}>
              {template.title}
            </option>
          ))}
        </select>
        <p className="muted">{selectedTemplate.summary}</p>
        <p className="muted tiny">
          종료 예상 poll 횟수: {selectedTemplate.expectedPollsUntilTerminal} / 예정 결과:{" "}
          {selectedTemplate.terminalOutcome === "success" ? "성공" : "실패"}
        </p>

        <div className="button-row">
          <button className="button primary" disabled={!canStart} onClick={() => void handleStartJob()}>
            {isStarting ? "작업 시작 중..." : "작업 시작 + 폴링"}
          </button>
          <button className="button ghost" disabled={!canStop} onClick={stopPolling}>
            폴링 중지
          </button>
          {showRetryButton && (
            <button className="button warning" onClick={() => void handleRetrySameTemplate()}>
              같은 템플릿으로 재시도
            </button>
          )}
        </div>

        {startError && <p className="error-text">{startError}</p>}
        {pollingError && <p className="error-text">{pollingError}</p>}
      </section>

      <section className="content-grid">
        <article className="panel stack">
          <h2>실시간 상태</h2>
          <div className="metric-grid">
            <div className="metric-card">
              <p className="metric-label">현재 Job ID</p>
              <p className="metric-value mono">{activeJobId ?? startedJobId ?? "-"}</p>
            </div>
            <div className="metric-card">
              <p className="metric-label">폴링 상태</p>
              <p className="metric-value">{isPolling ? "진행 중" : "중지됨"}</p>
            </div>
            <div className="metric-card">
              <p className="metric-label">누적 Poll 횟수</p>
              <p className="metric-value">{pollAttempts}</p>
            </div>
            <div className="metric-card">
              <p className="metric-label">작업 상태</p>
              <p className="metric-value">
                {jobSnapshot ? statusLabelMap[jobSnapshot.status] : "-"}
              </p>
            </div>
          </div>

          <div className="progress-wrap">
            <div className="progress-head">
              <span>진행률</span>
              <strong>{jobSnapshot?.progressPercent ?? 0}%</strong>
            </div>
            <div className="progress-track" role="progressbar" aria-valuenow={jobSnapshot?.progressPercent ?? 0}>
              <div
                className="progress-fill"
                style={{ width: `${jobSnapshot?.progressPercent ?? 0}%` }}
              />
            </div>
            <p className="muted">{jobSnapshot?.message ?? "아직 작업 상태가 없습니다."}</p>
          </div>
        </article>

        <article className="panel stack">
          <h2>이벤트 로그</h2>
          {eventLogs.length === 0 && (
            <p className="muted">아직 로그가 없습니다. 작업을 시작해보세요.</p>
          )}
          {eventLogs.length > 0 && (
            <ul className="log-list">
              {eventLogs.map((log) => (
                <li key={log.id} className={`log-${log.level}`}>
                  <span className="mono tiny">{formatTime(log.timestamp)}</span>
                  <span>{log.message}</span>
                </li>
              ))}
            </ul>
          )}
        </article>
      </section>
    </main>
  );
}

export default App;
