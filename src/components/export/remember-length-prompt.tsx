"use client";

import { useRef, useState, type RefObject } from "react";
import { Popover } from "@base-ui/react/popover";

import { Button } from "@/components/ui/button";

/** The footer's side padding, so the card lines up with its buttons. */
const FOOTER_PADDING = 20;

type Props = {
  /** The length just applied; null keeps the prompt closed. */
  length: number | null;
  /** The panel's footer, which the card sits just above. */
  anchor: RefObject<HTMLElement | null>;
  /** Where focus goes once it closes: the box, now empty for the next number. */
  finalFocus: RefObject<HTMLElement | null>;
  onAnswer: (remember: boolean) => void;
  /** Closed without an answer (a click elsewhere, or Esc): it asks again next time. */
  onDismiss: () => void;
};

/**
 * Asks, the first time a max line length is applied, whether to keep it for
 * next time. Either answer is final; Settings can change it later.
 *
 * A card in the bottom-right corner, just above the download buttons so it
 * doesn't cover them. It's still a popover of the Edit panel, not a separate
 * layer, so clicking it doesn't count as a click outside the panel, which
 * would close it.
 */
export function RememberLengthPrompt({
  length,
  anchor,
  finalFocus,
  onAnswer,
  onDismiss,
}: Props) {
  const yesRef = useRef<HTMLButtonElement>(null);
  // Kept while it fades out, after `length` has gone back to null.
  const [shown, setShown] = useState(length);
  if (length !== null && length !== shown) setShown(length);

  return (
    <Popover.Root
      open={length !== null}
      onOpenChange={(open) => {
        if (!open) onDismiss();
      }}
    >
      <Popover.Portal>
        <Popover.Positioner
          anchor={anchor}
          side="top"
          align="end"
          sideOffset={12}
          alignOffset={FOOTER_PADDING}
          collisionAvoidance={{ side: "none", align: "none" }}
          className="z-60"
        >
          <Popover.Popup
            initialFocus={yesRef}
            finalFocus={finalFocus}
            className="relative w-72 max-w-[calc(100vw-2rem)] origin-bottom-right rounded-xl bg-popover p-4 text-popover-foreground shadow-xl ring-1 ring-foreground/10 outline-none transition-[opacity,scale,translate] duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] data-ending-style:translate-y-2 data-ending-style:opacity-0 data-starting-style:translate-y-2 data-starting-style:opacity-0 motion-reduce:transition-opacity dark:ring-white/15"
          >
            <Popover.Title className="text-sm font-semibold">
              Remember this max line length?
            </Popover.Title>
            <Popover.Description className="mt-1 text-xs leading-relaxed text-muted-foreground">
              Subtitle lines will wrap at {shown} characters each time you
              open Edit. You can change this in Settings.
            </Popover.Description>
            <div className="mt-3 flex justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => onAnswer(false)}>
                No
              </Button>
              <Button ref={yesRef} size="sm" onClick={() => onAnswer(true)}>
                Yes
              </Button>
            </div>
          </Popover.Popup>
        </Popover.Positioner>
      </Popover.Portal>
    </Popover.Root>
  );
}
