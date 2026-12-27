"use client";

import { useMemo, useState, type RefObject } from "react";
import { Radio } from "@base-ui/react/radio";
import { RadioGroup } from "@base-ui/react/radio-group";
import { FileText, Film } from "react-feather";

import { lrcSyntax, srtSyntax } from "@/components/export/syntax";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import {
  SEGMENTED_GROUP_CLASS,
  SEGMENTED_ITEM_CLASS,
} from "@/components/ui/segmented";
import {
  buildLrcFile,
  countSyncable,
  countSynced,
  type LyricLine,
} from "@/lib/lrc";
import { rememberedLineLength } from "@/lib/settings";
import {
  buildSrtFile,
  lrcToSrtCues,
  parseSrt,
  wrapSrtLines,
} from "@/lib/srt";
import { cn } from "@/lib/utils";

const FORMATS = [
  { value: "lrc", label: "LRC", icon: FileText },
  { value: "srt", label: "SRT", icon: Film },
] as const;

type Format = (typeof FORMATS)[number]["value"];

type ContentProps = {
  lines: LyricLine[];
  /** Length of the song in seconds, if known, so the last subtitle ends in time. */
  duration: number | null;
};

type Props = ContentProps & {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Where focus goes when the dialog closes. */
  finalFocus?: RefObject<HTMLElement | null>;
};

/**
 * A look at the file so far, as the .lrc or the .srt it would be saved as.
 * Only for reading: the panel Done opens is where the files are edited.
 */
export function PreviewDialog({
  open,
  onOpenChange,
  finalFocus,
  lines,
  duration,
}: Props) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent finalFocus={finalFocus} className="sm:max-w-xl">
        {/* Only there while the dialog is, so each opening starts on LRC and
            nothing is worked out while lines are being stamped. */}
        <PreviewContent lines={lines} duration={duration} />
      </DialogContent>
    </Dialog>
  );
}

function PreviewContent({ lines, duration }: ContentProps) {
  const [format, setFormat] = useState<Format>("lrc");
  // Wrapped to the length remembered for the Edit panel, if there is one, so
  // the subtitles look the same in both places.
  const [maxLine] = useState(rememberedLineLength);

  // Without the files' closing line break, which would show as an empty line.
  const lrc = useMemo(() => buildLrcFile(lines).trimEnd(), [lines]);
  const srt = useMemo(() => {
    const text = buildSrtFile(lrcToSrtCues(lrc, duration)).trimEnd();
    return maxLine === null ? text : wrapSrtLines(text, maxLine);
  }, [duration, lrc, maxLine]);
  const srtKinds = useMemo(() => parseSrt(srt).kinds, [srt]);

  const text = format === "lrc" ? lrc : srt;
  const rows = text === "" ? [] : text.split("\n");
  const missing = countSyncable(lines) - countSynced(lines);

  let note = "Every line has a timestamp.";
  if (missing === 1) note = "1 line has no timestamp yet.";
  else if (missing > 1) note = `${missing} lines have no timestamp yet.`;

  return (
    <>
      <DialogHeader>
        <DialogTitle>Preview</DialogTitle>
        <DialogDescription>
          How your file looks so far, as .lrc lyrics or .srt subtitles.
        </DialogDescription>
      </DialogHeader>

      <RadioGroup
        value={format}
        onValueChange={(value) => setFormat(value as Format)}
        aria-label="Preview format"
        className={cn(SEGMENTED_GROUP_CLASS, "grid-cols-2")}
      >
        {FORMATS.map((option) => (
          <Radio.Root
            key={option.value}
            value={option.value}
            className={SEGMENTED_ITEM_CLASS}
          >
            <option.icon aria-hidden />
            {option.label}
          </Radio.Root>
        ))}
      </RadioGroup>

      {/* One height for both, so the dialog doesn't jump when switching.
          Keyed, so each format starts from the top. It takes focus so it can
          be scrolled from the keyboard. */}
      <div
        key={format}
        role="region"
        aria-label={`${format.toUpperCase()} preview`}
        tabIndex={0}
        className="h-[min(26rem,50dvh)] overflow-y-auto overscroll-contain rounded-lg border bg-muted/30 py-3 outline-none scrollbar-thin focus-visible:ring-3 focus-visible:ring-ring"
      >
        {rows.length === 0 ? (
          <p className="flex h-full items-center justify-center px-6 text-center text-muted-foreground">
            ...
          </p>
        ) : (
          // No ligatures: the font would draw the "-->" in a time range as
          // an arrow.
          <div className="font-mono text-sm leading-6 [font-variant-ligatures:none]">
            {rows.map((row, index) => (
              <div key={index} className="flex">
                <span
                  aria-hidden
                  className="w-12 shrink-0 pr-3 text-right text-xs leading-6 text-muted-foreground/60 tabular-nums select-none"
                >
                  {index + 1}
                </span>
                <span className="min-h-6 min-w-0 flex-1 pr-4 wrap-break-word whitespace-pre-wrap">
                  {(format === "lrc"
                    ? lrcSyntax(row, undefined, undefined)
                    : srtSyntax(row, srtKinds[index], undefined)
                  ).map((token, i) => (
                    <span key={i} className={token.className}>
                      {token.text}
                    </span>
                  ))}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>

      <p className="text-xs text-muted-foreground">{note}</p>
    </>
  );
}
