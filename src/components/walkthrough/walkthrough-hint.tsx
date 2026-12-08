"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  useSyncExternalStore,
  type CSSProperties,
  type ReactNode,
  type RefObject,
} from "react";
import { Popover } from "@base-ui/react/popover";
import { usePathname, useRouter } from "next/navigation";
import { Compass, MousePointer, X } from "react-feather";
import { toast } from "sonner";

import { ConfirmDialog } from "@/components/confirm-dialog";
import { Button } from "@/components/ui/button";
import {
  completeWalkthroughStep,
  endWalkthrough,
  registerWalkthroughHint,
  shineSpotlight,
  useLyricsSetAside,
  useWalkthroughStep,
  WALKTHROUGH_STEP_COUNT,
  walkthroughStepNumber,
  type WalkthroughStep,
} from "@/lib/walkthrough";

/**
 * Ends the walkthrough and goes back to the editor, which is where the
 * visitor's own lyrics are waiting.
 */
export function useLeaveWalkthrough() {
  const router = useRouter();
  const pathname = usePathname();
  return useCallback(() => {
    // An Undo left in a toast would bring the example's lyrics back.
    toast.dismiss();
    endWalkthrough();
    if (pathname !== "/") router.push("/");
  }, [pathname, router]);
}

/**
 * Ends a walkthrough that was seen through to the end, with a word of
 * congratulations.
 */
export function useFinishWalkthrough() {
  const leave = useLeaveWalkthrough();
  return useCallback(() => {
    leave();
    toast.success("Walkthrough complete. Now try a song of your own!");
  }, [leave]);
}

/** The site's dialogs and side panels (see `ui/dialog` and `ui/sheet`). */
const DIALOG_SELECTOR =
  '[data-slot="dialog-content"], [data-slot="sheet-content"]';

function subscribeToDialogs(onChange: () => void) {
  const observer = new MutationObserver(onChange);
  observer.observe(document.body, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ["data-open", "data-closed", "data-ending-style"],
  });
  return () => observer.disconnect();
}

function ignoreDialogs() {
  return () => {};
}

/**
 * Whether a dialog is open that the walkthrough isn't pointing into, such as
 * Settings. The walkthrough fades out of its way until it closes. A dialog
 * holding `anchor` doesn't count, and nor does one on its way out, so the
 * walkthrough comes back as it fades.
 */
export function useCoveredByDialog(
  enabled: boolean,
  anchor?: RefObject<HTMLElement | null>,
): boolean {
  return useSyncExternalStore(
    enabled ? subscribeToDialogs : ignoreDialogs,
    () => {
      if (!enabled) return false;
      const element = anchor?.current ?? null;
      for (const dialog of document.querySelectorAll(DIALOG_SELECTOR)) {
        if (dialog.matches("[data-closed], [data-ending-style]")) continue;
        if (element && dialog.contains(element)) continue;
        return true;
      }
      return false;
    },
    () => false,
  );
}

type Props = {
  step: WalkthroughStep;
  /** The control the hint points at. */
  anchor: RefObject<HTMLElement | null>;
  title: ReactNode;
  children: ReactNode;
  side?: "top" | "bottom" | "left" | "right";
  align?: "start" | "center" | "end";
  /**
   * Inside the anchor's top-right corner instead of beside it, for an anchor
   * as big as the lyrics box, with no room around it. Overrides the side and
   * the alignment.
   */
  inside?: boolean;
  /** Dims the rest of the page around the anchor. */
  spotlight?: boolean;
  /**
   * The name of the control to click, for steps that go on once it is
   * clicked. It gets focus, so the keyboard can do the same with Enter.
   */
  clickTarget?: string;
  /**
   * The button that goes on: for steps that only explain, or as a way to skip
   * a step that asks for a click.
   */
  next?: string;
  onNext?: () => void;
  /** Said in the footer in place of what to click. */
  footer?: ReactNode;
  /**
   * What the × does in place of asking whether to leave: on the last step,
   * there's nothing left to lose.
   */
  onLeave?: () => void;
};

/**
 * One step of the walkthrough: a card beside the control it is about, shown
 * while the walkthrough is on that step. It is rendered next to that control,
 * so one inside a dialog or panel belongs to it, and stays usable while it's
 * open.
 */
