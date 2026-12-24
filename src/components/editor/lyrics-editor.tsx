"use client";

import { useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  ChevronDown,
  ChevronsDown,
  ChevronsUp,
  Code,
  Compass,
  Copy,
  Download,
  FileText,
  RotateCcw,
  Scissors,
  Tag,
  Type,
  Upload,
} from "react-feather";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { FindReplace } from "@/components/editor/find-replace";
import { readLrcFile } from "@/components/export/file-drop";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Textarea } from "@/components/ui/textarea";
import { WalkthroughHint } from "@/components/walkthrough/walkthrough-hint";
import { UNDO_TOAST_MS } from "@/lib/constants";
import { downloadTextFile, stripExtension } from "@/lib/file";
import {
  buildLrcFileFromText,
  changeCase,
  countSyncable,
  countSynced,
  parseLyrics,
  restoreOriginalCase,
  stripParentheses,
  stripSections,
  stripTags,
  type TransformResult,
} from "@/lib/lrc";
import {
  setLyricsText,
  setOriginalCase,
  takeEditorSnapshot,
  useAudioSource,
  useHydrated,
  useLyricsText,
  useOriginalCase,
} from "@/lib/lyrics-store";
import { replaceWords } from "@/lib/replace";
import { reportDownload } from "@/lib/report-download";
import { buildSrtFile, lrcToSrtCues } from "@/lib/srt";
import {
  completeWalkthroughStep,
  openWalkthrough,
  useWalkthroughStep,
} from "@/lib/walkthrough";

/**
 * Original lines laid out like a Genius copy-paste: credited section headers,
 * asides in parentheses and the odd missing blank line, all of which the
 * toolbar cleans up.
 */
const PLACEHOLDER = `[Intro: Mara Vale & Theo Lane]
(Ooh, ooh)

[Verse 1: Theo Lane]
I left the porch light on for you
Just in case the night ran long
Counted every passing car
Humming half of our old song

[Pre-Chorus: Theo Lane]
Wherever the road goes, I'll be driving
Headlights on and still believing
So I'll keep the engine running every night
Every night

[Chorus: Theo Lane]
If the stars stopped shining
I'd still find my way to you
If the map went blank
And every road we knew fell through
I'd follow your voice through the dark
Like a spark
If the stars stopped shining
I'd still find my way to you

[Post-Chorus: Mara Vale & Theo Lane]
(Ooh, ooh)
[Verse 2: Mara Vale, Mara Vale & Theo Lane]
Oh, we wrote our names on the station wall
Back when the trains still ran on time
Every word you said, I kept them all
Folded in a pocket next to mine

[Pre-Chorus: Mara Vale & Theo Lane]
Wherever the road goes, I'll be driving
Headlights on and still believing
So I'll keep the engine running every night
Every night

[Chorus: Mara Vale & Theo Lane, Mara Vale]
If the stars stopped shining
I'd still find my way to you
If the map went blank
And every road we knew fell through
I'd follow your voice through the dark
Like a spark
If the stars stopped shining
I'd still find my way to you

[Bridge: Theo Lane, Mara Vale, Both]
Find my way to you
Way to you
Find my way to you
Oh-oh
[Chorus: Mara Vale, Mara Vale & Theo Lane, Theo Lane]
If the stars stopped shining
I'd still find my way to you
If the map went blank
And every road we knew fell through
I'd follow your voice through the dark
Like a spark
If the stars stopped shining
I'd still find my way to you
If the stars stopped shining
I'd still find my way to you

[Outro: Mara Vale & Theo Lane]
(Ooh, ooh)
I'd still find my way to you`;

