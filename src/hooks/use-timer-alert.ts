'use client';

import { useCallback, useEffect, useRef } from 'react';
import { useAuth } from '@/firebase';

/** With the app on screen the in-app cue is enough, so the push is called off this long before the end. */
const CALL_OFF_MS = 3000;

type Alert = { endsAt: number; title: string; body: string };

let publicKeyRequest: Promise<string | null> | null = null;
const getPublicKey = () => {
  publicKeyRequest ??= fetch('/api/timer-alerts')
    .then(async (res) => (res.ok ? ((await res.json()).publicKey as string) : null))
    .catch(() => null)
    .then((key) => {
      if (!key) publicKeyRequest = null; // let the next timer try again
      return key;
    });
  return publicKeyRequest;
};

const toBase64Url = (buffer: ArrayBuffer | null) =>
  buffer
    ? btoa(String.fromCharCode(...new Uint8Array(buffer)))
        .replace(/\+/g, '-')
        .replace(/\//g, '_')
        .replace(/=+$/, '')
    : null;

const getSubscription = async () => {
  if (!('serviceWorker' in navigator) || !('PushManager' in window)) return null;
  if (!('Notification' in window) || Notification.permission !== 'granted') return null;
  const publicKey = await getPublicKey();
  if (!publicKey) return null;
  const { pushManager } = await navigator.serviceWorker.ready;
  const existing = await pushManager.getSubscription();
  if (existing) {
    if (toBase64Url(existing.options.applicationServerKey) === publicKey) return existing;
    await existing.unsubscribe();
  }
  return pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: publicKey });
};

/**
 * Has the server send a push notification when a timer ends, which works even
 * after the phone has suspended the app. Holds one alert at a time.
 */
export function useTimerAlert() {
  const auth = useAuth();
  const alertRef = useRef<Alert | null>(null);
  const requestRef = useRef<Promise<string | null> | null>(null);
  const scheduledRef = useRef(false);
  const callOffTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const send = useCallback(
    async (method: 'POST' | 'DELETE', query = '', body?: unknown) => {
      const token = await auth?.currentUser?.getIdToken();
      if (!token) return null;
      // keepalive lets the request finish if the user leaves right away.
      return fetch(`/api/timer-alerts${query}`, {
        method,
        keepalive: true,
        headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        body: body ? JSON.stringify(body) : undefined,
      });
    },
    [auth]
  );

  /** Withdraws the request already made to the server, if any. */
  const callOff = useCallback(() => {
    const request = requestRef.current;
    requestRef.current = null;
    scheduledRef.current = false;
    request
      ?.then((id) => (id ? send('DELETE', `?id=${encodeURIComponent(id)}`) : null))
      .catch(() => {});
  }, [send]);

  const submit = useCallback(
    (alert: Alert) => {
      const request = (async () => {
        try {
          const subscription = await getSubscription();
          if (!subscription) return null;
          const res = await send('POST', '', { ...alert, subscription: subscription.toJSON() });
          return res?.ok ? ((await res.json()).id as string) : null;
        } catch (e) {
          console.warn('Could not schedule the timer alert:', e);
          return null;
        }
      })();
      requestRef.current = request;
      request.then((id) => {
        if (requestRef.current === request) scheduledRef.current = id !== null;
      });
    },
    [send]
  );

  const cancelAlert = useCallback(() => {
    if (callOffTimeoutRef.current) clearTimeout(callOffTimeoutRef.current);
    const alert = alertRef.current;
    alertRef.current = null;
    if (alert && alert.endsAt > Date.now()) callOff();
    requestRef.current = null;
    scheduledRef.current = false;
  }, [callOff]);

  const callOffIfVisible = useCallback(() => {
    const alert = alertRef.current;
    if (!alert || document.visibilityState !== 'visible') return;
    if (alert.endsAt - Date.now() <= CALL_OFF_MS) callOff();
  }, [callOff]);

  const scheduleAlert = useCallback(
    (alert: Alert) => {
      cancelAlert();
      alertRef.current = alert;
      callOffTimeoutRef.current = setTimeout(
        callOffIfVisible,
        Math.max(0, alert.endsAt - Date.now() - CALL_OFF_MS)
      );
      submit(alert);
    },
    [cancelAlert, callOffIfVisible, submit]
  );

  /** True once the server has accepted the current alert. */
  const isAlertScheduled = useCallback(() => scheduledRef.current, []);

  useEffect(() => {
    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        callOffIfVisible();
        return;
      }
      // Left in the final seconds, after the push was called off: ask again.
      const alert = alertRef.current;
      if (alert && !requestRef.current && alert.endsAt > Date.now()) submit(alert);
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [callOffIfVisible, submit]);

  // Fetch the key early so the first timer doesn't wait for it, and don't leave
  // an alert behind when the workout page closes.
  useEffect(() => {
    getPublicKey();
    return cancelAlert;
  }, [cancelAlert]);

  return { scheduleAlert, cancelAlert, isAlertScheduled };
}
