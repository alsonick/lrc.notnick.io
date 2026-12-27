"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type ReactNode,
} from "react";
import {
  AlertTriangle,
  Check,
  ChevronRight,
  Download,
  Edit3,
  Eye,
  Loader,
  Music,
  Pause,
  Play,
  RotateCcw,
} from "react-feather";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { ExportPanel } from "@/components/export/export-panel";
import { FinishDialog } from "@/components/export/finish-dialog";
import { Key, Keycap } from "@/components/keycap";
import { LyricRow, type LineState } from "@/components/sync/lyric-row";
import { PreviewDialog } from "@/components/sync/preview-dialog";
import { ToolbarButton } from "@/components/sync/toolbar-button";
import { ToolbarSwitch } from "@/components/sync/toolbar-switch";
import { VolumeControl } from "@/components/sync/volume-control";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  useFinishWalkthrough,
  WalkthroughHint,
} from "@/components/walkthrough/walkthrough-hint";
import { useClock, useClockTime, type Clock } from "@/hooks/use-clock";
import { usePersistedState } from "@/hooks/use-persisted-state";
import { beep } from "@/lib/beep";
import { UNDO_TOAST_MS } from "@/lib/constants";
import { downloadTextFile, stripExtension } from "@/lib/file";
import {
  buildLrcFile,
  clearStamps,
  expandRepeats,
  findEndStamp,
  formatClock,
  isLyric,
  parseLyrics,
  serializeLyrics,
  setEndStamp,
  trimBlankEdges,
  type LyricLine,
} from "@/lib/lrc";
import type { AudioSource } from "@/lib/lyrics-store";
import { reportDownload } from "@/lib/report-download";
import { REWIND_SECONDS, rewindPoint } from "@/lib/rewind";
import { LAST_CUE_SECONDS } from "@/lib/srt";
import { areShortcutsEnabled, subscribeToSettings } from "@/lib/settings";
import { cn } from "@/lib/utils";
import {
  completeWalkthroughStep,
  rewindWalkthrough,
  useExampleSong,
  useWalkthroughStep,
} from "@/lib/walkthrough";

const ANTICIPATION_OPTIONS = [0, 0.25, 0.5, 0.75, 1, 1.5, 2, 3].map((s) => ({
  value: String(s),
  label: `${s}s`,
}));
const COUNTDOWN_OPTIONS = [0, 3, 5, 10].map((s) => ({
  value: String(s),
  label: `${s}s`,
}));

/** Green highlight for the button that finishes the job once every line is stamped. */
const READY_CLASS =
  "border-primary/60 bg-primary/20 text-primary hover:border-primary hover:bg-primary/30 hover:text-primary dark:border-primary/60 dark:bg-primary/20 dark:hover:border-primary dark:hover:bg-primary/30";

const SELECT_TRIGGER_CLASS =
  "min-h-10 w-[4.25rem] rounded-r-none border-neutral-300 bg-white text-neutral-900 hover:bg-neutral-100 dark:border-neutral-700 dark:bg-neutral-800 dark:text-neutral-100 dark:hover:bg-neutral-700";

/** The keycap under the synchronizer that each shortcut key lights up. */
const SHORTCUT_KEYCAPS: Partial<Record<string, string>> = {
  Enter: "Enter",
  " ": "Space",
  Backspace: "Backspace",
  p: "P",
  P: "P",
};

type Props = {
  lines: LyricLine[];
  onLinesChange: (next: LyricLine[]) => void;
  audio: AudioSource | null;
  onPickAudio: () => void;
  /** Goes back to the stopwatch, for a file the browser can't play. */
  onRemoveAudio: () => void;
  onEditor: () => void;
};

/**
 * One synchronization session bound to a single audio source. The parent
 * remounts it (via `key`) whenever the audio file changes so the clock and
 * countdown start fresh while the lyrics keep their stamps.
 */
