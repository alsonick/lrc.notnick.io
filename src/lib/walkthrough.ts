/**
 * The guided walkthrough: an example song taken from the editor, through the
 * synchronizer, to a downloaded .srt. Like the lyrics, it lives in memory
 * only, so a reload ends it.
 *
 * Each step is shown by a hint next to the control it is about (see
 * `components/walkthrough`). The components move it on as the visitor does
 * what it asks, through `completeWalkthroughStep`, which does nothing unless
 * the walkthrough is on that very step.
 */

import { useSyncExternalStore } from "react";

import {
  restoreEditorSnapshot,
  setAudioFile,
  setLyricsText,
  setOriginalCase,
  takeEditorSnapshot,
  type EditorSnapshot,
} from "@/lib/lyrics-store";

export const WALKTHROUGH_STEPS = [
  "welcome",
  "lyrics",
  "strip-sections",
  "strip-parentheses",
  "synchronize",
  "start",
  "stamping",
  "done",
  "edit",
  "srt-intro",
  "download-srt",
  "finished",
] as const;

export type WalkthroughStep = (typeof WALKTHROUGH_STEPS)[number];

/** The steps counted in "3 of 10": not the welcome, and not the send-off. */
const COUNTED_STEPS = WALKTHROUGH_STEPS.slice(1, -1);
export const WALKTHROUGH_STEP_COUNT = COUNTED_STEPS.length;

/** Where a step sits in the count, from 1. The send-off counts as the last. */
export function walkthroughStepNumber(step: WalkthroughStep): number {
  if (step === "finished") return WALKTHROUGH_STEP_COUNT;
  return Math.max(1, COUNTED_STEPS.indexOf(step) + 1);
}

/** The page a step happens on. */
export function walkthroughStepPath(step: WalkthroughStep): "/" | "/sync" {
  return WALKTHROUGH_STEPS.indexOf(step) <= WALKTHROUGH_STEPS.indexOf("synchronize")
    ? "/"
    : "/sync";
}

/** The example song, served from `public/walkthrough`. */
export const EXAMPLE_SONG = {
  title: "Hell's Comin' with Me",
  artist: "Poor Man's Poison",
  /** The name it gets on this site, which every downloaded file takes after. */
  fileName: "Poor Man's Poison - Hell's Comin' with Me.m4a",
  length: "3:33",
  lyricsUrl: "/walkthrough/lyrics.txt",
  audioUrl: "/walkthrough/hells-comin-with-me.m4a",
};

/** How far along loading the example song is; null outside a walkthrough. */
export type ExampleSongState = "loading" | "ready" | "failed";

type Listener = () => void;
const listeners = new Set<Listener>();

let step: WalkthroughStep | null = null;
let song: ExampleSongState | null = null;
/** What the editor held before the example replaced it; null until then. */
let saved: EditorSnapshot | null = null;
/** Cancels the song's download when the walkthrough ends first. */
let download: AbortController | null = null;
/** How many hints are on screen for each step (see `registerWalkthroughHint`). */
const mountedHints = new Map<WalkthroughStep, number>();
/** The control the spotlight is on, if any. */
let spotlight: HTMLElement | null = null;

function emit() {
  for (const listener of listeners) listener();
}

function subscribe(listener: Listener) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

function setStep(next: WalkthroughStep | null) {
  if (next === step) return;
  step = next;
  emit();
}

export function useWalkthroughStep(): WalkthroughStep | null {
  return useSyncExternalStore(
    subscribe,
    () => step,
    () => null,
  );
}

export function useExampleSong(): ExampleSongState | null {
  return useSyncExternalStore(
    subscribe,
    () => song,
    () => null,
  );
}

/** Read outside React, by code that runs on events (the download log). */
export function isWalkthroughActive(): boolean {
  return step !== null;
}

/**
 * The lyrics the visitor had before the walkthrough, which are the ones that
 * matter if the page is closed. Null when no walkthrough has replaced them.
 */
export function useLyricsSetAside(): string | null {
  return useSyncExternalStore(
    subscribe,
    () => (step !== null && saved !== null ? saved.text : null),
    () => null,
  );
}

