"use client";

import { useRef, useState, type ReactNode } from "react";
import Link from "next/link";
import { Settings } from "react-feather";
import { toast } from "sonner";

import { DecorationPicker } from "@/components/decoration-picker";
import { ThemePicker } from "@/components/theme-picker";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { usePersistedState } from "@/hooks/use-persisted-state";
import { playClick } from "@/lib/click-sound";
import { currentDecoration } from "@/lib/decorations";
import {
  announceSettingsChange,
  areDecorationsEnabled,
  areShortcutsEnabled,
  CLICK_SOUND_KEY,
  CLICK_VOLUME_KEY,
  CLICK_VOLUME_MIN,
  clickVolume,
  DECORATION_OPACITY_KEY,
  DECORATION_OPACITY_MIN,
  decorationOpacity,
  DECORATIONS_KEY,
  isClickSoundEnabled,
  isLoggingEnabled,
  LOG_KEY,
  readTheme,
  rememberedLineLength,
  rememberLineLengthChoice,
  setRememberLineLength,
  SHORTCUTS_KEY,
} from "@/lib/settings";

/** Every setting as it stands, to tell whether any of them was changed. */
function readSettings(): string {
  return `${readTheme()} ${isLoggingEnabled()} ${areShortcutsEnabled()} ${areDecorationsEnabled()} ${decorationOpacity()} ${currentDecoration()} ${isClickSoundEnabled()} ${clickVolume()} ${rememberLineLengthChoice()}`;
}

