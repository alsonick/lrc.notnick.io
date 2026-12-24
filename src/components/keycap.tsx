import type { ReactNode } from "react";
import { CornerDownLeft, Delete } from "react-feather";

import { Kbd } from "@/components/ui/kbd";

/** Keycaps sink quickly while held and spring back on release. */
const KEYCAP_CLASS =
  "[transition:translate_500ms_var(--ease-spring),scale_500ms_var(--ease-spring),color_200ms,background-color_200ms,border-color_200ms] data-pressed:translate-y-px data-pressed:scale-90 data-pressed:border-primary/50 data-pressed:bg-primary/20 data-pressed:text-green-800 data-pressed:duration-75 data-pressed:ease-out motion-reduce:transition-none dark:data-pressed:border-primary/50 dark:data-pressed:bg-primary/20 dark:data-pressed:text-primary";

/**
 * The symbols a Mac keyboard has for these keys, shown beside their names.
 * P has none of its own, so it gets the one from the play/pause key. Keys
 * left out, like the arrows, show their name alone.
 */
const KEY_ICONS: Partial<Record<string, ReactNode>> = {
  Enter: <CornerDownLeft aria-hidden />,
  Space: (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={2}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      <path d="M3 10v6h18v-6" />
    </svg>
  ),
  Backspace: <Delete aria-hidden />,
  P: (
    <svg viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <path d="M2 5l11 7-11 7zM15 5h2.5v14H15zM20 5h2.5v14H20z" />
    </svg>
  ),
};

/** A key's name and its symbol, for mentioning a shortcut in a sentence. */
export function Key({ name }: { name: string }) {
  return (
    <Kbd>
      {name}
      {KEY_ICONS[name]}
    </Kbd>
  );
}

/** Shortcut hint that sinks while its key is held down. */
export function Keycap({ name, pressed }: { name: string; pressed: boolean }) {
  return (
    <Kbd data-pressed={pressed || undefined} className={KEYCAP_CLASS}>
      {name}
      {KEY_ICONS[name]}
    </Kbd>
  );
}
