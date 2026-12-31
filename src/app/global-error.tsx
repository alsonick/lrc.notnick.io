"use client";

import { useEffect, useLayoutEffect } from "react";

import { ErrorScreen } from "@/components/error-screen";
import { Button, buttonVariants } from "@/components/ui/button";
import { SITE_NAME } from "@/lib/constants";
import { FONT_CLASS } from "@/lib/fonts";
import { readTheme } from "@/lib/settings";

import "./globals.css";

/**
 * The last resort, for when the layout itself breaks. It replaces the whole
 * document, so it brings its own styles, fonts and theme, and has no header
 * or footer: one of those may be what broke.
 */
export default function GlobalError({
  error,
  retry,
}: {
  error: unknown;
  retry: () => void;
}) {
  useEffect(() => {
    console.error(error);
  }, [error]);

  // The theme provider is part of the layout, so the theme is set by hand.
  useLayoutEffect(() => {
    const theme = readTheme();
    const isDark =
      theme === "dark" ||
      (theme === "system" &&
        window.matchMedia("(prefers-color-scheme: dark)").matches);
    document.documentElement.classList.toggle("dark", isDark);
  }, []);

  return (
    <html
      lang="en"
      suppressHydrationWarning
      className={`${FONT_CLASS} h-full antialiased`}
    >
      <body className="flex min-h-full flex-col bg-canvas text-foreground">
        <title>{`Something went wrong · ${SITE_NAME}`}</title>
        <main className="flex flex-1 flex-col">
          <ErrorScreen
            code={500}
            title="Something went wrong"
            actions={
              <>
                <Button size="lg" onClick={() => retry()}>
                  Try again
                </Button>
                {/* A plain link: a full load is the surest way to recover. */}
                {/* eslint-disable-next-line @next/next/no-html-link-for-pages */}
                <a
                  href="/"
                  className={buttonVariants({ variant: "outline", size: "lg" })}
                >
                  Go to the editor
                </a>
              </>
            }
          >
            <p>{SITE_NAME} ran into a problem and couldn&apos;t load.</p>
          </ErrorScreen>
        </main>
      </body>
    </html>
  );
}