/** Header button that opens the app's settings. Each one applies as it's changed. */
export function SettingsDialog({ className }: { className?: string }) {
  const [open, setOpen] = useState(false);
  /** The settings as they were when the dialog opened. */
  const opened = useRef("");

  function changeOpen(next: boolean) {
    if (next) opened.current = readSettings();
    setOpen(next);
  }

  /** Settings apply as they're changed; Done says so if any were. */
  function confirmChanges() {
    if (readSettings() !== opened.current) {
      toast.success("Your changes have been applied");
    }
  }

  return (
    <Dialog open={open} onOpenChange={changeOpen}>
      <DialogTrigger
        render={
          <Button
            variant="ghost"
            size="icon"
            aria-label="Settings"
            className={className}
          />
        }
      >
        <Settings aria-hidden />
      </DialogTrigger>
      {/* Scrolls inside itself when the window is too short for every setting. */}
      <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto sm:max-w-md">
        {/* The line under the title runs edge to edge, like the footer's. */}
        <DialogHeader className="-mx-4 border-b px-4 pb-4">
          <DialogTitle>Settings</DialogTitle>
        </DialogHeader>
        <SettingsList onNavigate={() => setOpen(false)} />
        <DialogFooter>
          <DialogClose render={<Button />} onClick={confirmChanges}>
            Done
          </DialogClose>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/**
 * The settings themselves. Kept apart from the dialog so it only mounts once
 * the dialog opens: saved values are read from the browser, which the server
 * render can't do. `onNavigate` runs when a link in it takes this tab to
 * another page, since the header (and so the dialog) would otherwise stay put
 * while the page under it changes.
 */
function SettingsList({ onNavigate }: { onNavigate: () => void }) {
  const [logging, setLogging] = usePersistedState(LOG_KEY, true);
  const [shortcuts, setShortcuts] = usePersistedState(SHORTCUTS_KEY, true);
  const [decorations, setDecorations] = usePersistedState(
    DECORATIONS_KEY,
    true,
  );
  const [opacity, setOpacity] = usePersistedState(DECORATION_OPACITY_KEY, 1);
  const [sound, setSound] = usePersistedState(CLICK_SOUND_KEY, true);
  const [volume, setVolume] = usePersistedState(CLICK_VOLUME_KEY, 1);
  const [rememberLength, setRememberLength] = useState(
    () => rememberLineLengthChoice() === true,
  );
  // The panel that saves it can't be used while this dialog is open.
  const [savedLength, setSavedLength] = useState(rememberedLineLength);

  return (
    <div className="divide-y">
      <div className="space-y-2.5 pb-4">
        <SettingText
          id="settings-theme"
          title="Theme"
          hint="Light, dark, or whatever your device is set to."
        />
        <ThemePicker aria-labelledby="settings-theme" />
      </div>
      {/* A label, so the whole row flips the switch. */}
      <label className="flex cursor-pointer items-center justify-between gap-4 py-4">
        <SettingText
          id="settings-log"
          hintId="settings-log-hint"
          title="Log"
          hint={
            <>
              We only collect usage statistics. Read our{" "}
              <Link
                href="/privacy"
                onNavigate={onNavigate}
                className="rounded-xs underline underline-offset-3 outline-none transition-colors hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring"
              >
                Privacy policy
              </Link>
              {" "}
              for more information on the data we collect.
            </>
          }
        />
        {/* Named by the title alone; the hint, with its link, is the description. */}
        <Switch
          checked={logging}
          onCheckedChange={setLogging}
          aria-labelledby="settings-log"
          aria-describedby="settings-log-hint"
        />
      </label>
      {/* For speech input, where a stray word would otherwise press a key. */}
      <label className="flex cursor-pointer items-center justify-between gap-4 py-4">
        <SettingText
          id="settings-shortcuts"
          hintId="settings-shortcuts-hint"
          title="Shortcuts"
          hint="Enable keyboard shortcuts?"
        />
        <Switch
          checked={shortcuts}
          onCheckedChange={(on) => {
            setShortcuts(on);
            announceSettingsChange();
          }}
          aria-labelledby="settings-shortcuts"
          aria-describedby="settings-shortcuts-hint"
        />
      </label>
      {/* For people who always want the same max line length on subtitles.
          The Edit panel asks the first time, and this is where to change
          that answer. */}
      <label className="flex cursor-pointer items-center justify-between gap-4 py-4">
        <SettingText
          id="settings-line-length"
          hintId="settings-line-length-hint"
          title="Line Length"
          hint={
            rememberLength && savedLength !== null
              ? `Remember the subtitles' max line length? Saved: ${savedLength} characters.`
              : "Remember the subtitles' max line length?"
          }
        />
        <Switch
          checked={rememberLength}
          onCheckedChange={(on) => {
            setRememberLength(on);
            setRememberLineLength(on);
            // Switching it off forgets the length too.
            if (!on) setSavedLength(null);
          }}
          aria-labelledby="settings-line-length"
          aria-describedby="settings-line-length-hint"
        />
      </label>
      <div className="space-y-3 py-4">
        {/* The pumpkins and the snow never stop on their own. */}
        <label className="flex cursor-pointer items-center justify-between gap-4">
          <SettingText
            id="settings-decorations"
            hintId="settings-decorations-hint"
            title="Decorations"
            hint="Show seasonal decorations?"
          />
          <Switch
            checked={decorations}
            onCheckedChange={(on) => {
              setDecorations(on);
              announceSettingsChange();
            }}
            aria-labelledby="settings-decorations"
            aria-describedby="settings-decorations-hint"
          />
        </label>
        {/* Applied as it's dragged, so the change shows behind the dialog. */}
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>Opacity</span>
          <Slider
            value={opacity}
            onValueChange={(value) => {
              setOpacity(value);
              announceSettingsChange();
            }}
            min={DECORATION_OPACITY_MIN}
            max={1}
            step={0.05}
            largeStep={0.2}
            format={{ style: "percent" }}
            disabled={!decorations}
            aria-label="Decorations opacity"
            className="flex-1 **:data-[slot=slider-indicator]:bg-green-600 **:data-[slot=slider-thumb]:ring-foreground/60 **:data-[slot=slider-track]:bg-foreground/45"
          />
          <span className="w-9 text-right tabular-nums">
            {Math.round(opacity * 100)}%
          </span>
        </div>
        <DecorationPicker
          enabled={decorations}
          onEnabledChange={(on) => {
            setDecorations(on);
            announceSettingsChange();
          }}
        />
      </div>
      <div className="space-y-3 pt-4">
        <label className="flex cursor-pointer items-center justify-between gap-4">
          <SettingText
            id="settings-sound"
            hintId="settings-sound-hint"
            title="Sound"
            hint="Play a click when changing pages?"
          />
          <Switch
            checked={sound}
            onCheckedChange={(on) => {
              setSound(on);
              // Switching it on says what it sounds like.
              if (on) playClick({ force: true });
            }}
            aria-labelledby="settings-sound"
            aria-describedby="settings-sound-hint"
          />
        </label>
        <div className="flex items-center gap-3 text-xs text-muted-foreground">
          <span>Volume</span>
          <Slider
            value={volume}
            onValueChange={setVolume}
            // Once the thumb is let go, a click at the new level.
            onValueCommitted={() => playClick()}
            min={CLICK_VOLUME_MIN}
            max={1}
            step={0.05}
            largeStep={0.2}
            format={{ style: "percent" }}
            disabled={!sound}
            aria-label="Click volume"
            className="flex-1 **:data-[slot=slider-indicator]:bg-green-600 **:data-[slot=slider-thumb]:ring-foreground/60 **:data-[slot=slider-track]:bg-foreground/45"
          />
          <span className="w-9 text-right tabular-nums">
            {Math.round(volume * 100)}%
          </span>
        </div>
      </div>
    </div>
  );
}

function SettingText({
  id,
  hintId,
  title,
  hint,
}: {
  id?: string;
  hintId?: string;
  title: string;
  hint: ReactNode;
}) {
  return (
    <span className="block min-w-0 space-y-0.5">
      <span id={id} className="block text-sm font-medium">
        {title}
      </span>
      <span id={hintId} className="block text-xs text-muted-foreground">
        {hint}
      </span>
    </span>
  );
}