export function WalkthroughHint({
  step,
  anchor,
  title,
  children,
  side = "bottom",
  align = "center",
  inside = false,
  spotlight = true,
  clickTarget,
  next,
  onNext,
  footer,
  onLeave,
}: Props) {
  const current = useWalkthroughStep();
  const active = current === step;
  const [leaving, setLeaving] = useState(false);
  const nextRef = useRef<HTMLButtonElement>(null);
  /** Another dialog is open over the page, like Settings. */
  const covered = useCoveredByDialog(active, anchor);

  useEffect(() => {
    if (!active) return;
    return registerWalkthroughHint(step);
  }, [active, step]);

  // A dialog opened over the page (the leave confirmation, Settings) would
  // sit under the dimming, so the spotlight goes out while one is open.
  useEffect(() => {
    const element = anchor.current;
    if (!active || !spotlight || leaving || covered || !element) return;
    return shineSpotlight(element);
  }, [active, anchor, covered, leaving, spotlight]);

  // Brings the control into view, and gives it focus when clicking it is
  // what moves things on.
  useEffect(() => {
    const element = anchor.current;
    if (!active || !element) return;
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (spotlight) {
      element.scrollIntoView({
        block: "nearest",
        behavior: calm ? "auto" : "smooth",
      });
    }
    if (!clickTarget) return;
    const frame = requestAnimationFrame(() =>
      element.focus({ preventScroll: true }),
    );
    return () => cancelAnimationFrame(frame);
  }, [active, anchor, clickTarget, spotlight]);

  if (current === null) return null;

  const number = walkthroughStepNumber(step);
  const progress = {
    "--from": `${((number - 1) / WALKTHROUGH_STEP_COUNT) * 100}%`,
    "--to": `${(number / WALKTHROUGH_STEP_COUNT) * 100}%`,
  } as CSSProperties;

  return (
    <>
      <Popover.Root
        open={active && !leaving && !covered}
        // Clicks elsewhere and Esc leave it be: only the walkthrough moves it.
        onOpenChange={() => {}}
      >
        <Popover.Portal>
          <Popover.Positioner
            anchor={anchor}
            side={inside ? "top" : side}
            align={inside ? "end" : align}
            sideOffset={
              inside ? ({ positioner }) => -positioner.height - 12 : 12
            }
            alignOffset={inside ? 12 : 0}
            collisionPadding={12}
            collisionAvoidance={
              inside ? { side: "none", align: "none" } : undefined
            }
            className="z-70"
          >
            <Popover.Popup
              initialFocus={next ? nextRef : false}
              finalFocus={false}
              className="relative w-80 max-w-[calc(100vw-2rem)] origin-(--transform-origin) rounded-xl bg-popover text-popover-foreground shadow-xl ring-1 ring-foreground/10 outline-none transition-[opacity,scale,translate] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] data-ending-style:scale-95 data-ending-style:opacity-0 data-starting-style:scale-95 data-starting-style:opacity-0 motion-reduce:transition-opacity dark:ring-white/15"
            >
              {inside ? null : (
                <Popover.Arrow className="size-3 bg-popover [clip-path:polygon(0_0,100%_0,0_100%)] data-[side=bottom]:-top-1.5 data-[side=bottom]:rotate-45 data-[side=left]:-right-1.5 data-[side=left]:rotate-135 data-[side=right]:-left-1.5 data-[side=right]:-rotate-45 data-[side=top]:-bottom-1.5 data-[side=top]:rotate-225" />
              )}
              {/* Clips the progress bar and the footer to the rounded
                  corners. The arrow stays outside it, poking out. */}
              <div className="overflow-hidden rounded-[inherit]">
                <div aria-hidden className="h-1 bg-primary/15">
                  <div
                    style={progress}
                    className="h-full w-(--to) rounded-r-full bg-primary motion-safe:animate-[walkthrough-progress_700ms_cubic-bezier(0.22,1,0.36,1)_both]"
                  />
                </div>

                <div className="space-y-1.5 px-4 pt-3 pb-4">
                  <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                    <Compass aria-hidden className="size-3.5 text-primary" />
                    <span>
                      Walkthrough · {number} of {WALKTHROUGH_STEP_COUNT}
                    </span>
                    <Button
                      variant="ghost"
                      size="icon-xs"
                      onClick={onLeave ?? (() => setLeaving(true))}
                      aria-label={
                        onLeave ? "Close the walkthrough" : "Leave the walkthrough"
                      }
                      title={
                        onLeave ? "Close the walkthrough" : "Leave the walkthrough"
                      }
                      className="-my-1 -mr-1.5 ml-auto"
                    >
                      <X aria-hidden />
                    </Button>
                  </div>
                  <Popover.Title className="text-[0.9375rem] leading-snug font-semibold text-foreground">
                    {title}
                  </Popover.Title>
                  <Popover.Description
                    render={<div />}
                    className="space-y-2 text-sm leading-relaxed text-muted-foreground [&_strong]:font-medium [&_strong]:text-foreground"
                  >
                    {children}
                  </Popover.Description>
                </div>

                {clickTarget || next || footer ? (
                  <div className="flex min-h-12 items-center gap-3 border-t bg-muted/50 px-4 py-2.5">
                    {footer ? (
                      <div className="min-w-0 text-xs text-muted-foreground">
                        {footer}
                      </div>
                    ) : clickTarget ? (
                      <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <MousePointer
                          aria-hidden
                          className="size-3.5 shrink-0 text-primary"
                        />
                        <span>
                          Click{" "}
                          <strong className="font-medium text-foreground">
                            {clickTarget}
                          </strong>{" "}
                          to continue
                        </span>
                      </p>
                    ) : null}
                    {next ? (
                      <Button
                        ref={nextRef}
                        size="sm"
                        // Beside a control to click, it's the way past it,
                        // not the main thing to do.
                        variant={clickTarget ? "outline" : "default"}
                        onClick={onNext ?? (() => completeWalkthroughStep(step))}
                        className="ml-auto px-3"
                      >
                        {next}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
              </div>
            </Popover.Popup>
          </Popover.Positioner>
        </Popover.Portal>
      </Popover.Root>

      <LeaveWalkthroughDialog open={leaving} onOpenChange={setLeaving} />
    </>
  );
}

/** Asks before leaving, as everything done with the example is thrown away. */
export function LeaveWalkthroughDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const leave = useLeaveWalkthrough();
  const setAside = useLyricsSetAside();
  return (
    <ConfirmDialog
      open={open}
      onOpenChange={onOpenChange}
      title="Leave the walkthrough?"
      description={
        setAside
          ? "The example song and any changes you made to it will be discarded. Your own lyrics come back as you left them."
          : "The example song and any changes you made to it will be discarded."
      }
      confirmLabel="Leave walkthrough"
      destructive
      onConfirm={() => {
        onOpenChange(false);
        leave();
      }}
    />
  );
}

