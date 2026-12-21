/**
 * Countdown derived from the server's absolute deadline. We estimate the
 * server clock from the response's `serverNow` (stamped about halfway through
 * the request) and then advance it with the monotonic performance clock, which
 * keeps counting in background tabs and is unaffected by system clock edits.
 * Switching tabs therefore cannot add time.
 */
export interface DeadlineClock {
  remainingMs(): number;
}

export function createDeadlineClock(
  deadlineAt: number,
  serverNow: number,
  sentPerf: number,
  recvPerf: number,
  perfNow: () => number = () => performance.now(),
): DeadlineClock {
  const midPerf = (sentPerf + recvPerf) / 2;
  return {
    remainingMs() {
      const estimatedServerNow = serverNow + (perfNow() - midPerf);
      return Math.max(0, deadlineAt - estimatedServerNow);
    },
  };
}