export function LyricsEditor() {
  const text = useLyricsText();
  const hydrated = useHydrated();
  const audio = useAudioSource();
  const original = useOriginalCase();
  const router = useRouter();
  const [resetOpen, setResetOpen] = useState(false);
  const walkthrough = useWalkthroughStep();
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const stripSectionsRef = useRef<HTMLButtonElement>(null);
  const stripParenthesesRef = useRef<HTMLButtonElement>(null);
  const synchronizeRef = useRef<HTMLButtonElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // The example's lyrics start at the top, wherever the box was scrolled to.
  useEffect(() => {
    if (walkthrough === "lyrics") textareaRef.current?.scrollTo({ top: 0 });
  }, [walkthrough]);

  const stats = useMemo(() => {
    const lines = parseLyrics(text);
    return { lines: countSyncable(lines), synced: countSynced(lines) };
  }, [text]);
  const empty = text.trim() === "";

  /** The text with every case-changed line put back as it was written. */
  const restored = useMemo(
    () => (original === null ? null : restoreOriginalCase(text, original)),
    [original, text],
  );
  const canRestore = restored !== null && restored !== text;

  /** Snapshot the current casing before changing it, keeping any earlier original. */
  function rememberOriginal() {
    setOriginalCase(
      original === null ? text : restoreOriginalCase(text, original),
    );
  }

  function restoreCase() {
    if (restored === null) return;
    const before = text;
    setLyricsText(restored);
    toast.success("Restored the original casing", {
      action: { label: "Undo", onClick: () => setLyricsText(before) },
      duration: UNDO_TOAST_MS,
    });
  }

  function transform(
    run: (input: string) => TransformResult,
    describe: (count: number) => string,
    nothing: string,
  ) {
    const before = text;
    const result = run(before);
    if (result.text === before) {
      toast.info(nothing);
      return;
    }
    setLyricsText(result.text);
    toast.success(describe(result.count), {
      action: { label: "Undo", onClick: () => setLyricsText(before) },
      duration: UNDO_TOAST_MS,
    });
  }

  function replace(find: string, replacement: string) {
    transform(
      (input) => replaceWords(input, find, replacement),
      (count) =>
        `${replacement === "" ? "Removed" : "Replaced"} ${count} ${count === 1 ? "match" : "matches"}`,
      "No matches found",
    );
  }

  function reset() {
    const before = text;
    setLyricsText("");
    setResetOpen(false);
    toast("Editor cleared", {
      action: { label: "Undo", onClick: () => setLyricsText(before) },
      duration: UNDO_TOAST_MS,
    });
  }

  async function copy() {
    try {
      await navigator.clipboard.writeText(text);
      toast.success("Copied to clipboard");
    } catch {
      toast.error("Couldn't copy. Select the text and copy it manually.");
    }
  }

  /** Saved files are named after the song, when one is loaded. */
  const fileBase = stripExtension(audio?.name ?? "lyrics") || "lyrics";

  function downloadLrc() {
    const filename = `${fileBase}.lrc`;
    // From the text itself, so a repeated line keeps all its timestamps.
    downloadTextFile(filename, buildLrcFileFromText(text));
    reportDownload({
      format: "lrc",
      filename,
      lines: stats.lines,
      source: "editor",
      audio,
    });
    toast.success(`Saved ${filename}`);
  }

  function downloadSrt() {
    const filename = `${fileBase}.srt`;
    const cues = lrcToSrtCues(text, audio?.duration ?? null);
    if (cues.length === 0) {
      toast.error("There are no subtitles to save. Check the timestamps.");
      return;
    }
    downloadTextFile(
      filename,
      buildSrtFile(cues),
      "application/x-subrip;charset=utf-8",
    );
    reportDownload({
      format: "srt",
      filename,
      lines: cues.length,
      source: "editor",
      audio,
    });
    toast.success(`Saved ${filename}`);
  }

  /**
   * The text just as it is in the editor. Not reported like the others, as
   * the log only knows .lrc and .srt files.
   */
  function downloadTxt() {
    const filename = `${fileBase}.txt`;
    downloadTextFile(filename, text);
    toast.success(`Saved ${filename}`);
  }

  /** Puts a file's lyrics in the editor, in place of what's there. */
  async function load(file: File) {
    const result = await readLrcFile(file);
    if ("error" in result) {
      toast.error(result.error);
      return;
    }
    const before = takeEditorSnapshot();
    setLyricsText(result.text);
    // The old lyrics' casing has nothing to do with the new ones.
    setOriginalCase(null);
    textareaRef.current?.scrollTo({ top: 0 });
    toast.success(`Loaded ${file.name}`, {
      action: {
        label: "Undo",
        onClick: () => {
          setLyricsText(before.text);
          setOriginalCase(before.originalCase);
        },
      },
      duration: UNDO_TOAST_MS,
    });
  }

  return (
    <div className="mx-auto w-full max-w-5xl px-4 py-6 sm:py-10">
      <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">
            Free Online LRC Generator
          </h1>
          <p className="mt-1 text-sm text-muted-foreground">
            A browser-based LRC generator for synced lyrics.
          </p>
        </div>
        <p className="text-sm text-muted-foreground tabular-nums">
          {stats.lines} {stats.lines === 1 ? "line" : "lines"}
          {stats.synced > 0 ? ` · ${stats.synced} synced` : ""}
        </p>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-sm transition-colors has-[textarea:focus-visible]:border-ring">
        <div className="flex flex-wrap items-center gap-2 border-b bg-muted/40 p-3">
          <Button
            ref={stripSectionsRef}
            variant="outline"
            disabled={empty}
            onClick={() => {
              transform(
                stripSections,
                (count) =>
                  `Removed ${count} header ${count === 1 ? "line" : "lines"}`,
                "No section headers found",
              );
              completeWalkthroughStep("strip-sections");
            }}
          >
            <Scissors aria-hidden />
            Strip sections
          </Button>
          <Button
            variant="outline"
            disabled={empty}
            onClick={() =>
              transform(
                stripTags,
                (count) => `Removed ${count} ${count === 1 ? "tag" : "tags"}`,
                "No time tags found",
              )
            }
          >
            <Tag aria-hidden />
            Remove tags
          </Button>
          <Button
            variant="outline"
            ref={stripParenthesesRef}
            disabled={empty}
            onClick={() => {
              transform(
                stripParentheses,
                (count) =>
                  `Removed ${count} ${count === 1 ? "parenthesis" : "parentheses"}`,
                "No parentheses found",
              );
              completeWalkthroughStep("strip-parentheses");
            }}
            title="Remove asides in parentheses, like (Let's go)"
          >
            <Code aria-hidden />
            Strip
          </Button>
          <Button
            variant="outline"
            disabled={empty}
            onClick={() => {
              rememberOriginal();
              transform(
                (input) => changeCase(input, "lower"),
                () => "Converted to lowercase",
                "Already lowercase",
              );
            }}
          >
            <ChevronsDown aria-hidden />
            lowercase
          </Button>
          <Button
            variant="outline"
            disabled={empty}
            onClick={() => {
              rememberOriginal();
              transform(
                (input) => changeCase(input, "upper"),
                () => "Converted to uppercase",
                "Already uppercase",
              );
            }}
          >
            <ChevronsUp aria-hidden />
            UPPERCASE
          </Button>
          <Button
            variant="outline"
            disabled={!canRestore}
            onClick={restoreCase}
            title="Put the casing back the way the lyrics were pasted"
          >
            <Type aria-hidden />
            Original
          </Button>
          <Button
            variant="outline"
            disabled={empty}
            onClick={() => setResetOpen(true)}
            className="ml-auto"
          >
            <RotateCcw aria-hidden />
            Reset
          </Button>
          {/* As wide as the toolbar, so it's always a row of its own. */}
          <div className="flex w-full items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept=".lrc,.txt"
              hidden
              onChange={(event) => {
                const file = event.target.files?.[0];
                // Cleared, so picking the same file again still loads it.
                event.target.value = "";
                if (file) void load(file);
              }}
            />
            {/* Off during the walkthrough, which puts the visitor's own lyrics
                back when it ends and would drop what was loaded. */}
            <Button
              variant="outline"
              disabled={!hydrated || walkthrough !== null}
              onClick={() => fileInputRef.current?.click()}
              title="Open an .lrc file in the editor"
            >
              <Upload aria-hidden />
              Load .lrc
            </Button>
            <DropdownMenu>
              <DropdownMenuTrigger
                disabled={empty}
                render={<Button variant="outline" />}
              >
                <FileText aria-hidden />
                Export
                <ChevronDown aria-hidden />
              </DropdownMenuTrigger>
              <DropdownMenuContent align="start" className="w-44">
                <DropdownMenuItem onClick={downloadTxt}>
                  Text (.txt)
                </DropdownMenuItem>
                {/* Greyed out until a line is synced, like Download .lrc. */}
                <DropdownMenuItem
                  disabled={stats.synced === 0}
                  onClick={downloadLrc}
                >
                  Synced lyrics (.lrc)
                </DropdownMenuItem>
                <DropdownMenuItem
                  disabled={stats.synced === 0}
                  onClick={downloadSrt}
                >
                  Subtitles (.srt)
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          </div>
        </div>

        <Textarea
          ref={textareaRef}
          value={text}
          onChange={(event) => setLyricsText(event.target.value)}
          placeholder={PLACEHOLDER}
          spellCheck={false}
          disabled={!hydrated}
          aria-label="Lyrics"
          // Same height as the synchronizer panel: half the viewport below
          // the header (at least 24rem), minus that page's padding and hint.
          className="h-[calc(max((100dvh-3.5rem)/2,24rem)-3.75rem)] field-sizing-fixed sm:h-[calc(max((100dvh-3.5rem)/2,24rem)-4.75rem)] resize-none overflow-y-auto rounded-none border-0 px-5 py-4 text-base leading-relaxed shadow-none placeholder:text-muted-foreground/50 focus-visible:ring-0 disabled:bg-transparent md:text-base dark:bg-transparent dark:disabled:bg-transparent"
        />

        <div className="flex flex-wrap items-center justify-between gap-3 border-t bg-muted/40 p-3">
          <FindReplace
            text={text}
            disabled={empty || !hydrated}
            onReplace={replace}
          />
          <div className="ml-auto flex flex-wrap items-center gap-2">
            <Button variant="outline" disabled={empty} onClick={copy}>
              <Copy aria-hidden />
              Copy
            </Button>
            <Button
              variant="outline"
              disabled={stats.synced === 0}
              onClick={downloadLrc}
            >
              <Download aria-hidden />
              Download .lrc
            </Button>
            <Button
              ref={synchronizeRef}
              disabled={stats.lines === 0}
              onClick={() => {
                completeWalkthroughStep("synchronize");
                router.push("/sync");
              }}
            >
              <Activity aria-hidden />
              Synchronize
            </Button>
          </div>
        </div>
      </div>

      <div className="mt-4 flex items-center gap-3">
        {/* Pulses, so a first-time visitor spots it. */}
        <Button
          variant="outline"
          disabled={!hydrated || walkthrough !== null}
          onClick={openWalkthrough}
          aria-describedby="walkthrough-about"
          className="shadow-xs motion-safe:animate-[walkthrough-beacon_2s_ease-out_infinite] disabled:animate-none"
        >
          <Compass aria-hidden className="text-green-700 dark:text-primary" />
          Walkthrough
        </Button>
        <p id="walkthrough-about" className="text-sm text-muted-foreground">
          New here? Take a guided tour.
        </p>
      </div>

      <WalkthroughHint
        step="lyrics"
        anchor={textareaRef}
        inside
        title="These are the lyrics we'll sync"
        next="OK"
      >
        <p>
          They&apos;re pasted in the way lyrics sites lay them out. You can
          paste any lyrics here, or type them. First, let&apos;s tidy them
          up.
        </p>
      </WalkthroughHint>

      <WalkthroughHint
        step="strip-sections"
        anchor={stripSectionsRef}
        align="start"
        title="Strip section headers"
        clickTarget="Strip sections"
      >
        <p>
          Lines like <strong>[Verse 1]</strong> and <strong>[Chorus]</strong>{" "}
          label parts of the song, but nobody sings them, so they shouldn&apos;t
          get a timestamp. This removes them all in one go.
        </p>
      </WalkthroughHint>

      <WalkthroughHint
        step="strip-parentheses"
        anchor={stripParenthesesRef}
        align="start"
        title="Strip asides"
        clickTarget="Strip"
        next="Skip"
      >
        <p>
          Words in brackets, like <strong>(Hmm)</strong> or{" "}
          <strong>(Comin&apos; back to town)</strong>, are usually backing
          vocals. This removes them, so each line shows only what the lead
          sings. Keep them if you&apos;d like them on screen.
        </p>
      </WalkthroughHint>

      <WalkthroughHint
        step="synchronize"
        anchor={synchronizeRef}
        side="top"
        align="end"
        title="Time to sync"
        clickTarget="Synchronize"
      >
        <p>
          The lyrics are ready. Next, you&apos;ll play the song and mark the
          moment each line starts.
        </p>
      </WalkthroughHint>

      <ConfirmDialog
        open={resetOpen}
        onOpenChange={setResetOpen}
        title="Clear the editor?"
        description="All lyrics and any timestamps in the editor will be removed. You can undo this right after."
        confirmLabel="Clear"
        destructive
        onConfirm={reset}
      />
    </div>
  );
}
