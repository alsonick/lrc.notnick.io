"use client";

import { useEffect } from "react";
import Link from "next/link";

import { ErrorScreen } from "@/components/error-screen";
import { Button, buttonVariants } from "@/components/ui/button";
import { useLyricsText } from "@/lib/lyrics-store";
import { useLyricsSetAside } from "@/lib/walkthrough";

/** Shown in place of a page that broke. The header and footer stay. */
export default function ErrorPage({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  const text = useLyricsText();
  // During the walkthrough the visitor's own lyrics are the ones put aside.
  const setAside = useLyricsSetAside();
  const hasLyrics = (setAside ?? text).trim() !== "";

  useEffect(() => {
    console.error(error);
  }, [error]);

  return (
    <ErrorScreen
      code={500}
      title="Something went wrong"
      actions={
        <>
          <Button size="lg" onClick={() => retry()}>
            Try again
          </Button>
          <Link
            href="/"
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            Go to the editor
          </Link>
        </>
      }
    >
      <p>
        This page ran into a problem.
        {/* They only live in memory, so a reload is the one thing to avoid. */}
        {hasLyrics &&
          " Your lyrics are still here, as long as you don't reload or close this tab."}
      </p>
    </ErrorScreen>
  );
}
