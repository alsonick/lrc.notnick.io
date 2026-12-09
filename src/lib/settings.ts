/**
 * Preferences set in the Settings dialog. They are saved in localStorage like
 * the synchronizer's volume and countdown, so they outlast a visit.
 */

/** Where next-themes saves the theme: "light", "dark" or "system". */
export const THEME_KEY = "lrc.notnick.io:theme";

/** The saved theme; "system" when nothing is saved or storage can't be read. */
export function readTheme(): "light" | "dark" | "system" {
  try {
    const stored = window.localStorage.getItem(THEME_KEY);
    if (stored === "light" || stored === "dark") return stored;
  } catch {
    // Storage may be unavailable, and then the theme follows the device.
  }
  return "system";
}

/** Where the "Keyboard shortcuts" switch is saved, as JSON `true` or `false`. */
export const SHORTCUTS_KEY = "lrc.notnick.io:shortcuts";

/**
 * Whether the synchronizer's single-key shortcuts are on, which they are
 * unless someone switched them off. People who use speech input need that
 * switch: stray words would otherwise stamp lines and pause the song.
 */
export function areShortcutsEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(SHORTCUTS_KEY) !== "false";
  } catch {
    return true;
  }
}

/** Where the "Decorations" switch is saved, as JSON `true` or `false`. */
export const DECORATIONS_KEY = "lrc.notnick.io:decorations";

/**
 * Whether the seasonal decorations may be drawn, which they may unless
 * someone switched them off. They never stop moving by themselves, so there
 * has to be a way to stop them.
 */
export function areDecorationsEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(DECORATIONS_KEY) !== "false";
  } catch {
    return true;
  }
}

/** Where the decorations' opacity is saved, as a JSON number. */
export const DECORATION_OPACITY_KEY = "lrc.notnick.io:decoration-opacity";
/** Any fainter and the slider would just be a second off switch. */
export const DECORATION_OPACITY_MIN = 0.1;

/** How solid the decorations are drawn, from the minimum up to 1 (the default). */
export function decorationOpacity(): number {
  if (typeof window === "undefined") return 1;
  try {
    const saved = Number(window.localStorage.getItem(DECORATION_OPACITY_KEY));
    // Nothing saved reads as 0, which is out of range like any other junk.
    return saved >= DECORATION_OPACITY_MIN && saved <= 1 ? saved : 1;
  } catch {
    return 1;
  }
}

/** Where the "Sound" switch is saved, as JSON `true` or `false`. */
export const CLICK_SOUND_KEY = "lrc.notnick.io:click-sound";

/** Whether the click on moving between pages is played. It is until switched off. */
export function isClickSoundEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(CLICK_SOUND_KEY) !== "false";
  } catch {
    return true;
  }
}

/** Where the click's volume is saved, as a JSON number. */
export const CLICK_VOLUME_KEY = "lrc.notnick.io:click-volume";
/** Any quieter and the slider would just be a second off switch. */
export const CLICK_VOLUME_MIN = 0.1;

/** How loud the click is played, from the minimum up to 1 (the default). */
export function clickVolume(): number {
  if (typeof window === "undefined") return 1;
  try {
    const saved = Number(window.localStorage.getItem(CLICK_VOLUME_KEY));
    // Nothing saved reads as 0, which is out of range like any other junk.
    return saved >= CLICK_VOLUME_MIN && saved <= 1 ? saved : 1;
  } catch {
    return 1;
  }
}

const SETTINGS_EVENT = "lrc.notnick.io:settings";

/** Tells the rest of the page that a setting was just saved. */
export function announceSettingsChange() {
  window.dispatchEvent(new Event(SETTINGS_EVENT));
}

/** For `useSyncExternalStore`: a setting saved on this page or in another tab. */
export function subscribeToSettings(listener: () => void) {
  window.addEventListener(SETTINGS_EVENT, listener);
  window.addEventListener("storage", listener);
  return () => {
    window.removeEventListener(SETTINGS_EVENT, listener);
    window.removeEventListener("storage", listener);
  };
}

/** Where the "Log" switch is saved, as JSON `true` or `false`. On until it's switched off. */
export const LOG_KEY = "lrc.notnick.io:log";

/**
 * Whether logging is on for this visitor, which it is unless they switched it
 * off. Anything that logs from the browser checks this first and stays quiet
 * when it's false (see `report-download.ts`). Always true on the server,
 * which can't see the setting.
 */
export function isLoggingEnabled(): boolean {
  if (typeof window === "undefined") return true;
  try {
    return window.localStorage.getItem(LOG_KEY) !== "false";
  } catch {
    return true;
  }
}

/**
 * Where the answer to "Remember this max line length?" is saved, as JSON
 * `true` or `false`. Nothing saved means the question hasn't been answered
 * yet, so the Edit panel asks the first time a length is applied.
 */
export const REMEMBER_LINE_LENGTH_KEY = "lrc.notnick.io:remember-line-length";
/** Where the remembered max line length is saved, as a JSON number. */
export const LINE_LENGTH_KEY = "lrc.notnick.io:line-length";
/** The box takes three digits. */
const LINE_LENGTH_MAX = 999;

/** True or false once answered (here or in Settings); null until then. */
export function rememberLineLengthChoice(): boolean | null {
  if (typeof window === "undefined") return null;
  try {
    const stored = window.localStorage.getItem(REMEMBER_LINE_LENGTH_KEY);
    if (stored === "true") return true;
    if (stored === "false") return false;
  } catch {
    // Storage may be unavailable, and then nothing is remembered.
  }
  return null;
}

/** Saves the answer. Saying no also forgets any length saved before. */
export function setRememberLineLength(remember: boolean) {
  try {
    window.localStorage.setItem(
      REMEMBER_LINE_LENGTH_KEY,
      JSON.stringify(remember),
    );
    if (!remember) window.localStorage.removeItem(LINE_LENGTH_KEY);
  } catch {
    // Ignore storage failures.
  }
  announceSettingsChange();
}

/** The max line length to start the Edit panel with, if one is remembered. */
export function rememberedLineLength(): number | null {
  if (rememberLineLengthChoice() !== true) return null;
  try {
    const saved = Number(window.localStorage.getItem(LINE_LENGTH_KEY));
    // Nothing saved reads as 0, which is out of range like any other junk.
    return Number.isInteger(saved) && saved >= 1 && saved <= LINE_LENGTH_MAX
      ? saved
      : null;
  } catch {
    return null;
  }
}

/** Saves the max line length, for the next time the Edit panel opens. */
export function saveLineLength(length: number) {
  try {
    window.localStorage.setItem(LINE_LENGTH_KEY, JSON.stringify(length));
  } catch {
    // Ignore storage failures.
  }
  announceSettingsChange();
}
