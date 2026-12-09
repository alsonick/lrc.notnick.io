"use client";

import {
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ComponentType,
  type ReactNode,
  type RefObject,
} from "react";
import {
  AlertTriangle,
  Check,
  CheckCircle,
  Download,
  Edit,
  FileText,
  Film,
  Info,
  Plus,
  RotateCcw,
} from "react-feather";

import { ConfirmDialog } from "@/components/confirm-dialog";
import {
  CodeEditor,
  type CodeEditorHandle,
} from "@/components/export/code-editor";
import { PaneSplit } from "@/components/export/pane-split";
import { RememberLengthPrompt } from "@/components/export/remember-length-prompt";
import { lrcSyntax, srtSyntax } from "@/components/export/syntax";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
} from "@/components/ui/sheet";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import {
  useFinishWalkthrough,
  WalkthroughHint,
} from "@/components/walkthrough/walkthrough-hint";
import { downloadTextFile } from "@/lib/file";
import {
  buildLrcFileFromText,
  countSyncable,
  findLrcIssues,
  formatClock,
  parseLyrics,
  type LrcIssue,
} from "@/lib/lrc";
import {
  addSrtCue,
  buildSrtFile,
  LAST_CUE_SECONDS,
  lrcToSrtCues,
  parseSrt,
  wrapSrtLines,
  type SrtIssue,
} from "@/lib/srt";
import {
  rememberedLineLength,
  rememberLineLengthChoice,
  saveLineLength,
  setRememberLineLength,
} from "@/lib/settings";
import {
  completeWalkthroughStep,
  isWalkthroughActive,
} from "@/lib/walkthrough";

type Format = "lrc" | "srt";

/** `lines` counts lyric lines or subtitles; `edited` is whether the panel changed them. */
export type SavedFile = {
  format: Format;
  filename: string;
  lines: number;
  edited: boolean;
};

/** How long a download button shows its check mark. */
const SAVED_MS = 2000;

const SRT_PLACEHOLDER = `1
00:00:12,400 --> 00:00:15,920
Each subtitle is a time range and its text`;

type Props = {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The LRC text to edit, read each time the panel opens. */
  text: string;
  /** File name without its extension. */
  fileBase: string;
  /** Length of the song in seconds, if known, so the last subtitle ends in time. */
  duration: number | null;
  /** Receives the edited text as the panel closes, for edits that outlive it. */
  onApply?: (text: string) => void;
  /** Called after each file is saved, with what went into it. */
  onDownload?: (file: SavedFile) => void;
  /** Where focus goes when the panel closes. */
  finalFocus?: RefObject<HTMLElement | null>;
};

/** A line the footer has something to say about. */
type StatusIssue = { line: number; message: string };

function describeLrcIssue(issue: LrcIssue, following: boolean): string {
  const line = `Line ${issue.line + 1}`;
  if (issue.kind === "order") return `${line} starts before the line above it.`;
  return following
    ? `${line} has no timestamp, so the SRT leaves it out.`
    : `${line} has no timestamp, so players skip it.`;
}

function describeSrtIssue(issue: SrtIssue): string {
  const line = `Line ${issue.line + 1}`;
  switch (issue.kind) {
    case "timing":
      return `${line} isn't a time range like 00:00:12,400 --> 00:00:15,920, so its subtitle is left out.`;
    case "range":
      return `${line} ends before it starts, so its subtitle is left out.`;
    case "empty":
      return `${line} has no text under it, so it's left out.`;
    case "stray":
      return `${line} has no time range above it, so it's left out.`;
    case "order":
      return `${line} starts before the subtitle above it.`;
  }
}

/**
 * The panel Done opens on the right: an LRC file and the SRT it converts to,
 * both as editable text. The subtitles follow the LRC until they are edited
 * by hand; from then on they are their own text, until Revert rebuilds them.
 * A max line length isn't a hand edit: it wraps them and they keep following.
 */
