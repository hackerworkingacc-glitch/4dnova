import { useEffect } from 'react';

export function useWakeLock() {
  useEffect(() => {
    let wakeLock: WakeLockSentinel | null = null;
    let active = true;

    async function requestWakeLock() {
      if (!active || !('wakeLock' in navigator)) return;
      if (document.visibilityState !== 'visible') return;
      if (wakeLock && !wakeLock.released) return;
      try {
        wakeLock = await navigator.wakeLock.request('screen');
        wakeLock.addEventListener('release', () => {
          wakeLock = null;
        });
      } catch {
        wakeLock = null;
      }
    }

    const onVis = () => {
      if (document.visibilityState === 'visible') {
        void requestWakeLock();
      }
    };

    document.addEventListener('visibilitychange', onVis);
    void requestWakeLock();

    return () => {
      active = false;
      document.removeEventListener('visibilitychange', onVis);
      if (wakeLock && !wakeLock.released) {
        void wakeLock.release();
      }
    };
  }, []);
}
