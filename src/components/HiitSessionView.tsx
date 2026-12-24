'use client';

import { AppContext } from '@/contexts/AppContext';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Button } from './ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { ArrowLeft, Bell, Flame, Info, SkipForward } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useTimerAlert } from '@/hooks/use-timer-alert';
import { InstallForAlertsHint } from './InstallForAlertsHint';
import { ExerciseExplanationDialog } from './ExerciseExplanationDialog';
import { ProgressRing } from './ProgressRing';
import { CountdownVoiceCard } from './CountdownVoiceCard';
import { CelebrationCheck } from './CelebrationCheck';
import { COUNTDOWN_VOICE_FROM, useCountdownVoice } from '@/hooks/use-countdown-voice';

type Segment = {
  kind: 'work' | 'rest' | 'roundRest';
  label: string;
  seconds: number;
  roundNumber: number;
};

const segmentKindLabel = (kind: Segment['kind']) =>
  kind === 'work' ? 'Work' : kind === 'roundRest' ? 'Round Break' : 'Rest';

/** Schedules a beep on the audio clock and returns the node so it can be cancelled. */
const scheduleBeep = (
  ctx: AudioContext,
  { freq, duration, gain, at }: { freq: number; duration: number; gain: number; at: number }
) => {
  const oscillator = ctx.createOscillator();
  const gainNode = ctx.createGain();
  oscillator.connect(gainNode);
  gainNode.connect(ctx.destination);
  gainNode.gain.value = gain;
  oscillator.frequency.value = freq;
  oscillator.type = 'sine';
  oscillator.start(at);
  oscillator.stop(at + duration);
  return oscillator;
};

