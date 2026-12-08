"use client";

import { useEffect } from "react";

import { useLyricsText } from "@/lib/lyrics-store";
import { useLyricsSetAside } from "@/lib/walkthrough";

/**
 * Lyrics only live in memory, so a reload or close would lose them. While
 * there are any, the browser asks first (in its own words: pages can't set
 * the message). Moving between the editor and the synchronizer is left alone.
 */
export function UnsavedLyricsGuard() {
  const text = useLyricsText();
  // During the walkthrough the editor holds the example. The lyrics that
  // would be lost are the visitor's own, put aside until it ends.
  const setAside = useLyricsSetAside();
  const hasLyrics = (setAside ?? text).trim() !== "";

  useEffect(() => {
    if (!hasLyrics) return;
    function onBeforeUnload(event: BeforeUnloadEvent) {
      event.preventDefault();
      // Older browsers only ask when returnValue is set.
      event.returnValue = "";
    }
    window.addEventListener("beforeunload", onBeforeUnload);
    return () => window.removeEventListener("beforeunload", onBeforeUnload);
  }, [hasLyrics]);

  return null;
}
