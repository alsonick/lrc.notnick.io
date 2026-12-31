import type { ReactNode } from "react";

/**
 * The page shown when something goes wrong, set out like a song in the
 * synchronizer: the error code is the timestamp of the current line, with
 * faded lines above and below it. Used by the 404 and the error pages.
 */
export function ErrorScreen({
  code,
  title,
  children,
  actions,
}: {
  code: 404 | 500;
  title: string;
  children: ReactNode;
  actions: ReactNode;
}) {
  // 404 reads as 4 minutes and 4 seconds, 500 as 5 minutes.
  const minutes = `0${Math.floor(code / 100)}`;
  const seconds = String(code % 100).padStart(2, "0");

  return (
    <div className="flex flex-1 flex-col items-center justify-center px-4 py-16">
      <div className="w-full max-w-xl">
        <FadedLine className="w-2/5 opacity-40" />
        <FadedLine className="mt-4 w-3/5" />

        <div className="my-8 border-l-4 border-primary pl-5 sm:pl-6">
          <p className="font-mono text-sm font-medium text-muted-foreground">
            <span className="sr-only">Error {code}</span>
            <span aria-hidden>
              [{minutes}:{seconds}.00]
            </span>
          </p>
          <h1 className="mt-2 text-3xl font-black tracking-tight text-balance sm:text-4xl">
            {title}
          </h1>
          <div className="mt-3 text-base leading-relaxed text-muted-foreground">
            {children}
          </div>
          <div className="mt-6 flex flex-wrap gap-2">{actions}</div>
        </div>

        <FadedLine className="w-1/2" />
        <FadedLine className="mt-4 w-1/3 opacity-40" />
      </div>
    </div>
  );
}

/** Stands in for a line of lyrics, like the bars in the logo. */
function FadedLine({ className }: { className: string }) {
  return (
    <div
      aria-hidden
      className={`h-3 rounded-full bg-foreground/10 ${className}`}
    />
  );
}