export function ExportPanel({
  open,
  onOpenChange,
  text,
  fileBase,
  duration,
  onApply,
  onDownload,
  finalFocus,
}: Props) {
  const lrcRef = useRef<CodeEditorHandle>(null);
  const srtRef = useRef<CodeEditorHandle>(null);
  const lrcPaneId = useId();
  /** The file as it was when the panel opened. */
  const [original, setOriginal] = useState("");
  const [draft, setDraft] = useState("");
  /** The subtitles once edited by hand; null while they follow the LRC. */
  const [srtDraft, setSrtDraft] = useState<string | null>(null);
  /** The hand-edited subtitles as last downloaded, to know what's unsaved. */
  const [savedSrt, setSavedSrt] = useState<string | null>(null);
  /** What's typed in the max line length box, until it's applied. */
  const [lineLength, setLineLength] = useState("");
  /** The longest a subtitle line may be; null for no limit. */
  const [maxLine, setMaxLine] = useState<number | null>(null);
  /** A length just applied, while asking whether to remember it. */
  const [askToRemember, setAskToRemember] = useState<number | null>(null);
  const lineLengthInputRef = useRef<HTMLInputElement>(null);
  const footerRef = useRef<HTMLDivElement>(null);
  /** The editor being worked in, which the footer reports on. */
  const [side, setSide] = useState<Format>("lrc");
  const [lrcLine, setLrcLine] = useState(0);
  const [srtLine, setSrtLine] = useState(0);
  /** The format just downloaded, whose button shows a check for a moment. */
  const [saved, setSaved] = useState<Format | null>(null);
  const [announcement, setAnnouncement] = useState("");
  const [confirmClose, setConfirmClose] = useState(false);
  const srtPaneRef = useRef<HTMLElement>(null);
  const downloadSrtRef = useRef<HTMLButtonElement>(null);
  const finishWalkthrough = useFinishWalkthrough();

  // Each opening starts from `text` as it is then. The drafts outlive the
  // close so the panel keeps showing them while it slides away.
  const [wasOpen, setWasOpen] = useState(false);
  if (open !== wasOpen) {
    setWasOpen(open);
    if (open) {
      setOriginal(text);
      setDraft(text);
      setSrtDraft(null);
      setSavedSrt(null);
      setLineLength("");
      // A remembered length applies from the start, as if typed in again.
      setMaxLine(rememberedLineLength());
      setAskToRemember(null);
      setSide("lrc");
      setLrcLine(0);
      setSrtLine(0);
      setSaved(null);
      setAnnouncement("");
      setConfirmClose(false);
    }
  }

  const lrcIssues = useMemo(() => findLrcIssues(draft), [draft]);
  const lrcIssueByLine = useMemo(
    () => new Map(lrcIssues.map((issue) => [issue.line, issue.kind])),
    [lrcIssues],
  );
  const derivedCues = useMemo(
    () => lrcToSrtCues(draft, duration),
    [draft, duration],
  );
  // Without the file's closing line break, which would show as an empty line.
  const plainSrt = useMemo(
    () => buildSrtFile(derivedCues).trimEnd(),
    [derivedCues],
  );
  const derivedSrt = useMemo(
    () => (maxLine === null ? plainSrt : wrapSrtLines(plainSrt, maxLine)),
    [plainSrt, maxLine],
  );
  const following = srtDraft === null;
  const srtChanged = !following || maxLine !== null;
  const srtText = srtDraft ?? derivedSrt;
  const srt = useMemo(() => parseSrt(srtText), [srtText]);
  const srtIssueByLine = useMemo(
    () => new Map(srt.issues.map((issue) => [issue.line, issue.kind])),
    [srt],
  );
  const edited = draft !== original;
  const srtUnsaved = srtDraft !== null && srtDraft !== savedSrt;
  const typedLength = lineLength === "" ? null : Number(lineLength);
  // The box empties once a length is applied, so an empty box means nothing;
  // Revert is what takes the limit off. Text edited by hand can be wrapped
  // again after more typing, but while the subtitles follow the LRC only a
  // limit that's new changes anything.
  const canApplyLength =
    typedLength !== null &&
    typedLength !== 0 &&
    (!following || typedLength !== maxLine);

  // While the subtitles follow the LRC, each of its lines makes one block, in
  // order, so the caret on one side points at a spot on the other.
  let lrcLinked: { from: number; to: number } | null = null;
  let srtLinked: { from: number; to: number } | null = null;
  if (following && side === "srt") {
    const at = srt.cues.findIndex(
      (cue) => srtLine >= cue.from && srtLine <= cue.to,
    );
    const source = derivedCues[at];
    if (source) lrcLinked = { from: source.line, to: source.line };
  } else if (following) {
    const block = srt.cues[derivedCues.findIndex((cue) => cue.line === lrcLine)];
    if (block) srtLinked = { from: block.from, to: block.to };
  }

  const status: StatusIssue[] =
    side === "lrc"
      ? lrcIssues.map((issue) => ({
          line: issue.line,
          message: describeLrcIssue(issue, following),
        }))
      : srt.issues.map((issue) => ({
          line: issue.line,
          message: describeSrtIssue(issue),
        }));
  let allClear: string | null = null;
  if (side === "lrc" && derivedCues.length > 0) {
    allClear = "Every line has a timestamp.";
  } else if (side === "srt" && srt.cues.length > 0) {
    allClear = "Every subtitle has a time range and text.";
  }

  useEffect(() => {
    if (saved === null) return;
    const id = window.setTimeout(() => setSaved(null), SAVED_MS);
    return () => window.clearTimeout(id);
  }, [saved]);

  function close() {
    if (edited) onApply?.(draft);
    onOpenChange(false);
  }

  function handleOpenChange(next: boolean) {
    if (next || !open) {
      onOpenChange(next);
    } else if (srtUnsaved) {
      // Hand edits to the subtitles live nowhere else, so ask first.
      setConfirmClose(true);
    } else {
      close();
    }
  }

  function download(format: Format) {
    const filename = `${fileBase}.${format}`;
    if (format === "lrc") {
      downloadTextFile(filename, buildLrcFileFromText(draft));
    } else {
      // Rebuilt from the blocks that read cleanly, numbered afresh.
      downloadTextFile(
        filename,
        buildSrtFile(srt.cues),
        "application/x-subrip;charset=utf-8",
      );
      setSavedSrt(srtDraft);
      completeWalkthroughStep("download-srt");
    }
    setSaved(format);
    setAnnouncement(`Downloaded ${filename}`);
    onDownload?.({
      format,
      filename,
      lines:
        format === "lrc"
          ? countSyncable(parseLyrics(draft))
          : srt.cues.length,
      edited: edited || (format === "srt" && srtChanged),
    });
  }

  /** Typing the subtitles back to what the LRC gives picks the link up again. */
  function changeSrt(next: string) {
    setSrtDraft(next === derivedSrt ? null : next);
  }

  function revertLrc() {
    if (lrcRef.current) lrcRef.current.replaceText(original);
    else setDraft(original);
  }

  function revertSrt() {
    setLineLength("");
    setMaxLine(null);
    srtRef.current?.replaceText(plainSrt);
    // After the swap, whose `changeSrt` still compares against the old limit.
    setSrtDraft(null);
  }

  function applyLineLength() {
    if (typedLength === null) return;
    setMaxLine(typedLength);
    setLineLength("");
    setAnnouncement(`Subtitle lines wrap at ${typedLength} characters`);
    rememberLength(typedLength);
    if (!following) {
      const next = wrapSrtLines(srtText, typedLength);
      if (next !== srtText) {
        if (srtRef.current) srtRef.current.replaceText(next);
        else changeSrt(next);
      }
    }
    // The Apply button turns off with the box empty, which would drop focus
    // on the page; the box is ready for another number. The prompt, if it
    // opens, takes focus itself and gives it back to the box.
    lineLengthInputRef.current?.focus();
  }

  /** Saves the length if that's what was chosen, and asks if nothing was. */
  function rememberLength(length: number) {
    const choice = rememberLineLengthChoice();
    if (choice === true) saveLineLength(length);
    // Not over the walkthrough, which has its own card on screen.
    else if (choice === null && !isWalkthroughActive()) {
      setAskToRemember(length);
    }
  }

  function answerRemember(remember: boolean) {
    if (askToRemember === null) return;
    setRememberLineLength(remember);
    if (remember) saveLineLength(askToRemember);
    setAskToRemember(null);
  }

  /** A new subtitle after the one being worked on, or at the very end. */
  function addCue() {
    const after =
      side === "srt" ? srtLine : (srtLinked?.to ?? Number.MAX_SAFE_INTEGER);
    const next = addSrtCue(srtText, after);
    if (srtRef.current) srtRef.current.replaceText(next.text, next.line);
    else changeSrt(next.text);
  }

  function reveal(line: number) {
    (side === "lrc" ? lrcRef : srtRef).current?.revealLine(line);
  }

  return (
    <Sheet open={open} onOpenChange={handleOpenChange}>
      <SheetContent
        initialFocus={() => lrcRef.current?.textarea ?? true}
        finalFocus={finalFocus}
        className="w-[calc(100vw-5rem)] sm:max-w-384"
      >
        <div className="flex shrink-0 items-center gap-3 border-b bg-muted/40 py-4 pr-14 pl-5">
          <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <Edit aria-hidden className="size-5" />
          </span>
          {/* Two tight lines, about as tall as the icon beside them. */}
          <div className="min-w-0 space-y-0.5">
            <SheetTitle className="text-lg leading-6 font-semibold">
              Edit
            </SheetTitle>
            <SheetDescription>
              Fix any line or timestamp, then download it as .lrc or as .srt.
            </SheetDescription>
          </div>
        </div>

        <PaneSplit
          label="Resize the LRC and SRT files"
          controls={lrcPaneId}
          className="flex-1"
        >
          <section
            id={lrcPaneId}
            aria-label="LRC file"
            className="flex min-h-0 flex-col border-b lg:border-r lg:border-b-0"
          >
            <PaneHeader icon={FileText} name={`${fileBase}.lrc`}>
              {edited ? (
                <span className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <span aria-hidden className="size-1.5 rounded-full bg-primary" />
                  Edited
                </span>
              ) : null}
              <Button
                variant="ghost"
                size="sm"
                disabled={!edited}
                onClick={revertLrc}
                title="Undo every edit made since this panel opened"
              >
                <RotateCcw aria-hidden />
                Revert
              </Button>
            </PaneHeader>
            <CodeEditor
              ref={lrcRef}
              value={draft}
              onChange={setDraft}
              tokenize={lrcSyntax}
              issues={lrcIssueByLine}
              activeLine={side === "lrc" ? lrcLine : -1}
              onActiveLineChange={setLrcLine}
              linked={lrcLinked}
              onFocus={() => setSide("lrc")}
              placeholder="[00:12.34]Every line starts with its timestamp"
              aria-label={`${fileBase}.lrc`}
            />
          </section>

          {/* A container, so its header fits itself to however wide the
              divider leaves it. */}
          <section
            ref={srtPaneRef}
            aria-label="SRT file"
            className="@container flex min-h-0 flex-col bg-muted/30 dark:bg-black/10"
          >
            <PaneHeader icon={Film} name={`${fileBase}.srt`}>
              <LineLengthForm
                value={lineLength}
                current={maxLine}
                canApply={canApplyLength}
                onChange={setLineLength}
                onApply={applyLineLength}
                inputRef={lineLengthInputRef}
              />
              <RememberLengthPrompt
                length={askToRemember}
                anchor={footerRef}
                finalFocus={lineLengthInputRef}
                onAnswer={answerRemember}
                onDismiss={() => setAskToRemember(null)}
              />
              <Button
                variant="ghost"
                size="sm"
                disabled={!srtChanged}
                onClick={revertSrt}
                title="Rebuild the subtitles from the .lrc, dropping the edits made here"
              >
                <RotateCcw aria-hidden />
                {/* Just the icon while the pane is narrow, so the file name
                    keeps some room. */}
                <span className="@max-[31rem]:sr-only">Revert</span>
              </Button>
              <Button
                variant="ghost"
                size="sm"
                onClick={addCue}
                title="Add a subtitle after this one. With no gap before the next, the two share this one's time."
              >
                <Plus aria-hidden />
                <span className="@max-[31rem]:sr-only">Add</span>
              </Button>
              <span className="hidden text-xs text-muted-foreground tabular-nums @min-[35rem]:inline">
                {srt.cues.length}{" "}
                {srt.cues.length === 1 ? "subtitle" : "subtitles"}
              </span>
              <Tooltip>
                <TooltipTrigger
                  render={
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      aria-label="How subtitles are timed"
                    />
                  }
                >
                  <Info aria-hidden />
                </TooltipTrigger>
                <TooltipContent side="bottom" align="end" className="max-w-72">
                  <p className="leading-relaxed">
                    Each subtitle stays up until the next line starts. A
                    timestamp on its own line, like [01:02.00], ends the one
                    before it early.{" "}
                    {duration === null
                      ? `The last one lasts ${LAST_CUE_SECONDS} seconds, since the song's length isn't known.`
                      : `The last one stays up until the song ends, at ${formatClock(duration)}.`}{" "}
                    Edit the subtitles here and they stop following the .lrc
                    until you revert.
                  </p>
                </TooltipContent>
              </Tooltip>
            </PaneHeader>
            <CodeEditor
              ref={srtRef}
              value={srtText}
              onChange={changeSrt}
              tokenize={srtSyntax}
              kinds={srt.kinds}
              issues={srtIssueByLine}
              activeLine={side === "srt" ? srtLine : -1}
              onActiveLineChange={setSrtLine}
              linked={srtLinked}
              onFocus={() => setSide("srt")}
              placeholder={SRT_PLACEHOLDER}
              aria-label={`${fileBase}.srt`}
            />
            {/* Below the text, so appearing mid-edit doesn't push it down. */}
            {following ? null : (
              <p className="shrink-0 border-t bg-amber-500/10 px-4 py-2 text-xs text-amber-800 dark:text-amber-300">
                Edited by hand, so changes to the .lrc no longer reach these
                subtitles. Revert rebuilds them from it.
              </p>
            )}
          </section>
        </PaneSplit>

        <div
          ref={footerRef}
          className="flex shrink-0 flex-wrap items-center gap-x-4 gap-y-2 border-t bg-muted/40 px-5 py-3"
        >
          {/* Stays mounted, so a screen reader hears the message change. */}
          <div aria-live="polite" className="min-w-0">
            <FileStatus
              issues={status}
              activeLine={side === "lrc" ? lrcLine : srtLine}
              allClear={allClear}
              onReveal={reveal}
            />
          </div>
          <div className="ml-auto flex items-center gap-2">
            <Button
              variant="outline"
              size="lg"
              disabled={draft.trim() === ""}
              onClick={() => download("lrc")}
            >
              {saved === "lrc" ? <Check aria-hidden /> : <Download aria-hidden />}
              Download as LRC
            </Button>
            <Button
              ref={downloadSrtRef}
              size="lg"
              disabled={srt.cues.length === 0}
              onClick={() => download("srt")}
            >
              {saved === "srt" ? <Check aria-hidden /> : <Download aria-hidden />}
              Download as SRT
            </Button>
          </div>
          <p role="status" className="sr-only">
            {announcement}
          </p>
        </div>

        {/* The walkthrough's last steps. Inside the panel, so the hints are
            part of it while it's open. */}
        <WalkthroughHint
          step="srt-intro"
          anchor={srtPaneRef}
          side="left"
          title="You can edit the .srt file too"
          next="OK"
        >
          <p>
            On the left is your synced .lrc. On the right are the same lyrics
            as .srt subtitles, the kind videos use. Each one stays on screen
            until the next line starts.
          </p>
          <p>
            Click into either file to fix a word or a time. The subtitles
            follow your .lrc edits until you change them by hand.
          </p>
        </WalkthroughHint>

        <WalkthroughHint
          step="download-srt"
          anchor={downloadSrtRef}
          side="top"
          align="end"
          title="Download the subtitles"
          clickTarget="Download as SRT"
        >
          <p>
            This saves the .srt, ready to add to a video.{" "}
            <strong>Download as LRC</strong>, beside it, saves the synced
            lyrics for music players.
          </p>
        </WalkthroughHint>

        <WalkthroughHint
          step="finished"
          anchor={downloadSrtRef}
          spotlight={false}
          side="top"
          align="end"
          title="You're all set!"
          onLeave={finishWalkthrough}
        >
          <p>
            That&apos;s the whole job: paste the lyrics, tidy them up, sync
            them to the song and download the file.
          </p>
        </WalkthroughHint>

        <ConfirmDialog
          open={confirmClose}
          onOpenChange={setConfirmClose}
          title="Close without downloading the .srt?"
          description="The edits you made to the subtitles only exist in this panel. Download the .srt first to keep them."
          confirmLabel="Close anyway"
          destructive
          onConfirm={() => {
            setConfirmClose(false);
            close();
          }}
        />
      </SheetContent>
    </Sheet>
  );
}

