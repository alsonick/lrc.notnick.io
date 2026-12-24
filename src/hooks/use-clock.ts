"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type RefObject,
  type SyntheticEvent,
} from "react";

/**
 * Time source for synchronization. With an audio URL it drives an `<audio>`
 * element; without one it is a plain stopwatch so lyrics can be synced to
 * music playing somewhere else. `volume` (0 to 1) only applies to audio.
 */
export type Clock = {
  /**
   * Last known position in seconds. Updated when playback pauses, ends or
   * seeks, not every frame. Use `useClockTime` for a live value.
   */
  position: number;
  isPlaying: boolean;
  duration: number | null;
  /** Audio metadata loaded (always true in stopwatch mode). */
  ready: boolean;
  error: string | null;
  usingAudio: boolean;
  /** Exact current position, safe to call from event handlers. */
  now: () => number;
  /** Whether the audio has played to its end. Never, for the stopwatch. */
  hasEnded: () => boolean;
  play: () => Promise<void>;
  pause: () => void;
  seek: (seconds: number) => void;
  audioProps: {
    ref: RefObject<HTMLAudioElement | null>;
    onPlay: () => void;
    onPause: () => void;
    onEnded: () => void;
    onSeeked: () => void;
    onTimeUpdate: () => void;
    onLoadedMetadata: (event: SyntheticEvent<HTMLAudioElement>) => void;
    onError: () => void;
  };
};

const UNPLAYABLE =
  "Your browser can't play this audio file. Try an MP3, or sync with the stopwatch instead.";

/**
 * `length` is the song's exact length in seconds, measured by decoding it,
 * when known. Playback stops there even if the browser thinks the file runs
 * longer, which Safari can for some files, playing on in silence.
 */
export function useClock(
  audioUrl: string | null,
  volume = 1,
  length: number | null = null,
): Clock {
  const usingAudio = audioUrl !== null;
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const stopwatch = useRef<{ base: number; startedAt: number | null }>({
    base: 0,
    startedAt: null,
  });

  const [isPlaying, setIsPlaying] = useState(false);
  const [position, setPosition] = useState(0);
  const [duration, setDuration] = useState<number | null>(null);
  const [ready, setReady] = useState(!usingAudio);
  const [error, setError] = useState<string | null>(null);

  /** Where the song ends: its measured length, or what the browser says. */
  const end = length ?? duration;
  const endRef = useRef(end);
  useEffect(() => {
    endRef.current = end;
  }, [end]);

  // The <audio> element owns its volume, so mirror the current value onto it.
  useEffect(() => {
    const element = audioRef.current;
    if (element) element.volume = Math.min(1, Math.max(0, volume));
  }, [volume]);

  // A song loaded before this page opened can be read (or fail) before React
  // is listening for it, and the event never comes again. Catch up on it, or
  // START would stay off for good.
  useEffect(() => {
    const element = audioRef.current;
    if (!element) return;
    if (element.error) {
      setError(UNPLAYABLE);
    } else if (element.readyState >= HTMLMediaElement.HAVE_METADATA) {
      setDuration(element.duration);
      setReady(true);
    }
  }, [audioUrl]);

  /** Whether the audio has reached the end of the song. */
  const isAtEnd = useCallback((element: HTMLAudioElement) => {
    const last = endRef.current;
    return (
      element.ended ||
      (last !== null && Number.isFinite(last) && element.currentTime >= last)
    );
  }, []);

  const now = useCallback((): number => {
    if (usingAudio) {
      const time = audioRef.current?.currentTime ?? 0;
      const last = endRef.current;
      // Never past the end, however long the browser lets it run on.
      return last !== null && Number.isFinite(last) ? Math.min(time, last) : time;
    }
    const { base, startedAt } = stopwatch.current;
    return startedAt === null
      ? base
      : base + (performance.now() - startedAt) / 1000;
  }, [usingAudio]);

  const hasEnded = useCallback(() => {
    const element = audioRef.current;
    return usingAudio && element !== null && isAtEnd(element);
  }, [isAtEnd, usingAudio]);

  const play = useCallback(async () => {
    if (usingAudio) {
      const element = audioRef.current;
      if (!element) return;
      // A finished song starts again from the top, as it would had the
      // browser ended it itself.
      if (isAtEnd(element)) element.currentTime = 0;
      try {
        await element.play();
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Playback failed.");
      }
      return;
    }
    if (stopwatch.current.startedAt === null) {
      stopwatch.current.startedAt = performance.now();
    }
    setIsPlaying(true);
  }, [isAtEnd, usingAudio]);

  const pause = useCallback(() => {
    if (usingAudio) {
      audioRef.current?.pause();
      return;
    }
    const watch = stopwatch.current;
    if (watch.startedAt !== null) {
      watch.base += (performance.now() - watch.startedAt) / 1000;
      watch.startedAt = null;
    }
    setIsPlaying(false);
    setPosition(watch.base);
  }, [usingAudio]);

  const seek = useCallback(
    (seconds: number) => {
      const target = Math.max(0, seconds);
      if (usingAudio) {
        const element = audioRef.current;
        if (!element) return;
        element.currentTime = Number.isFinite(element.duration)
          ? Math.min(target, element.duration)
          : target;
        setPosition(element.currentTime);
        return;
      }
      const watch = stopwatch.current;
      watch.base = target;
      if (watch.startedAt !== null) watch.startedAt = performance.now();
      setPosition(target);
    },
    [usingAudio],
  );

  const audioProps: Clock["audioProps"] = {
    ref: audioRef,
    onPlay: () => {
      setError(null);
      setIsPlaying(true);
    },
    onPause: () => {
      setIsPlaying(false);
      setPosition(now());
    },
    onEnded: () => {
      setIsPlaying(false);
      setPosition(now());
    },
    onSeeked: () => setPosition(now()),
    // Stops at the song's end, where the browser would carry on.
    onTimeUpdate: () => {
      const element = audioRef.current;
      if (element && !element.paused && !element.ended && isAtEnd(element)) {
        element.pause();
      }
    },
    onLoadedMetadata: (event) => {
      setDuration(event.currentTarget.duration);
      setReady(true);
    },
    onError: () => {
      setReady(false);
      setError(UNPLAYABLE);
    },
  };

  return {
    position,
    isPlaying,
    duration,
    ready,
    error,
    usingAudio,
    now,
    hasEnded,
    play,
    pause,
    seek,
    audioProps,
  };
}

/**
 * Live position that refreshes every animation frame while the clock runs.
 * Keep it in a small leaf component so the rest of the page does not
 * re-render 60 times a second.
 */
export function useClockTime(
  clock: Pick<Clock, "isPlaying" | "now" | "position">,
): number {
  const { isPlaying, now, position } = clock;
  const [live, setLive] = useState(position);

  useEffect(() => {
    if (!isPlaying) return;
    let frame = requestAnimationFrame(function tick() {
      setLive(now());
      frame = requestAnimationFrame(tick);
    });
    return () => cancelAnimationFrame(frame);
  }, [isPlaying, now]);

  return isPlaying ? live : position;
}
