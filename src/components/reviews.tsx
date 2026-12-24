import Image from "next/image";
import { ArrowUpRight } from "react-feather";

import { cn } from "@/lib/utils";

/**
 * What people have said about the site, in their own words, with their
 * pictures from `public/reviews`. Days are written like "2026-11-14".
 */
const REVIEWS = [
  {
    username: "Ok-Question3862",
    image: "/reviews/profileIcon_yrpwftchcb391.jpeg.webp",
    text: "I used it for one of the songs I listen to fairly often. Couldn't find an lrc made for it already. It works great, thanks for making it.",
    day: "2026-11-14",
    source: "Reddit",
    link: "https://www.reddit.com/r/SideProject/s/kgfkHj6MBW",
  },
];

/** "November 14, 2026". In UTC, so the day is the same wherever it's built. */
function formatReviewDay(day: string): string {
  return new Date(`${day}T00:00:00Z`).toLocaleDateString("en-US", {
    dateStyle: "long",
    timeZone: "UTC",
  });
}

/** The reviews, one card each, with a link to where each was posted. */
export function Reviews({ className }: { className?: string }) {
  return (
    <ul className={cn("grid gap-4", className)}>
      {REVIEWS.map((review) => (
        <li key={review.link}>
          <figure className="rounded-2xl border bg-card p-6 shadow-xs sm:p-8">
            <blockquote
              cite={review.link}
              className="max-w-208 text-base leading-relaxed text-pretty sm:text-lg"
            >
              <p>“{review.text}”</p>
            </blockquote>
            <figcaption className="mt-6 flex flex-wrap items-center gap-x-6 gap-y-4">
              <div className="flex min-w-0 items-center gap-3">
                {/* No alt text, as the name is right beside it. */}
                <Image
                  src={review.image}
                  alt=""
                  width={44}
                  height={44}
                  className="size-11 shrink-0 rounded-full object-cover ring-1 ring-foreground/10"
                />
                <div className="min-w-0">
                  <p className="font-semibold wrap-break-word">
                    {review.username}
                  </p>
                  <time
                    dateTime={review.day}
                    className="block text-sm text-muted-foreground"
                  >
                    {formatReviewDay(review.day)}
                  </time>
                </div>
              </div>
              <a
                href={review.link}
                target="_blank"
                rel="noopener noreferrer"
                className="group inline-flex min-h-6 items-center gap-1 rounded-xs text-sm font-medium underline underline-offset-3 outline-none transition-colors hover:text-green-700 focus-visible:ring-3 focus-visible:ring-ring sm:ml-auto dark:hover:text-primary"
              >
                View on {review.source}
                {/* Nudges outward on hover, like the footer's links. */}
                <ArrowUpRight
                  aria-hidden
                  className="size-4 [transition:translate_500ms_var(--ease-spring)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5 group-focus-visible:translate-x-0.5 group-focus-visible:-translate-y-0.5 motion-reduce:transition-none"
                />
                <span className="sr-only">
                  {" "}
                  – review by {review.username} (opens in a new tab)
                </span>
              </a>
            </figcaption>
          </figure>
        </li>
      ))}
    </ul>
  );
}