function PaneHeader({
  icon: Icon,
  name,
  children,
}: {
  icon: ComponentType<{ className?: string }>;
  name: string;
  children?: ReactNode;
}) {
  return (
    <div className="flex h-11 shrink-0 items-center gap-2 border-b px-4">
      <Icon aria-hidden className="size-4 shrink-0 text-muted-foreground" />
      <span className="min-w-0 truncate font-mono text-xs font-medium" title={name}>
        {name}
      </span>
      <div className="ml-auto flex shrink-0 items-center gap-2">{children}</div>
    </div>
  );
}

/**
 * Sets the longest a subtitle line may be: one bordered control, a box for
 * the number joined to the button that applies it, as tall as the buttons
 * beside it. See `wrapSubtitleLine` for how lines break.
 */
function LineLengthForm({
  value,
  current,
  canApply,
  onChange,
  onApply,
  inputRef,
}: {
  value: string;
  /** The length applied now, if any, shown in the empty box. */
  current: number | null;
  canApply: boolean;
  onChange: (value: string) => void;
  onApply: () => void;
  inputRef: RefObject<HTMLInputElement | null>;
}) {
  return (
    <form
      aria-label="Max line length"
      title="The most characters a subtitle line can have. Anything past that moves to the next line."
      onSubmit={(event) => {
        // Enter in the box does the same as the button.
        event.preventDefault();
        if (canApply) onApply();
      }}
      className="flex h-7 items-stretch overflow-hidden rounded-[min(var(--radius-md),12px)] border border-input bg-background transition-colors has-[input:focus-visible]:border-ring has-[input:focus-visible]:ring-3 has-[input:focus-visible]:ring-ring dark:bg-input/30"
    >
      <div className="relative border-r border-input">
        <Input
          ref={inputRef}
          value={value}
          onChange={(event) => onChange(event.target.value.replace(/\D/g, ""))}
          placeholder={current === null ? "Max Length" : `Max ${current}`}
          aria-label="Max line length, in characters"
          inputMode="numeric"
          maxLength={3}
          autoComplete="off"
          className="peer h-full w-24 rounded-none border-0 text-[0.8rem] tabular-nums not-placeholder-shown:pr-11 focus-visible:ring-0 md:text-[0.8rem] dark:bg-transparent"
        />
        {/* Says what the number means, once the placeholder is gone. */}
        <span
          aria-hidden
          className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-xs text-muted-foreground peer-placeholder-shown:hidden"
        >
          chars
        </span>
      </div>
      <Button
        type="submit"
        variant="ghost"
        size="sm"
        disabled={!canApply}
        className="h-full rounded-none focus-visible:ring-inset"
      >
        Apply
      </Button>
    </form>
  );
}

