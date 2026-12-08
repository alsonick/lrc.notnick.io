"use client";

import { useEffect, useState, type ComponentType } from "react";
import { useRouter } from "next/navigation";
import {
  Activity,
  Compass,
  Download,
  Loader,
  Music,
  Scissors,
} from "react-feather";
import { toast } from "sonner";

import {
  LeaveWalkthroughDialog,
  useCoveredByDialog,
} from "@/components/walkthrough/walkthrough-hint";
import { WalkthroughSpotlight } from "@/components/walkthrough/walkthrough-spotlight";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { useLyricsText } from "@/lib/lyrics-store";
import { cn } from "@/lib/utils";
import {
  beginWalkthrough,
  endWalkthrough,
  EXAMPLE_SONG,
  isWalkthroughActive,
  useCurrentHintShown,
  useWalkthroughStep,
  walkthroughStepNumber,
  walkthroughStepPath,
  WALKTHROUGH_STEP_COUNT,
  type WalkthroughStep,
} from "@/lib/walkthrough";

/**
 * Everything the walkthrough shows that doesn't belong to one control: the
 * welcome, the spotlight, and a way back for a visitor who wanders off.
 * Each step's own hint is rendered next to its control.
 */
export function WalkthroughLayer() {
  const step = useWalkthroughStep();
  return (
    <>
      {/* Always there, so it can animate out when it's turned down. */}
      <WelcomeDialog open={step === "welcome"} />
      {step === null ? null : (
        <>
          <WalkthroughSpotlight />
          <WanderedOffNotice step={step} />
        </>
      )}
    </>
  );
}

const PLAN: { icon: ComponentType<{ className?: string }>; text: string }[] = [
  { icon: Scissors, text: "Tidy up the lyrics" },
  { icon: Activity, text: "Sync each line to the song" },
  { icon: Download, text: "Download the subtitles" },
];

function WelcomeDialog({ open }: { open: boolean }) {
  const [loading, setLoading] = useState(false);
  const hasLyrics = useLyricsText().trim() !== "";

  async function start() {
    setLoading(true);
    const result = await beginWalkthrough();
    setLoading(false);
    if (result === "failed") {
      toast.error(
        "Couldn't load the example song. Check your connection and try again.",
      );
    }
  }

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (!next) endWalkthrough();
      }}
    >
      <DialogContent
        showCloseButton={false}
        // Back to the Walkthrough button if it was turned down; otherwise
        // the first hint takes focus.
        finalFocus={() => !isWalkthroughActive()}
        className="gap-5 sm:max-w-md"
      >
        <DialogHeader className="items-start gap-3">
          <span className="flex size-10 items-center justify-center rounded-xl bg-primary/15 text-primary">
            <Compass aria-hidden className="size-5" />
          </span>
          <div className="space-y-1.5">
            <DialogTitle className="text-lg font-semibold">
              You&apos;re in walkthrough mode
            </DialogTitle>
            <DialogDescription className="leading-relaxed">
              We&apos;ll load an example song and guide you through syncing
              it, one step at a time. It takes about as long as the song.
            </DialogDescription>
          </div>
        </DialogHeader>

        <div className="flex items-center gap-3 rounded-lg bg-muted/60 p-2.5 ring-1 ring-foreground/5 dark:bg-muted/40">
          <span className="flex size-9 shrink-0 items-center justify-center rounded-md bg-background text-primary shadow-xs ring-1 ring-foreground/10 dark:bg-input/30">
            <Music aria-hidden className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="truncate text-sm font-medium">{EXAMPLE_SONG.title}</p>
            <p className="text-xs text-muted-foreground">
              {EXAMPLE_SONG.artist} · {EXAMPLE_SONG.length}
            </p>
          </div>
        </div>

        <ol className="space-y-2.5">
          {PLAN.map(({ icon: Icon, text }, index) => (
            <li key={text} className="flex items-center gap-3 text-sm">
              <span className="flex size-6 shrink-0 items-center justify-center rounded-full bg-primary/15 text-xs font-semibold text-green-800 tabular-nums dark:text-primary">
                {index + 1}
              </span>
              <Icon aria-hidden className="size-4 text-muted-foreground" />
              {text}
            </li>
          ))}
        </ol>

        <p className="text-xs leading-relaxed text-muted-foreground">
          {hasLyrics
            ? "The lyrics in the editor are put aside and come back when the walkthrough ends. "
            : ""}
          You can leave at any time with the × on each tip.
        </p>

        <DialogFooter>
          <DialogClose render={<Button variant="outline" />}>
            Not now
          </DialogClose>
          <Button onClick={start} disabled={loading} className="min-w-28">
            {loading ? <Loader aria-hidden className="animate-spin" /> : null}
            OK, let&apos;s go
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/** How long a step goes without its hint before the way back appears. */
const WANDERED_OFF_MS = 900;

/**
 * Shown when the current step's hint isn't on screen, because the visitor
 * went to another page or the lyrics it needs are gone. Moving between the
 * two pages takes a moment, so it waits a little before saying anything.
 */
function WanderedOffNotice({ step }: { step: WalkthroughStep }) {
  const router = useRouter();
  const hintShown = useCurrentHintShown();
  const [leaving, setLeaving] = useState(false);
  /** The step whose hint has been missing long enough to say so. */
  const [missing, setMissing] = useState<WalkthroughStep | null>(null);
  const lost = step !== "welcome" && !hintShown;

  useEffect(() => {
    if (!lost) return;
    const id = window.setTimeout(() => setMissing(step), WANDERED_OFF_MS);
    return () => {
      window.clearTimeout(id);
      setMissing(null);
    };
  }, [lost, step]);

  const path = walkthroughStepPath(step);
  const shown = lost && missing === step;
  /** Fades out of the way of a dialog, as the hints do. */
  const covered = useCoveredByDialog(shown);

  return (
    <>
      {shown ? (
        <div
          role="status"
          className={cn(
            "fixed bottom-5 left-5 z-70 flex max-w-[calc(100vw-2.5rem)] items-center gap-3 rounded-xl bg-popover py-2.5 pr-2.5 pl-3 text-sm text-popover-foreground shadow-xl ring-1 ring-foreground/10 transition-opacity duration-300 animate-in fade-in-0 slide-in-from-bottom-2 dark:ring-white/15",
            covered && "pointer-events-none opacity-0",
          )}
        >
          <span className="flex size-8 shrink-0 items-center justify-center rounded-lg bg-primary/15 text-primary">
            <Compass aria-hidden className="size-4" />
          </span>
          <div className="min-w-0">
            <p className="font-medium">Walkthrough paused</p>
            <p className="text-xs text-muted-foreground">
              Step {walkthroughStepNumber(step)} of {WALKTHROUGH_STEP_COUNT} is
              on the {path === "/" ? "editor" : "synchronizer"}.
            </p>
          </div>
          <div className="ml-2 flex items-center gap-1.5">
            <Button variant="ghost" size="sm" onClick={() => setLeaving(true)}>
              Leave
            </Button>
            <Button size="sm" onClick={() => router.push(path)}>
              Go back
            </Button>
          </div>
        </div>
      ) : null}

      <LeaveWalkthroughDialog open={leaving} onOpenChange={setLeaving} />
    </>
  );
}
