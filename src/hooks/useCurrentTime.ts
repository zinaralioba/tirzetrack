import { useEffect, useState } from 'react';
import { toDateKey } from '../utils/calculations';

export interface CurrentTimeState {
  nowMs: number;
  todayKey: string;
}

export function useCurrentTime(): CurrentTimeState {
  const [nowMs, setNowMs] = useState<number>(() => Date.now());

  useEffect(() => {
    const tick = () => setNowMs(Date.now());

    const intervalId = window.setInterval(tick, 60_000);
    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        tick();
      }
    };

    document.addEventListener('visibilitychange', handleVisibility);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibility);
    };
  }, []);

  return {
    nowMs,
    todayKey: toDateKey(new Date(nowMs)),
  };
}
