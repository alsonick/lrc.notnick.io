"use client";

import {
  useEffect,
  useRef,
  useState,
  type KeyboardEvent,
} from "react";

import { formatTime } from "@/lib/lrc";
import { cn } from "@/lib/utils";

/**
 * `meta` is a metadata line such as `[ar: Artist]`, which never gets a stamp.
 * `end` is a stamp on its own after the last line, which ends that line.
 */
export type LineState =
  | "blank"
  | "meta"
  | "upcoming"
  | "done"
  | "current"
  | "end";

type Props = {
  index: number;
  text: string;
  time: number | null;
  state: LineState;
  /** Show the undo dot in front of stamped lines (only while paused). */
  showDot: boolean;
  /** Let the text be clicked to edit it (only while paused). */
  editable: boolean;
  /** This line is currently being edited. */
  editing: boolean;
  rewindSeconds: number;
  onUndo: () => void;
  onEdit: () => void;
  onCommit: (text: string) => void;
  onCancel: () => void;
};

export function LyricRow({
  index,
  text,
  time,
  state,
  showDot,
  editable,
  editing,
  rewindSeconds,
  onUndo,
  onEdit,
  onCommit,
  onCancel,
}: Props) {
  if (state === "blank") return <li aria-hidden className="h-3" />;
  if (state === "end") {
    // Lined up with the lyrics above, but quieter: it's a time, not a line.
    return (
      <li className="flex items-center gap-2 px-2 py-1 text-sm font-medium text-white/60">
        <span className="flex w-5 shrink-0 items-center justify-center">
          {showDot ? (
            <UndoDot
              label="Undo the end of the last line"
              title={
                rewindSeconds > 0
                  ? `Undo the end and rewind up to ${rewindSeconds}s, no further back than the last line`
                  : "Undo the end of the last line"
              }
              onClick={onUndo}
            />
          ) : null}
        </span>
        <span className="min-w-0 flex-1">End</span>
        {time !== null ? (
          <span className="shrink-0 font-mono text-xs font-normal text-white/70 tabular-nums">
            {formatTime(time)}
          </span>
        ) : null}
      </li>
    );
  }
  if (state === "meta") {
    return (
      <li className="flex items-center gap-2 px-2 font-mono text-xs text-white/65">
        <span aria-hidden className="w-5 shrink-0" />
        <span className="min-w-0 flex-1 truncate">{text}</span>
      </li>
    );
  }

  const stamped = state === "done" || state === "current";

  return (
    <li
      data-line={index}
      aria-current={state === "current" ? "true" : undefined}
      className={cn(
        "flex items-center gap-2 rounded-md px-2 py-1 text-lg font-semibold leading-snug transition-colors sm:text-xl",
        state === "upcoming" && "text-white/65",
        state === "done" && "text-white/90",
        state === "current" && "bg-primary/15 text-white",
      )}
    >
      <span className="flex w-5 shrink-0 items-center justify-center">
        {showDot && stamped ? (
          <UndoDot
            label={`Undo from "${text}"`}
            title={
              rewindSeconds > 0
                ? `Undo from here and rewind up to ${rewindSeconds}s, no further back than the line before`
                : "Undo this line and everything after it"
            }
            onClick={onUndo}
          />
        ) : null}
      </span>
      {editing ? (
        <LineEditor initial={text} onCommit={onCommit} onCancel={onCancel} />
      ) : editable ? (
        <button
          type="button"
          onClick={onEdit}
          aria-label={`Edit "${text}"`}
          className="-mx-1 min-w-0 flex-1 cursor-text rounded px-1 text-left wrap-break-word outline-none transition-colors hover:bg-white/10 focus-visible:ring-2 focus-visible:ring-white"
        >
          {text}
        </button>
      ) : (
        <span className="min-w-0 flex-1 wrap-break-word">{text}</span>
      )}
      {stamped && time !== null ? (
        <span className="shrink-0 font-mono text-xs font-normal text-white/70 tabular-nums">
          {formatTime(time)}
        </span>
      ) : null}
    </li>
  );
}

/** The dot in front of a stamp that clears it, and every stamp after it. */
function UndoDot({
  label,
  title,
  onClick,
}: {
  label: string;
  title: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={title}
      className="group/dot flex size-6 shrink-0 items-center justify-center rounded-full outline-none focus-visible:ring-2 focus-visible:ring-white"
    >
      <span
        aria-hidden
        className="size-2.5 rounded-full bg-primary shadow-sm transition-all group-hover/dot:scale-150 group-hover/dot:bg-rose-400"
      />
    </button>
  );
}

/**
 * Inline textarea that stands in for a line's text while it is edited.
 * Blur or Enter commits, Escape cancels. Clicking anything else on the page
 * (another line, Continue, Editor…) blurs first, so the edit is never lost.
 */
function LineEditor({
  initial,
  onCommit,
  onCancel,
}: {
  initial: string;
  onCommit: (text: string) => void;
  onCancel: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const ref = useRef<HTMLTextAreaElement>(null);
  const finished = useRef(false);

  /** Runs once: the blur caused by unmounting must not commit a second time. */
  function finish(commit: boolean) {
    if (finished.current) return;
    finished.current = true;
    if (commit) onCommit(draft);
    else onCancel();
  }

  // Focus with the caret at the end, ready to fix or extend the line.
  useEffect(() => {
    const element = ref.current;
    if (!element) return;
    element.focus();
    element.setSelectionRange(element.value.length, element.value.length);
  }, []);

  function onKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    // Enter and Escape also pick or drop a word while typing Japanese, say.
    // Safari only tells by the key code, 229.
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;
    if (event.key === "Enter") {
      event.preventDefault();
      finish(true);
    } else if (event.key === "Escape") {
      event.preventDefault();
      finish(false);
    }
  }

  // The textarea sits on top of an invisible copy of the draft in a one-cell
  // grid. The copy is laid out by the same text engine as the read-only line,
  // so the row keeps its exact height. Sizing from `scrollHeight` rounded to
  // whole pixels and nudged every row below by half a pixel.
  return (
    <span className="-mx-1 grid min-w-0 flex-1">
      <span
        aria-hidden
        className="invisible col-start-1 row-start-1 px-1 wrap-break-word whitespace-pre-wrap"
      >
        {draft}
        {"\u200b"}
      </span>
      <textarea
        ref={ref}
        value={draft}
        rows={1}
        spellCheck={false}
        enterKeyHint="done"
        aria-label="Edit line"
        onChange={(event) => setDraft(event.target.value)}
        onKeyDown={onKeyDown}
        onBlur={() => finish(true)}
        className="col-start-1 row-start-1 min-w-0 resize-none overflow-hidden rounded bg-white/10 px-1 py-0 text-white ring-1 ring-white/30 outline-none wrap-break-word whitespace-pre-wrap focus:ring-primary/70"
      />
    </span>
  );
}