/**
 * The footer's word on the file being worked in: the problem on the caret's
 * line, how many lines need a look (with a button that walks through them),
 * or all clear.
 */
function FileStatus({
  issues,
  activeLine,
  allClear,
  onReveal,
}: {
  issues: StatusIssue[];
  activeLine: number;
  /** What to say when nothing is wrong; null to say nothing. */
  allClear: string | null;
  onReveal: (line: number) => void;
}) {
  if (issues.length === 0) {
    if (allClear === null) return null;
    return (
      <p className="flex min-w-0 items-center gap-2 text-sm text-muted-foreground">
        <CheckCircle aria-hidden className="size-4 shrink-0 text-primary" />
        {allClear}
      </p>
    );
  }
  const current = issues.find((issue) => issue.line === activeLine);
  const next =
    issues.find((issue) => issue.line > activeLine) ??
    issues.find((issue) => issue !== current);
  const count = issues.length;
  return (
    <p className="flex min-w-0 items-center gap-2 text-sm text-amber-700 dark:text-amber-400">
      <AlertTriangle aria-hidden className="size-4 shrink-0" />
      {/* No ligatures: the font would draw the "-->" in a message as an arrow. */}
      <span className="min-w-0 truncate [font-variant-ligatures:none]">
        {current
          ? current.message
          : `${count} ${count === 1 ? "line needs" : "lines need"} a look`}
      </span>
      {next ? (
        <button
          type="button"
          onClick={() => onReveal(next.line)}
          className="shrink-0 rounded-sm font-medium underline underline-offset-4 outline-none hover:text-amber-900 focus-visible:ring-2 focus-visible:ring-ring dark:hover:text-amber-300"
        >
          {current ? "Next" : "Show"}
        </button>
      ) : null}
    </p>
  );
}