export function SyncSession({
  lines,
  onLinesChange,
  audio,
  onPickAudio,
  onRemoveAudio,
  onEditor,
}: Props) {
  const [volume, setVolume] = usePersistedState<number>(
    "lrc.notnick.io:volume",
    1,
  );
  const clock = useClock(
    audio?.url ?? null,
    volume,
    audio?.duration ?? null,
  );
  const { isPlaying, now, hasEnded, play, pause, seek } = clock;
  const [anticipation, setAnticipation] = usePersistedState<number>(
    "lrc.notnick.io:anticipation",
    0,
  );
  const [countdownSeconds, setCountdownSeconds] = usePersistedState<number>(
    "lrc.notnick.io:countdown",
    0,
  );
  /** Whether Done ends the last line, rather than leaving it to the end of the song. */
  const [endOnDone, setEndOnDone] = usePersistedState<boolean>(
    "lrc.notnick.io:end-on-done",
    false,
  );
  const [countdown, setCountdown] = useState<number | null>(null);
  const [resetOpen, setResetOpen] = useState(false);
  /** The question Done asks: edit and convert, or download as it is. */
  const [finishOpen, setFinishOpen] = useState(false);
  const [exportOpen, setExportOpen] = useState(false);
  const [previewOpen, setPreviewOpen] = useState(false);
  /** Next Line / Done, where focus returns once the export panel closes. */
  const nextButtonRef = useRef<HTMLButtonElement>(null);
  const startButtonRef = useRef<HTMLButtonElement>(null);
  const previewButtonRef = useRef<HTMLButtonElement>(null);
  /** Off when someone has switched the single-key shortcuts off in Settings. */
  const shortcuts = useSyncExternalStore(
    subscribeToSettings,
    areShortcutsEnabled,
    () => true,
  );
  /** Index of the line whose text is being edited inline, if any. */
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  /** Keycaps whose key is held down right now. */
  const [pressedKeycaps, setPressedKeycaps] = useState<ReadonlySet<string>>(
    () => new Set(),
  );
  const listRef = useRef<HTMLDivElement>(null);
  const toolbarRef = useRef<HTMLDivElement>(null);
  const walkthrough = useWalkthroughStep();
  const finishWalkthrough = useFinishWalkthrough();
  /**
   * The walkthrough's song is still downloading. START waits for it, or the
   * stopwatch would start, only to be replaced when the song arrives.
   */
  const exampleSong = useExampleSong();
  const waitingForSong = exampleSong === "loading";

  /**
   * Indices of lines that actually get a timestamp. Blank lines and metadata
   * such as `[ar: Artist]` are skipped.
   */
  const syncable = useMemo(
    () => lines.flatMap((line, index) => (isLyric(line) ? [index] : [])),
    [lines],
  );
  const position = useMemo(() => {
    const map = new Map<number, number>();
    syncable.forEach((lineIndex, pos) => map.set(lineIndex, pos));
    return map;
  }, [syncable]);
  /** Number of leading syncable lines that already have a timestamp. */
  const cursor = useMemo(() => {
    let count = 0;
    while (count < syncable.length && lines[syncable[count]].time !== null) {
      count += 1;
    }
    return count;
  }, [lines, syncable]);

  /** The stamp ending the last line, if Done (or the file) gave it one; -1 if not. */
  const endIndex = useMemo(() => findEndStamp(lines), [lines]);

  const done = cursor >= syncable.length;
  const currentLine = cursor > 0 ? syncable[cursor - 1] : null;
  const hasProgress = cursor > 0;
  const started = hasProgress || clock.position > 0;
  const showDots = !isPlaying && countdown === null;

  // Keep the current line centred in the list without scrolling the page.
  useEffect(() => {
    const list = listRef.current;
    const row = list?.querySelector<HTMLElement>(
      `[data-line="${currentLine}"]`,
    );
    if (currentLine === null || !list || !row) return;
    const offset =
      row.getBoundingClientRect().top -
      list.getBoundingClientRect().top +
      list.scrollTop;
    const top = offset - list.clientHeight / 2 + row.offsetHeight / 2;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    list.scrollTo({ top: Math.max(0, top), behavior: calm ? "auto" : "smooth" });
  }, [currentLine]);

  // Once the song is playing, the next thing to press is Next Line. If START
  // is what set it going, focus moves there, so Enter and Space carry on
  // from the keyboard and a screen reader says what comes next.
  useEffect(() => {
    if (isPlaying && document.activeElement === startButtonRef.current) {
      nextButtonRef.current?.focus({ preventScroll: true });
    }
  }, [isPlaying]);

  /** Name for every file saved from this session, taken from the audio. */
  const fileBase = stripExtension(audio?.name ?? "lyrics") || "lyrics";

  /**
   * The song for the export panel and the download log. With audio loaded,
   * the last subtitle runs to its end; the player's own figure stands in
   * until the exact length is measured.
   */
  const song = useMemo(
    () =>
      audio && {
        name: audio.name,
        duration: audio.duration ?? clock.duration,
      },
    [audio, clock.duration],
  );

  /** Downloads the given lines as an .lrc file and returns the file name. */
  const saveLines = useCallback(
    (target: LyricLine[]) => {
      const filename = `${fileBase}.lrc`;
      downloadTextFile(filename, buildLrcFile(target));
      reportDownload({
        format: "lrc",
        filename,
        lines: target.filter(isLyric).length,
        source: "sync",
        audio: song,
      });
      return filename;
    },
    [fileBase, song],
  );

  /** Stops the clock and asks what to do with the finished file. */
  const finish = useCallback(() => {
    pause();
    setFinishOpen(true);
    completeWalkthroughStep("done");
  }, [pause]);

  /**
   * With End on Done, the last line ends where Done is pressed, moved earlier
   * by the anticipation like every other stamp. Once the song is over it
   * lasts until the end instead. A press from before the last line started
   * (the song was played again from the top, say) leaves things as they are.
   */
  const endLastLine = useCallback(() => {
    const last = lines[syncable[syncable.length - 1]]?.time ?? null;
    if (last === null) return;
    let end: number | null = null;
    if (!hasEnded()) {
      end = now() - anticipation;
      // In hundredths, as the file has it: no later than the line's own
      // start, the stamp wouldn't end it, and players would skip it.
      if (Math.round(end * 100) <= Math.round(last * 100)) return;
    }
    const next = setEndStamp(lines, end);
    if (serializeLyrics(next) !== serializeLyrics(lines)) onLinesChange(next);
  }, [anticipation, hasEnded, lines, now, onLinesChange, syncable]);

  /**
   * Stamps the current line. Once every line is stamped the same button reads
   * "Done", and that extra press is what offers the file, so a mistimed last
   * line can still be undone before anything is saved.
   */
  const nextLine = useCallback(() => {
    if (done) {
      if (endOnDone) endLastLine();
      finish();
      return;
    }
    if (!isPlaying) return;
    const stamp = Math.max(0, now() - anticipation);
    const target = syncable[cursor];
    onLinesChange(
      lines.map((line, index) =>
        index === target ? { ...line, time: stamp } : line,
      ),
    );
  }, [
    anticipation,
    cursor,
    done,
    endLastLine,
    endOnDone,
    finish,
    isPlaying,
    lines,
    now,
    onLinesChange,
    syncable,
  ]);

  const undoFrom = useCallback(
    (lineIndex: number) => {
      const stamp = lines[lineIndex]?.time ?? null;
      onLinesChange(clearStamps(lines, lineIndex));
      // Only real audio can rewind; music playing elsewhere cannot follow a
      // stopwatch seek, so leave the clock alone in that mode. Playback goes
      // back no further than the line before, which is now the current one.
      if (stamp !== null && clock.usingAudio) {
        seek(rewindPoint(lines, lineIndex, stamp, now()));
      }
    },
    [clock.usingAudio, lines, now, onLinesChange, seek],
  );

  /** Undoes the latest stamp: the end of the last line, if it has one. */
  const undoLast = useCallback(() => {
    const target = endIndex !== -1 ? endIndex : currentLine;
    if (target !== null) undoFrom(target);
  }, [currentLine, endIndex, undoFrom]);

  /** Applies an inline edit. Blank text is treated as "leave it alone". */
  const commitEdit = useCallback(
    (index: number, raw: string) => {
      setEditingIndex(null);
      const text = raw.replace(/\s*[\r\n]+\s*/g, " ").trim();
      if (text === "" || text === lines[index]?.text) return;
      onLinesChange(
        lines.map((line, i) => (i === index ? { ...line, text } : line)),
      );
    },
    [lines, onLinesChange],
  );

  const togglePlayback = useCallback(() => {
    if (countdown !== null) {
      setCountdown(null);
      return;
    }
    if (isPlaying) {
      pause();
      return;
    }
    if (waitingForSong) return;
    if (countdownSeconds > 0 && !started) {
      setCountdown(countdownSeconds);
      return;
    }
    void play();
  }, [
    countdown,
    countdownSeconds,
    isPlaying,
    pause,
    play,
    started,
    waitingForSong,
  ]);

  // The walkthrough follows along: START (or its shortcut) gets things
  // going, and the last stamp makes Done the next thing to press. Undoing
  // that stamp takes it back to stamping.
  useEffect(() => {
    if (isPlaying || countdown !== null) completeWalkthroughStep("start");
  }, [countdown, isPlaying]);
  useEffect(() => {
    if (done) completeWalkthroughStep("stamping");
    else rewindWalkthrough(["done"], "stamping");
  }, [done]);

  // Countdown: beep once per second, then start playback.
  useEffect(() => {
    if (countdown === null) return;
    beep(countdown === 1 ? 1046 : 784, 0.09);
    const id = window.setTimeout(() => {
      if (countdown <= 1) {
        setCountdown(null);
        void play();
      } else {
        setCountdown(countdown - 1);
      }
    }, 1000);
    return () => window.clearTimeout(id);
  }, [countdown, play]);

  // Keyboard shortcuts.
  useEffect(() => {
    if (!shortcuts) return;
    /** True when the key press belongs to a text field, menu or dialog. */
    const isTyping = (event: KeyboardEvent) => {
      const target = event.target instanceof Element ? event.target : null;
      if (
        target?.closest(
          "input, textarea, select, [contenteditable='true'], [role='listbox'], [role='dialog']",
        )
      ) {
        return true;
      }
      // A button or link reached with the keyboard keeps its own Enter and
      // Space, or nothing on this page could be worked without a mouse. One
      // that was clicked gives them up, so stamping carries on after a
      // click. Next Line is the exception: there the shortcut and the button
      // mean the same thing, and the shortcut stamps on the way down.
      if (
        (event.key === "Enter" || event.key === " ") &&
        target?.closest("a[href], button, [role='button']") &&
        !target.closest("[data-stamps]") &&
        target.matches(":focus-visible")
      ) {
        return true;
      }
      // A closed dropdown trigger still lets Enter / Space stamp lines, so
      // changing the anticipation mid-song does not break the flow. Arrow
      // keys stay with the dropdown so it can be opened from the keyboard.
      const combobox = target?.closest("[role='combobox']");
      if (combobox) {
        const open = combobox.getAttribute("aria-expanded") === "true";
        return open || event.key.startsWith("Arrow");
      }
      return false;
    };
    const setKeycapPressed = (key: string, pressed: boolean) => {
      const keycap = SHORTCUT_KEYCAPS[key];
      if (!keycap) return;
      setPressedKeycaps((current) => {
        if (current.has(keycap) === pressed) return current;
        const next = new Set(current);
        if (pressed) next.add(keycap);
        else next.delete(keycap);
        return next;
      });
    };
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.metaKey || event.ctrlKey || event.altKey) {
        return;
      }
      if (isTyping(event)) return;
      setKeycapPressed(event.key, true);
      switch (event.key) {
        case "Enter":
        case " ":
        case "ArrowDown":
        case "ArrowRight":
          event.preventDefault();
          // A held key repeats, which would stamp line after line.
          if (event.repeat) return;
          if (isPlaying) nextLine();
          else togglePlayback();
          return;
        case "Backspace":
        case "ArrowUp":
        case "ArrowLeft":
          event.preventDefault();
          undoLast();
          return;
        case "p":
        case "P":
          event.preventDefault();
          if (event.repeat) return;
          togglePlayback();
          return;
      }
    };
    // Buttons activate on Space *keyup*. Without this, a Space press after
    // clicking Next Line with the mouse would stamp twice.
    const onKeyUp = (event: KeyboardEvent) => {
      setKeycapPressed(event.key, false);
      if (event.key === " " && !isTyping(event)) event.preventDefault();
    };
    // A key released while the window is in the background never reports
    // its keyup, so let every keycap go when focus leaves.
    const onBlur = () => setPressedKeycaps(new Set());
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("keyup", onKeyUp);
    window.addEventListener("blur", onBlur);
    return () => {
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("keyup", onKeyUp);
      window.removeEventListener("blur", onBlur);
    };
  }, [isPlaying, nextLine, shortcuts, togglePlayback, undoLast]);

  function resetAll() {
    onLinesChange(clearStamps(lines, 0));
    setCountdown(null);
    pause();
    seek(0);
    setResetOpen(false);
    toast("Synchronization reset");
  }

  function save() {
    toast.success(`Saved ${saveLines(lines)}`);
  }

  /** Cancel in the Done dialog: the .lrc as it is, as Done used to do. */
  function downloadAsIs() {
    const filename = saveLines(lines);
    toast.success(`All lines synchronized. Downloaded ${filename}.`);
  }

  function openExport() {
    setFinishOpen(false);
    setExportOpen(true);
    completeWalkthroughStep("edit");
  }

  /** Closing the Done dialog without Edit leaves Done as the next step. */
  function changeFinishOpen(open: boolean) {
    setFinishOpen(open);
    if (!open) rewindWalkthrough(["edit"], "done");
  }

  /**
   * Closing the panel midway through the walkthrough goes back to Done,
   * which opens it again. Once it's over, closing it is the same as Finish.
   */
  function changeExportOpen(open: boolean) {
    setExportOpen(open);
    if (open) return;
    if (walkthrough === "finished") finishWalkthrough();
    else rewindWalkthrough(["srt-intro", "download-srt"], "done");
  }

  /** Puts edits from the export panel into the lyrics, with a toast to undo. */
  function applyEdits(text: string) {
    const next = trimBlankEdges(parseLyrics(expandRepeats(text)));
    if (serializeLyrics(next) === serializeLyrics(lines)) return;
    const before = lines;
    onLinesChange(next);
    toast.success("Lyrics updated with your edits", {
      action: { label: "Undo", onClick: () => onLinesChange(before) },
      duration: UNDO_TOAST_MS,
    });
  }

  function stateFor(index: number): LineState {
    if (index === endIndex) return "end";
    const pos = position.get(index);
    if (pos === undefined) return lines[index].text === "" ? "blank" : "meta";
    if (pos >= cursor) return "upcoming";
    return pos === cursor - 1 ? "current" : "done";
  }

  /** START can't be pressed yet: the song is downloading or being read. */
  const songLoading = waitingForSong || (audio !== null && !clock.ready);

  let startContent: ReactNode;
  let startLabel: string;
  if (countdown !== null) {
    startContent = (
      <span className="text-lg font-bold text-primary tabular-nums">
        {countdown}
      </span>
    );
    startLabel = "Cancel countdown";
  } else if (isPlaying) {
    startContent = (
      <>
        <Pause aria-hidden />
        <ClockDisplay clock={clock} />
      </>
    );
    startLabel = "Pause";
  } else {
    startContent = (
      <>
        <Play aria-hidden />
        {started ? "Continue" : "START"}
      </>
    );
    startLabel = started ? "Continue" : "Start";
  }

  let upNext: string;
  if (cursor < syncable.length) {
    upNext = `Next, line ${cursor + 1} of ${syncable.length}: ${lines[syncable[cursor]].text}`;
  } else if (endOnDone) {
    upNext = "Every line is stamped. Press Done as the last line ends.";
  } else {
    upNext = "Every line is stamped. Press Done to finish.";
  }

  const statusFor = (count: number) =>
    [
      `${count} / ${syncable.length} lines`,
      audio
        ? clock.duration
          ? formatClock(clock.duration)
          : null
        : "stopwatch",
    ]
      .filter(Boolean)
      .join(" · ");
  const status = statusFor(cursor);
  // As wide as it gets, with every line stamped. Room is kept for it, so the
  // toolbar doesn't rearrange itself as the count goes up mid-song.
  const widestStatus = statusFor(syncable.length);

  // The End on Done switch's tooltip: how long the last line lasts without
  // it, which is as long as the audio, when there's audio to measure.
  let endOnDoneHint: string;
  if (song) {
    const end =
      song.duration !== null && Number.isFinite(song.duration)
        ? `, at ${formatClock(song.duration)}`
        : "";
    endOnDoneHint = `When off, the last line lasts until the audio ends${end}. Clicking "Done" after it has ended does the same.`;
  } else {
    endOnDoneHint = `When off, the last line lasts until the audio ends. With no audio to measure, the .srt gives it ${LAST_CUE_SECONDS} seconds.`;
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {audio ? (
        <audio {...clock.audioProps} src={audio.url} preload="auto" />
      ) : null}

      <section
        aria-label="Synchronizer"
        className="isolate flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl bg-linear-to-b from-neutral-700 via-neutral-800 to-neutral-900 shadow-lg ring-1 ring-black/20 [--ring:var(--color-white)] dark:from-neutral-800 dark:via-neutral-900 dark:to-neutral-950 dark:ring-white/10"
      >
        <div
          ref={listRef}
          className="min-h-0 flex-1 overflow-y-auto px-1 py-3 [scrollbar-color:rgba(255,255,255,0.35)_transparent] scrollbar-thin sm:px-2"
        >
          {clock.error ? (
            <p
              role="alert"
              className="mb-4 flex items-center gap-2 rounded-md bg-rose-500/20 px-3 py-2 text-sm text-rose-100 ring-1 ring-rose-400/40"
            >
              <AlertTriangle aria-hidden className="size-4 shrink-0" />
              <span className="min-w-0 flex-1">{clock.error}</span>
              {/* The file never loaded, so START can't be pressed. */}
              {audio && !clock.ready ? (
                <button
                  type="button"
                  onClick={onRemoveAudio}
                  className="shrink-0 rounded-sm font-medium underline underline-offset-3 outline-none hover:text-white focus-visible:ring-2 focus-visible:ring-white"
                >
                  Use the stopwatch
                </button>
              ) : null}
            </p>
          ) : null}
          <ol className="space-y-0.5">
            {lines.map((line, index) => (
              <LyricRow
                key={index}
                index={index}
                text={line.text}
                time={line.time}
                state={stateFor(index)}
                showDot={showDots}
                editable={showDots}
                editing={editingIndex === index}
                rewindSeconds={clock.usingAudio ? REWIND_SECONDS : 0}
                onUndo={() => undoFrom(index)}
                onEdit={() => setEditingIndex(index)}
                onCommit={(text) => commitEdit(index, text)}
                onCancel={() => setEditingIndex(null)}
              />
            ))}
          </ol>
        </div>

        {/* Rounded itself as well: while an icon's hover bounce runs, Chrome
            can paint this background outside the section's rounded clip. */}
        <div
          ref={toolbarRef}
          role="group"
          aria-label="Playback controls"
          // To the top: the Next Line column can be two rows tall, and the
          // rest belongs level with its first. Every control is 40px tall,
          // so it's the same as centring otherwise.
          className="flex flex-wrap items-start gap-2 rounded-b-xl border-t border-white/10 bg-neutral-950/85 px-3 py-3"
        >
          <ToolbarButton
            onClick={() => {
              pause();
              onEditor();
            }}
          >
            <Edit3 aria-hidden />
            Editor
          </ToolbarButton>

          <ToolbarButton
            onClick={() => setResetOpen(true)}
            disabled={!started && !isPlaying && countdown === null}
          >
            <RotateCcw aria-hidden />
            Reset
          </ToolbarButton>

          <Tooltip>
            <TooltipTrigger
              render={<ToolbarButton onClick={onPickAudio} className="max-w-36" />}
            >
              <Music aria-hidden />
              <span className="truncate">{audio ? audio.name : "Audio"}</span>
            </TooltipTrigger>
            <TooltipContent>
              {audio
                ? `${audio.name} · click to change`
                : "Load an audio file (MP3, M4A, OGG, WAV…)"}
            </TooltipContent>
          </Tooltip>

          {audio ? (
            <VolumeControl volume={volume} onVolumeChange={setVolume} />
          ) : null}

          <div className="flex items-stretch">
            <Select
              value={String(countdownSeconds)}
              onValueChange={(value) => {
                if (value !== null) setCountdownSeconds(Number(value));
              }}
              items={COUNTDOWN_OPTIONS}
            >
              <SelectTrigger
                aria-label="Countdown before playback starts"
                title="Countdown before playback starts"
                className={SELECT_TRIGGER_CLASS}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {COUNTDOWN_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <ToolbarButton
              ref={startButtonRef}
              onClick={togglePlayback}
              disabled={songLoading}
              aria-label={startLabel}
              className="min-w-28 rounded-l-none border-l-0"
            >
              {startContent}
            </ToolbarButton>
          </div>

          {/* Next Line and the switch for how Done ends the last line sit
              straight in the toolbar, not in a wrapper of their own. Next
              Line fills the space beside START, and the switch, too wide to
              fit there too, drops to its own row. A shared wrapper is at
              least as wide as the switch, so it took Next Line down with it
              and left that space empty. */}
          <div className="flex grow-999 items-stretch">
            <Select
              value={String(anticipation)}
              onValueChange={(value) => {
                if (value !== null) setAnticipation(Number(value));
              }}
              items={ANTICIPATION_OPTIONS}
            >
              <SelectTrigger
                aria-label="Anticipation subtracted from each timestamp"
                title="Anticipation: each stamp is moved this much earlier"
                className={SELECT_TRIGGER_CLASS}
              >
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {ANTICIPATION_OPTIONS.map((option) => (
                  <SelectItem key={option.value} value={option.value}>
                    {option.label}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <ToolbarButton
              ref={nextButtonRef}
              onClick={nextLine}
              disabled={!done && !isPlaying}
              // Done stamps too while the song plays with End on Done, so it
              // also stamps on the way down. Paused, it keeps its own keys.
              data-stamps={!done || (endOnDone && isPlaying) ? "" : undefined}
              title={
                !done
                  ? undefined
                  : endOnDone
                    ? "End the last line here, then download the .lrc or edit it and convert it to .srt"
                    : "Download the .lrc, or edit it and convert it to .srt"
              }
              className={cn(
                "min-w-28 flex-1 rounded-l-none border-l-0",
                done && READY_CLASS,
              )}
            >
              {done ? (
                <>
                  <Check aria-hidden />
                  Done
                </>
              ) : (
                <>
                  <ChevronRight aria-hidden />
                  Next Line
                </>
              )}
            </ToolbarButton>
          </div>

          {/* Grows too, but only by a sliver of the spare space beside
              Next Line's 999 parts; on a row of its own, by all of it. */}
          <div className="flex grow items-center gap-3">
            <ToolbarSwitch
              checked={endOnDone}
              onCheckedChange={setEndOnDone}
              description={endOnDoneHint}
            >
              End last line on &quot;Done&quot;
            </ToolbarSwitch>
            {/* Not while the song plays or counts down: the dialog would
                cover the lines and take the stamping keys with it. */}
            <ToolbarButton
              ref={previewButtonRef}
              onClick={() => setPreviewOpen(true)}
              disabled={isPlaying || countdown !== null}
            >
              <Eye aria-hidden />
              Preview LRC
            </ToolbarButton>
            <div className="ml-auto flex items-center gap-3">
              {/* The widest the status gets, hidden, holds its place. */}
              <span className="hidden text-xs text-neutral-400 tabular-nums lg:inline-grid">
                <span aria-hidden className="invisible col-start-1 row-start-1">
                  {widestStatus}
                </span>
                <span className="col-start-1 row-start-1 text-right">
                  {status}
                </span>
              </span>
              <ToolbarButton
                onClick={save}
                disabled={!hasProgress}
                aria-label="Save .lrc"
                title="Save .lrc"
                className={cn(done && READY_CLASS)}
              >
                <Download aria-hidden />
                <span className="hidden lg:inline">Save .lrc</span>
              </ToolbarButton>
            </div>
          </div>
        </div>
      </section>

      {/* For screen readers: said after every stamp and every undo. */}
      <p role="status" className="sr-only">
        {upNext}
      </p>

      {shortcuts ? (
        <p className="mt-3 flex flex-wrap items-center justify-center gap-x-4 gap-y-1 text-xs text-muted-foreground">
          <span>
            <Keycap name="Enter" pressed={pressedKeycaps.has("Enter")} /> /{" "}
            <Keycap name="Space" pressed={pressedKeycaps.has("Space")} /> next
            line
          </span>
          <span>
            <Keycap name="Backspace" pressed={pressedKeycaps.has("Backspace")} />{" "}
            undo last line
          </span>
          <span>
            <Keycap name="P" pressed={pressedKeycaps.has("P")} /> play / pause
          </span>
        </p>
      ) : (
        <p className="mt-3 text-center text-xs text-muted-foreground">
          Keyboard shortcuts are off. Turn them back on in Settings.
        </p>
      )}

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Reset synchronization?"
        description="Every timestamp will be cleared and playback returns to the start. Your lyrics stay as they are."
        confirmLabel="Reset"
        destructive
        onConfirm={resetAll}
      />

      <FinishDialog
        open={finishOpen}
        onOpenChange={changeFinishOpen}
        fileBase={fileBase}
        lineCount={syncable.length}
        onDownload={downloadAsIs}
        onEdit={openExport}
      />

      <PreviewDialog
        open={previewOpen}
        onOpenChange={setPreviewOpen}
        lines={lines}
        duration={song?.duration ?? null}
        finalFocus={previewButtonRef}
      />

      <ExportPanel
        open={exportOpen}
        onOpenChange={changeExportOpen}
        text={serializeLyrics(lines)}
        fileBase={fileBase}
        duration={song?.duration ?? null}
        onApply={applyEdits}
        onDownload={(file) =>
          reportDownload({ ...file, source: "sync", audio: song })
        }
        finalFocus={nextButtonRef}
      />

      <WalkthroughHint
        step="start"
        anchor={startButtonRef}
        title="Press START to play the song"
        // Named, and given focus, once it can be pressed.
        clickTarget={songLoading ? undefined : started ? "Continue" : "START"}
        footer={
          songLoading ? (
            <span className="flex items-center gap-1.5">
              <Loader aria-hidden className="size-3.5 animate-spin" />
              Loading the example song…
            </span>
          ) : undefined
        }
      >
        {exampleSong === "failed" && !audio ? (
          <p>
            The example song couldn&apos;t be loaded, so START runs a
            stopwatch instead. Play the song somewhere else and follow along.
          </p>
        ) : null}
        <p>
          Then, as each line begins,{" "}
          {shortcuts ? (
            <>
              press <Key name="Enter" /> or <Key name="Space" /> (or click{" "}
              <strong>Next Line</strong>)
            </>
          ) : (
            <>
              click <strong>Next Line</strong>
            </>
          )}{" "}
          to give it its timestamp.
        </p>
      </WalkthroughHint>

      <WalkthroughHint
        step="stamping"
        // Below the whole toolbar, not Next Line, so it covers none of the
        // controls (Save .lrc, say) while the song plays.
        anchor={toolbarRef}
        align="end"
        spotlight={false}
        title={
          isPlaying || countdown !== null
            ? "Stamp each line as it starts"
            : "Paused"
        }
        footer={
          <span className="tabular-nums">
            {cursor} of {syncable.length} lines stamped
          </span>
        }
      >
        {isPlaying || countdown !== null ? (
          <p>
            {shortcuts ? (
              <>
                Press <Key name="Enter" /> or <Key name="Space" /> the moment each
                line begins. Too late? <Key name="Backspace" /> undoes the last
                line
                {clock.usingAudio
                  ? " and rewinds a little, so you can try again."
                  : "."}
              </>
            ) : (
              <>
                Click <strong>Next Line</strong> the moment each line begins.
                Too late? Pause, then click the dot beside a line to undo from
                there.
              </>
            )}{" "}
            On a fast song, move on to the next line as the last word of the
            current one is being sung. A song you don&apos;t know can take a
            few tries, so don&apos;t worry if this one does. You&apos;ll get
            better the more songs you sync.
          </p>
        ) : (
          <p>
            Press <strong>Continue</strong>
            {shortcuts ? (
              <>
                {" "}
                (or <Key name="P" />)
              </>
            ) : null}{" "}
            to pick up where you left off.
          </p>
        )}
      </WalkthroughHint>

      <WalkthroughHint
        step="done"
        anchor={nextButtonRef}
        title="Every line is synced"
        clickTarget="Done"
      >
        <p>
          Nice work. Click <strong>Done</strong> to wrap up: you&apos;ll get a
          look at the result before you download it.
        </p>
      </WalkthroughHint>
    </div>
  );
}

/** Running clock shown inside the START button while playing. */
function ClockDisplay({ clock }: { clock: Clock }) {
  const time = useClockTime(clock);
  return (
    <span className="font-mono text-primary tabular-nums">
      {formatClock(time)}
    </span>
  );
}