export default function HiitSessionView({ workoutId }: { workoutId: string }) {
  const { hiitWorkouts, addCardioLogEntry } = useContext(AppContext);
  const { toast } = useToast();

  const workout = hiitWorkouts.find((w) => w.id === workoutId);

  const segments = useMemo<Segment[]>(() => {
    if (!workout) return [];
    const list: Segment[] = [];
    const roundRestSeconds = workout.restBetweenRoundsSeconds ?? 30;
    for (let round = 1; round <= workout.rounds; round++) {
      workout.intervals.forEach((interval, i) => {
        const isLastIntervalInRound = i === workout.intervals.length - 1;
        list.push({ kind: 'work', label: interval.name, seconds: interval.workSeconds, roundNumber: round });
        if (isLastIntervalInRound) {
          const isLastRound = round === workout.rounds;
          if (!isLastRound && roundRestSeconds > 0) {
            list.push({ kind: 'roundRest', label: 'Rest Between Rounds', seconds: roundRestSeconds, roundNumber: round });
          }
        } else if (interval.restSeconds > 0) {
          list.push({ kind: 'rest', label: 'Rest', seconds: interval.restSeconds, roundNumber: round });
        }
      });
    }
    return list;
  }, [workout]);

  const cumulativeMs = useMemo(() => {
    const cumulative = [0];
    segments.forEach((s) => cumulative.push(cumulative[cumulative.length - 1] + s.seconds * 1000));
    return cumulative;
  }, [segments]);
  const totalDurationMs = cumulativeMs[cumulativeMs.length - 1] || 0;

  const [status, setStatus] = useState<'ready' | 'running' | 'finished'>('ready');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [explainingExercise, setExplainingExercise] = useState<string | null>(null);
  const sessionStartRef = useRef<number | null>(null);
  const hasLoggedRef = useRef(false);

  const swRegistrationRef = useRef<ServiceWorkerRegistration | null>(null);
  const [notifPermission, setNotifPermission] = useState<NotificationPermission | null>(null);
  const { scheduleAlert, cancelAlert, isAlertScheduled } = useTimerAlert();
  const audioContextRef = useRef<AudioContext | null>(null);
  const backgroundAudioRef = useRef<AudioScheduledSourceNode[] | null>(null);
  const wakeLockRef = useRef<WakeLockSentinel | null>(null);

  useEffect(() => {
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    audioContextRef.current = ctx;
    if ('serviceWorker' in navigator) {
      navigator.serviceWorker.register('/sw.js').catch(() => {});
      navigator.serviceWorker.ready.then((reg) => {
        swRegistrationRef.current = reg;
      });
    }
    if ('Notification' in window) {
      setNotifPermission(Notification.permission);
    }
  }, []);

  const { primeVoice, sayCount, scheduleCount } = useCountdownVoice(() => audioContextRef.current);

  const playSound = useCallback((freq: number, duration: number) => {
    const ctx = audioContextRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();
    const oscillator = ctx.createOscillator();
    const gainNode = ctx.createGain();
    oscillator.connect(gainNode);
    gainNode.connect(ctx.destination);
    gainNode.gain.value = 0.1;
    oscillator.frequency.value = freq;
    oscillator.type = 'sine';
    oscillator.start();
    oscillator.stop(ctx.currentTime + duration);
  }, []);

  // Hidden tabs get their JS timers throttled, so the final countdown and the
  // switch beep are pre-scheduled on the audio clock instead of fired per tick.
  const scheduleBackgroundCues = useCallback((remainingMs: number) => {
    const ctx = audioContextRef.current;
    if (!ctx) return;
    if (ctx.state === 'suspended') ctx.resume();

    // A looping silent buffer keeps the audio graph running while hidden.
    const silentBuffer = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
    const silentSource = ctx.createBufferSource();
    silentSource.buffer = silentBuffer;
    silentSource.loop = true;
    silentSource.connect(ctx.destination);
    silentSource.start();

    const boundary = ctx.currentTime + remainingMs / 1000;
    const nodes: AudioScheduledSourceNode[] = [silentSource];

    for (let n = COUNTDOWN_VOICE_FROM; n >= 1; n--) {
      const at = boundary - n;
      if (at <= ctx.currentTime) continue;
      // Speech synthesis can't be scheduled ahead, so without voice clips the
      // hidden-tab countdown falls back to beeps.
      nodes.push(scheduleCount(n, at) ?? scheduleBeep(ctx, { freq: 440, duration: 0.15, gain: 0.5, at }));
    }
    nodes.push(scheduleBeep(ctx, { freq: 880, duration: 0.8, gain: 0.8, at: boundary }));

    backgroundAudioRef.current = nodes;
  }, [scheduleCount]);

  const cancelBackgroundCues = useCallback(() => {
    if (!backgroundAudioRef.current) return;
    backgroundAudioRef.current.forEach((node) => {
      try { node.stop(); } catch {}
    });
    backgroundAudioRef.current = null;
  }, []);

  const requestWakeLock = useCallback(async () => {
    if (!('wakeLock' in navigator)) return;
    try {
      wakeLockRef.current = await navigator.wakeLock.request('screen');
    } catch {
      // Lock can be denied (e.g. low battery, no user gesture) — timer still runs fine without it.
    }
  }, []);

  const releaseWakeLock = useCallback(() => {
    wakeLockRef.current?.release().catch(() => {});
    wakeLockRef.current = null;
  }, []);

  const finishSession = useCallback(() => {
    if (hasLoggedRef.current || !workout) return;
    hasLoggedRef.current = true;
    setStatus('finished');
    cancelBackgroundCues();
    const sw = swRegistrationRef.current?.active;
    if (sw) sw.postMessage({ type: 'CANCEL_NOTIFICATION' });
    addCardioLogEntry({ type: 'hiit', hiitWorkoutName: workout.name });
    toast({ title: 'HIIT Session Complete!', description: `Nice work on "${workout.name}".` });
  }, [workout, addCardioLogEntry, toast, cancelBackgroundCues]);

  const startSession = async () => {
    if (segments.length === 0) return;
    if ('Notification' in window && Notification.permission === 'default') {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
    }
    primeVoice();
    sessionStartRef.current = Date.now();
    setCurrentIndex(0);
    setRemainingSeconds(segments[0].seconds);
    setStatus('running');
  };

  // Absolute-clock ticking: recomputed from sessionStartRef each tick, so backgrounding
  // and JS timer throttling can't desync the displayed segment/remaining time.
  useEffect(() => {
    if (status !== 'running') return;
    const tick = () => {
      if (!sessionStartRef.current) return;
      const elapsed = Date.now() - sessionStartRef.current;
      if (elapsed >= totalDurationMs) {
        finishSession();
        return;
      }
      let idx = 0;
      while (idx < segments.length - 1 && cumulativeMs[idx + 1] <= elapsed) idx++;
      setCurrentIndex(idx);
      setRemainingSeconds(Math.max(0, Math.ceil((cumulativeMs[idx + 1] - elapsed) / 1000)));
    };
    tick();
    const interval = setInterval(tick, 500);
    return () => clearInterval(interval);
  }, [status, segments, cumulativeMs, totalDurationMs, finishSession]);

  // Count the last few seconds of each segment out loud, then beep on the switch.
  const prevIndexRef = useRef(currentIndex);
  const lastCountedRef = useRef<string | null>(null);
  useEffect(() => {
    if (status !== 'running') return;

    if (prevIndexRef.current !== currentIndex) {
      playSound(880, 0.4);
      prevIndexRef.current = currentIndex;
    }

    if (remainingSeconds > 0 && remainingSeconds <= COUNTDOWN_VOICE_FROM) {
      // Keyed by segment so a second seen on two ticks isn't counted twice.
      const cue = currentIndex + ':' + remainingSeconds;
      if (lastCountedRef.current !== cue) {
        lastCountedRef.current = cue;
        if (!sayCount(remainingSeconds)) playSound(440, 0.15);
      }
    }
  }, [remainingSeconds, currentIndex, status, playSound, sayCount]);

  // Rests are when people pick up another app, so have the server announce the
  // end of each one. The phone may have suspended this page by then.
  useEffect(() => {
    const segment = segments[currentIndex];
    if (status !== 'running' || !sessionStartRef.current || segment.kind === 'work') return;
    const next = segments[currentIndex + 1];
    scheduleAlert({
      endsAt: sessionStartRef.current + cumulativeMs[currentIndex + 1],
      title: 'Rest Over!',
      body: next ? `Next: ${next.label}`.slice(0, 200) : 'Time to get back to it.',
    });
    return cancelAlert;
  }, [status, currentIndex, segments, cumulativeMs, scheduleAlert, cancelAlert]);

  // The Wake Lock is held only while visible (the browser auto-releases it when the
  // tab/screen is hidden), so re-request it whenever the session resumes visibility.
  useEffect(() => {
    if (status !== 'running') {
      releaseWakeLock();
      return;
    }
    requestWakeLock();
    return () => releaseWakeLock();
  }, [status, requestWakeLock, releaseWakeLock]);

  useEffect(() => {
    const handleVisibilityChange = () => {
      const sw = swRegistrationRef.current?.active;
      if (status !== 'running' || !sessionStartRef.current) return;

      if (document.visibilityState === 'hidden') {
        const nextBoundaryAbs = sessionStartRef.current + cumulativeMs[currentIndex + 1];
        const remaining = nextBoundaryAbs - Date.now();
        if (remaining > 0) {
          scheduleBackgroundCues(remaining);
          if (sw && Notification.permission === 'granted' && !isAlertScheduled()) {
            const nextSegment = segments[currentIndex + 1];
            sw.postMessage({
              type: 'SCHEDULE_NOTIFICATION',
              endsAt: nextBoundaryAbs,
              title: nextSegment ? `Next: ${nextSegment.label}` : 'HIIT Session Complete!',
              body: nextSegment ? `${segmentKindLabel(nextSegment.kind)} — ${nextSegment.seconds}s` : 'Great job — session finished.',
            });
          }
        }
      } else {
        cancelBackgroundCues();
        if (sw) sw.postMessage({ type: 'CANCEL_NOTIFICATION' });
        requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', handleVisibilityChange);
    return () => document.removeEventListener('visibilitychange', handleVisibilityChange);
  }, [status, currentIndex, segments, cumulativeMs, scheduleBackgroundCues, cancelBackgroundCues, requestWakeLock, isAlertScheduled]);

  const skipSegment = () => {
    if (!sessionStartRef.current) return;
    const targetElapsed = cumulativeMs[currentIndex + 1];
    sessionStartRef.current = Date.now() - targetElapsed;
  };

  const formatTime = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins}:${secs < 10 ? '0' : ''}${secs}`;
  };

  if (!workout) {
    return (
      <div className="p-4 md:p-6 space-y-4">
        <Button asChild variant="ghost">
          <Link href="/cardio">
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to Cardio
          </Link>
        </Button>
        <p className="text-muted-foreground">This HIIT workout could not be found.</p>
      </div>
    );
  }

  if (status === 'finished') {
    return (
      <div className="p-4 md:p-6 flex flex-col items-center justify-center gap-6 text-center min-h-[60vh]">
        <CelebrationCheck size={96} />
        <h1 className="text-3xl font-bold tracking-tighter">Session Complete!</h1>
        <p className="text-muted-foreground">
          "{workout.name}" has been logged to your cardio history.
        </p>
        <Button asChild size="lg">
          <Link href="/cardio">Back to Cardio</Link>
        </Button>
      </div>
    );
  }

  if (status === 'ready') {
    return (
      <div className="p-4 md:p-6 space-y-6">
        <Button asChild variant="ghost" className="mb-2">
          <Link href="/cardio">
            <ArrowLeft className="mr-2 h-4 w-4" /> Back to Cardio
          </Link>
        </Button>
        <h1 className="text-3xl font-bold tracking-tighter">{workout.name}</h1>

        <InstallForAlertsHint />

        {notifPermission === 'default' && (
          <div className="flex items-center gap-2 rounded-lg border border-primary/30 bg-primary/5 px-4 py-3 text-sm">
            <Bell className="h-4 w-4 shrink-0 text-primary" />
            <span>You'll be prompted to enable notifications so interval alerts still fire in the background.</span>
          </div>
        )}

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center">
              <Flame className="mr-2 text-orange-500 dark:text-orange-400" />
              {workout.rounds} rounds
            </CardTitle>
            <CardDescription>
              Total time: {formatTime(Math.round(totalDurationMs / 1000))}
              {workout.rounds > 1 &&
                ` · ${workout.restBetweenRoundsSeconds ?? 30}s rest between rounds`}
            </CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            {workout.intervals.map((interval, i) => (
              <div key={i} className="flex justify-between items-center rounded-md p-2 bg-muted/50 text-sm">
                <div className="flex items-center gap-1">
                  <span className="font-medium">{interval.name}</span>
                  <Button
                    variant="ghost"
                    size="icon"
                    className="h-6 w-6"
                    onClick={() => setExplainingExercise(interval.name)}
                    title="What is this exercise?"
                  >
                    <Info className="h-3.5 w-3.5 text-muted-foreground" />
                    <span className="sr-only">Explain {interval.name}</span>
                  </Button>
                </div>
                <span className="text-muted-foreground">
                  {interval.workSeconds}s work / {interval.restSeconds}s rest
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        <Button size="lg" className="w-full" onClick={startSession}>
          Start Session
        </Button>

        <CountdownVoiceCard />

        <ExerciseExplanationDialog
          exerciseName={explainingExercise}
          onOpenChange={(open) => !open && setExplainingExercise(null)}
        />
      </div>
    );
  }

  const currentSegment = segments[currentIndex];
  const nextSegment = segments[currentIndex + 1];

  return (
    <>
      <div className="p-4 md:p-6">
        <p className="text-muted-foreground">Session in progress…</p>
      </div>
      {createPortal(
        <div className="fixed inset-0 z-[100] bg-background/95 backdrop-blur-sm flex flex-col items-center justify-center gap-6 p-8">
          <p className="text-muted-foreground text-sm uppercase tracking-widest">
            Round {currentSegment.roundNumber} of {workout.rounds} · {segmentKindLabel(currentSegment.kind)}
          </p>
          <p className="text-xl font-semibold text-center">{currentSegment.label}</p>
          <ProgressRing
            value={remainingSeconds}
            max={currentSegment.seconds}
            size={280}
            strokeWidth={14}
            drawDirection="ccw"
          >
            <span className="font-mono text-7xl font-bold text-accent tabular-nums">
              {formatTime(remainingSeconds)}
            </span>
          </ProgressRing>
          {nextSegment && (
            <p className="text-muted-foreground text-sm">
              Up next: {nextSegment.label} ({segmentKindLabel(nextSegment.kind)})
            </p>
          )}
          <div className="flex gap-3 mt-4">
            <Button variant="outline" size="lg" className="text-lg px-8" onClick={skipSegment}>
              <SkipForward className="mr-2 h-5 w-5" /> Skip
            </Button>
            <Button variant="secondary" size="lg" className="text-lg px-8" onClick={finishSession}>
              Finish Early
            </Button>
          </div>
        </div>,
        document.body
      )}
    </>
  );
}
