'use client';

import { AppContext } from '@/contexts/AppContext';
import { useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import Link from 'next/link';
import { Button } from './ui/button';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from './ui/alert-dialog';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from './ui/card';
import { ArrowLeft, Bell, Check, Flame, Info, Pause, Play, RotateCcw, SkipForward } from 'lucide-react';
import { useToast } from '@/hooks/use-toast';
import { useTimerAlert } from '@/hooks/use-timer-alert';
import { InstallForAlertsHint } from './InstallForAlertsHint';
import { clearHiitProgress, loadHiitProgress, saveHiitProgress } from '@/lib/hiit-progress';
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
  /** Set for an exercise done for reps. It takes no time on the clock, which waits there for a tap. */
  reps?: number;
};

const segmentKindLabel = (kind: Segment['kind']) =>
  kind === 'work' ? 'Work' : kind === 'roundRest' ? 'Round Break' : 'Rest';

const segmentAmount = (segment: Segment) =>
  segment.reps !== undefined ? `${segment.reps} reps` : `${segment.seconds}s`;

/** Only used to estimate how long a workout with reps takes. */
const SECONDS_PER_REP = 3;

/** Going back this soon after a segment starts means the user wants the one before it. */
const BACK_TO_PREVIOUS_MS = 3000;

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
        list.push(
          interval.reps !== undefined
            ? { kind: 'work', label: interval.name, seconds: 0, roundNumber: round, reps: interval.reps }
            : { kind: 'work', label: interval.name, seconds: interval.workSeconds, roundNumber: round }
        );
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
  const totalReps = segments.reduce((sum, s) => sum + (s.reps ?? 0), 0);

  const [status, setStatus] = useState<'ready' | 'running' | 'paused' | 'finished'>('ready');
  const [currentIndex, setCurrentIndex] = useState(0);
  const [remainingSeconds, setRemainingSeconds] = useState(0);
  const [explainingExercise, setExplainingExercise] = useState<string | null>(null);
  const [isConfirmingFinish, setIsConfirmingFinish] = useState(false);
  const resumeAfterConfirmRef = useRef(false);
  // Where a saved session was interrupted, if there is one to continue.
  const [savedIndex, setSavedIndex] = useState<number | null>(null);
  // Bumped when the clock is moved by hand, so anything timed off it is redone.
  const [seekCount, setSeekCount] = useState(0);
  // When the session would have started had it run without pauses or jumps.
  const sessionStartRef = useRef<number | null>(null);
  const pausedElapsedRef = useRef(0);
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
    clearHiitProgress(workoutId);
    cancelBackgroundCues();
    const sw = swRegistrationRef.current?.active;
    if (sw) sw.postMessage({ type: 'CANCEL_NOTIFICATION' });
    addCardioLogEntry({ type: 'hiit', hiitWorkoutName: workout.name });
    toast({ title: 'HIIT Session Complete!', description: `Nice work on "${workout.name}".` });
  }, [workout, workoutId, addCardioLogEntry, toast, cancelBackgroundCues]);

  const startSession = async (fromIndex = 0) => {
    if (segments.length === 0) return;
    if ('Notification' in window && Notification.permission === 'default') {
      const result = await Notification.requestPermission();
      setNotifPermission(result);
    }
    primeVoice();
    sessionStartRef.current = Date.now() - cumulativeMs[fromIndex];
    prevIndexRef.current = fromIndex;
    setCurrentIndex(fromIndex);
    setRemainingSeconds(segments[fromIndex].seconds);
    setStatus('running');
  };

  const pauseSession = () => {
    if (!sessionStartRef.current) return;
    pausedElapsedRef.current =
      segments[currentIndex].reps !== undefined
        ? cumulativeMs[currentIndex]
        : Math.min(Date.now() - sessionStartRef.current, totalDurationMs);
    setStatus('paused');
  };

  const resumeSession = () => {
    // Phones can suspend audio during a long pause; only a tap can restart it.
    audioContextRef.current?.resume().catch(() => {});
    sessionStartRef.current = Date.now() - pausedElapsedRef.current;
    setStatus('running');
  };

  // The clock stops while the question is open, so saying no loses no time.
  const askToFinish = () => {
    resumeAfterConfirmRef.current = status === 'running';
    if (status === 'running') pauseSession();
    setIsConfirmingFinish(true);
  };

  const keepGoing = () => {
    setIsConfirmingFinish(false);
    if (resumeAfterConfirmRef.current) resumeSession();
  };

  /** Moves the clock to the start of a segment, staying paused if paused. */
  const goToSegment = (index: number) => {
    if (index >= segments.length) {
      finishSession();
      return;
    }
    pausedElapsedRef.current = cumulativeMs[index];
    sessionStartRef.current = Date.now() - cumulativeMs[index];
    lastCountedRef.current = null;
    setCurrentIndex(index);
    setRemainingSeconds(segments[index].seconds);
    setSeekCount((count) => count + 1);
  };

  const completeReps = () => {
    // Phones can suspend audio during a long set; only a tap can restart it.
    audioContextRef.current?.resume().catch(() => {});
    if (currentIndex + 1 < segments.length) setStatus('running');
    goToSegment(currentIndex + 1);
  };

  const goBack = () => {
    if (!sessionStartRef.current) return;
    const elapsed =
      status === 'paused' ? pausedElapsedRef.current : Date.now() - sessionStartRef.current;
    // Reps have no clock to restart, so going back always means the one before.
    const justStarted =
      segments[currentIndex].reps !== undefined ||
      elapsed - cumulativeMs[currentIndex] < BACK_TO_PREVIOUS_MS;
    goToSegment(justStarted ? Math.max(0, currentIndex - 1) : currentIndex);
  };

  // Remember the current segment so the session survives the app being closed.
  useEffect(() => {
    if (status === 'running' || status === 'paused') {
      saveHiitProgress(workoutId, segments, currentIndex);
    }
  }, [status, workoutId, segments, currentIndex]);

  useEffect(() => {
    if (status === 'ready') setSavedIndex(loadHiitProgress(workoutId, segments));
  }, [status, workoutId, segments]);

  // Absolute-clock ticking: recomputed from sessionStartRef each tick, so backgrounding
  // and JS timer throttling can't desync the displayed segment/remaining time.
  useEffect(() => {
    if (status !== 'running') return;
    const tick = () => {
      if (!sessionStartRef.current) return;
      const elapsed = Date.now() - sessionStartRef.current;
      let idx = currentIndex;
      while (idx < segments.length && segments[idx].reps === undefined && cumulativeMs[idx + 1] <= elapsed) idx++;
      if (idx >= segments.length) {
        finishSession();
        return;
      }
      setCurrentIndex(idx);
      setRemainingSeconds(
        segments[idx].reps !== undefined
          ? 0
          : Math.max(0, Math.ceil((cumulativeMs[idx + 1] - elapsed) / 1000))
      );
    };
    tick();
    const interval = setInterval(tick, 500);
    return () => clearInterval(interval);
  }, [status, currentIndex, segments, cumulativeMs, finishSession]);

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
      body: next
        ? `Next: ${next.label}${next.reps !== undefined ? `, ${segmentAmount(next)}` : ''}`.slice(0, 200)
        : 'Time to get back to it.',
    });
    return cancelAlert;
  }, [status, currentIndex, seekCount, segments, cumulativeMs, scheduleAlert, cancelAlert]);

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
        // Reps wait for a tap, so nothing is due while away.
        if (segments[currentIndex].reps !== undefined) return;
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
              body: nextSegment ? `${segmentKindLabel(nextSegment.kind)} — ${segmentAmount(nextSegment)}` : 'Great job — session finished.',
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
              {totalReps > 0
                ? `About ${Math.max(1, Math.round((totalDurationMs / 1000 + totalReps * SECONDS_PER_REP) / 60))} min`
                : `Total time: ${formatTime(Math.round(totalDurationMs / 1000))}`}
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
                  {interval.reps !== undefined ? `${interval.reps} reps` : `${interval.workSeconds}s work`} /{' '}
                  {interval.restSeconds}s rest
                </span>
              </div>
            ))}
          </CardContent>
        </Card>

        {savedIndex !== null && (
          <Button size="lg" className="w-full h-auto py-3 flex-col gap-0.5" onClick={() => startSession(savedIndex)}>
            <span>Continue Session</span>
            <span className="text-sm font-normal opacity-90 whitespace-normal">
              From Round {segments[savedIndex].roundNumber}, {segments[savedIndex].label}
            </span>
          </Button>
        )}

        <Button
          size="lg"
          variant={savedIndex !== null ? 'outline' : 'default'}
          className="w-full"
          onClick={() => startSession()}
        >
          {savedIndex !== null ? 'Start Over' : 'Start Session'}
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
  const isReps = currentSegment.reps !== undefined;
  const isPaused = status === 'paused' && !isReps;

  return (
    <>
      <div className="p-4 md:p-6">
        <p className="text-muted-foreground">Session in progress…</p>
      </div>
      {createPortal(
        <div className="fixed inset-0 z-[100] bg-background/95 backdrop-blur-sm flex flex-col items-center justify-center gap-6 p-8">
          <p className="text-muted-foreground text-sm uppercase tracking-widest">
            {isPaused ? 'Paused' : `Round ${currentSegment.roundNumber} of ${workout.rounds} · ${segmentKindLabel(currentSegment.kind)}`}
          </p>
          <p className="text-xl font-semibold text-center">{currentSegment.label}</p>
          <ProgressRing
            value={isReps ? 1 : remainingSeconds}
            max={isReps ? 1 : currentSegment.seconds}
            size={280}
            strokeWidth={14}
            drawDirection="ccw"
          >
            <div className="flex flex-col items-center">
              <span className="font-mono text-7xl font-bold text-accent tabular-nums">
                {isReps ? currentSegment.reps : formatTime(remainingSeconds)}
              </span>
              {isReps && <span className="text-lg text-muted-foreground">reps</span>}
            </div>
          </ProgressRing>
          {nextSegment && (
            <p className="text-muted-foreground text-sm">
              Up next: {nextSegment.label} (
              {nextSegment.reps !== undefined ? segmentAmount(nextSegment) : segmentKindLabel(nextSegment.kind)})
            </p>
          )}
          <div className="flex items-center gap-6 mt-4">
            <Button variant="outline" size="icon" className="h-14 w-14 rounded-full" onClick={goBack}>
              <RotateCcw className="!h-6 !w-6" />
              <span className="sr-only">
                {isReps
                  ? 'Go back to the previous interval'
                  : 'Restart this interval, or tap twice for the previous one'}
              </span>
            </Button>
            {isReps ? (
              <Button className="h-20 rounded-full px-10 text-xl" onClick={completeReps}>
                <Check className="mr-1 !h-7 !w-7" /> Done
              </Button>
            ) : (
              <>
                <Button
                  size="icon"
                  className="h-20 w-20 rounded-full"
                  onClick={isPaused ? resumeSession : pauseSession}
                >
                  {isPaused ? <Play className="!h-9 !w-9" /> : <Pause className="!h-9 !w-9" />}
                  <span className="sr-only">{isPaused ? 'Resume' : 'Pause'}</span>
                </Button>
                <Button
                  variant="outline"
                  size="icon"
                  className="h-14 w-14 rounded-full"
                  onClick={() => goToSegment(currentIndex + 1)}
                >
                  <SkipForward className="!h-6 !w-6" />
                  <span className="sr-only">Skip to the next interval</span>
                </Button>
              </>
            )}
          </div>
          <Button variant="ghost" className="text-muted-foreground" onClick={askToFinish}>
            Finish Early
          </Button>
        </div>,
        document.body
      )}
      <AlertDialog open={isConfirmingFinish} onOpenChange={(open) => !open && keepGoing()}>
        {/* Above the full-screen timer, which is at z-[100] */}
        <AlertDialogContent className="z-[110] w-[calc(100%-2rem)] rounded-lg">
          <AlertDialogHeader>
            <AlertDialogTitle>Finish early?</AlertDialogTitle>
            <AlertDialogDescription>
              This ends the session and logs it to your cardio history. You won't be able to continue it.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Keep Going</AlertDialogCancel>
            {/* preventDefault: closing the dialog would count as "keep going" */}
            <AlertDialogAction
              onClick={(e) => {
                e.preventDefault();
                finishSession();
              }}
            >
              Finish Session
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
