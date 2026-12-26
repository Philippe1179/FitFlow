import { useEffect } from 'react';

/** Keeps the screen on while `active`. In a Home Screen app on iPhone this needs iOS 18.4 or later. */
export const useWakeLock = (active: boolean) => {
  useEffect(() => {
    if (!active || !('wakeLock' in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let isRequesting = false;
    let isStopped = false;

    const request = async () => {
      if (isRequesting || (lock && !lock.released) || document.visibilityState !== 'visible') return;
      isRequesting = true;
      try {
        const newLock = await navigator.wakeLock.request('screen');
        if (isStopped) newLock.release().catch(() => {});
        else lock = newLock;
      } catch {
        // It can be refused, for example on low battery. The next tap tries again.
      } finally {
        isRequesting = false;
      }
    };

    request();
    // The browser drops the lock whenever the app is hidden.
    document.addEventListener('visibilitychange', request);
    document.addEventListener('click', request);
    return () => {
      isStopped = true;
      document.removeEventListener('visibilitychange', request);
      document.removeEventListener('click', request);
      lock?.release().catch(() => {});
    };
  }, [active]);
};
