"use client";

import { useEffect, useRef } from "react";

import { useSpotlightTarget } from "@/lib/walkthrough";

/** Room between the control and the edge of the spotlight, in pixels. */
const PADDING = 6;
/**
 * A spotlight that comes back within this long of going out glides over
 * from where it was; after that it fades in where it lands.
 */
const GLIDE_WINDOW_MS = 400;

/**
 * Dims the page around the control the walkthrough is pointing at. It's one
 * box over that control whose huge shadow does the dimming (see
 * `.walkthrough-spotlight` in globals.css), so it glides from one control to
 * the next. Clicks go straight through it.
 */
export function WalkthroughSpotlight() {
  const target = useSpotlightTarget();
  const boxRef = useRef<HTMLDivElement>(null);
  /** Whether the box is somewhere it could glide from. */
  const placedRef = useRef(false);

  useEffect(() => {
    if (target) return;
    const id = window.setTimeout(() => {
      placedRef.current = false;
    }, GLIDE_WINDOW_MS);
    return () => window.clearTimeout(id);
  }, [target]);

  // Follows the control every frame: it can move while a dialog zooms in or
  // a panel slides open, which no resize or scroll event reports. Styles are
  // only written when something changed, and React never re-renders for it.
  useEffect(() => {
    const box = boxRef.current;
    if (!box || !target) return;
    const radius = parseFloat(getComputedStyle(target).borderTopLeftRadius);
    box.style.borderRadius = `${(Number.isFinite(radius) ? radius : 0) + PADDING}px`;

    let last = "";
    let frame = 0;
    const place = () => {
      const rect = target.getBoundingClientRect();
      const visible = target.isConnected && rect.width > 0 && rect.height > 0;
      const key = visible
        ? `${rect.left} ${rect.top} ${rect.width} ${rect.height}`
        : "hidden";
      if (key !== last) {
        last = key;
        if (visible) {
          const jump = !placedRef.current;
          // Appearing from nowhere: straight to the spot, then fade in.
          if (jump) box.style.transition = "none";
          box.style.transform = `translate(${rect.left - PADDING}px, ${rect.top - PADDING}px)`;
          box.style.width = `${rect.width + PADDING * 2}px`;
          box.style.height = `${rect.height + PADDING * 2}px`;
          if (jump) {
            void box.offsetWidth;
            box.style.transition = "";
          }
          placedRef.current = true;
          delete box.dataset.hidden;
        } else {
          box.dataset.hidden = "";
        }
      }
      frame = requestAnimationFrame(place);
    };
    place();
    return () => cancelAnimationFrame(frame);
  }, [target]);

  return (
    <div
      ref={boxRef}
      aria-hidden
      data-active={target !== null || undefined}
      className="walkthrough-spotlight"
    />
  );
}