/** Opens the welcome dialog. Nothing changes until it is accepted. */
export function openWalkthrough() {
  if (step === null) setStep("welcome");
}

/**
 * Accepts the welcome: puts the editor's lyrics aside, loads the example's in
 * their place and starts downloading the song in the background. Changes
 * nothing if the lyrics can't be loaded, or the welcome was closed meanwhile.
 */
export async function beginWalkthrough(): Promise<
  "started" | "failed" | "cancelled"
> {
  if (step !== "welcome") return "cancelled";
  let lyrics: string;
  try {
    const response = await fetch(EXAMPLE_SONG.lyricsUrl);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    lyrics = (await response.text()).replace(/\r\n?/g, "\n").trim();
  } catch {
    return step === "welcome" ? "failed" : "cancelled";
  }
  if (step !== "welcome") return "cancelled";

  saved = takeEditorSnapshot();
  setLyricsText(lyrics);
  setOriginalCase(null);
  // The visitor's own song is put aside too, so the synchronizer never
  // starts with the wrong one while the example is still downloading.
  setAudioFile(null);
  song = "loading";
  step = "lyrics";
  emit();
  void loadExampleSong();
  return "started";
}

async function loadExampleSong() {
  download?.abort();
  const controller = new AbortController();
  download = controller;
  try {
    const response = await fetch(EXAMPLE_SONG.audioUrl, {
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const blob = await response.blob();
    if (controller.signal.aborted) return;
    setAudioFile(
      new File([blob], EXAMPLE_SONG.fileName, {
        type: blob.type || "audio/mp4",
      }),
    );
    song = "ready";
  } catch {
    if (controller.signal.aborted) return;
    song = "failed";
  }
  if (download === controller) download = null;
  emit();
}

/** Moves on from `from` to the step after it, if that's where things are. */
export function completeWalkthroughStep(from: WalkthroughStep) {
  if (step !== from) return;
  const next = WALKTHROUGH_STEPS[WALKTHROUGH_STEPS.indexOf(from) + 1];
  setStep(next ?? null);
}

/**
 * Goes back to `to` when the visitor undoes what one of the `from` steps
 * needed: closes the dialog it pointed into, say.
 */
export function rewindWalkthrough(
  from: readonly WalkthroughStep[],
  to: WalkthroughStep,
) {
  if (step !== null && from.includes(step)) setStep(to);
}

/**
 * Ends the walkthrough, finished or not: the example song and lyrics go, and
 * whatever the editor held before comes back.
 */
export function endWalkthrough() {
  if (step === null) return;
  download?.abort();
  download = null;
  if (saved) restoreEditorSnapshot(saved);
  saved = null;
  song = null;
  spotlight = null;
  step = null;
  emit();
}

/**
 * Marks a hint for `step` as on screen, so the walkthrough knows the visitor
 * can see where to go next. Returns the cleanup that takes the mark away.
 */
export function registerWalkthroughHint(at: WalkthroughStep) {
  mountedHints.set(at, (mountedHints.get(at) ?? 0) + 1);
  emit();
  return () => {
    const count = (mountedHints.get(at) ?? 1) - 1;
    if (count > 0) mountedHints.set(at, count);
    else mountedHints.delete(at);
    emit();
  };
}

/** Whether the current step has a hint on screen. */
export function useCurrentHintShown(): boolean {
  return useSyncExternalStore(
    subscribe,
    () => step !== null && mountedHints.has(step),
    () => false,
  );
}

/**
 * Puts the spotlight on a control. Returns the cleanup, which only clears it
 * if it is still on that control, so the next step's hint can take it over
 * without the dimming flickering off in between.
 */
export function shineSpotlight(element: HTMLElement) {
  spotlight = element;
  emit();
  return () => {
    if (spotlight !== element) return;
    spotlight = null;
    emit();
  };
}

export function useSpotlightTarget(): HTMLElement | null {
  return useSyncExternalStore(
    subscribe,
    () => spotlight,
    () => null,
  );
}
