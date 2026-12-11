import { ArrowUpRight } from "react-feather";

import { buttonVariants } from "@/components/ui/button";
import { social } from "@/lib/social-links";
import { cn } from "@/lib/utils";

/**
 * A box inviting visitors to add the Discord bot to their server, in
 * Discord's blurple (#5865F2). White text on it is about 4.6:1, so it reads.
 */
export function DiscordBotInvite({ className }: { className?: string }) {
  return (
    <section
      aria-labelledby="discord-bot-heading"
      className={cn(
        // The logos stay still on hover, as the global grow-on-hover would make
        // them jump. The button's arrow keeps it, like every other button.
        "relative isolate flex flex-col gap-6 overflow-hidden rounded-2xl [&_svg:not(a_*)]:transform-none bg-linear-to-br from-[#5865F2] via-[#5865F2] to-[#4752C4] p-6 text-white shadow-lg ring-1 ring-black/10 sm:flex-row sm:items-center sm:p-8",
        className,
      )}
    >
      {/* A soft light in the top corner, like the Requests served box. */}
      <div
        aria-hidden
        className="absolute inset-0 -z-10 bg-[radial-gradient(circle_at_15%_0%,rgba(255,255,255,0.3),transparent_55%)]"
      />
      {/* A large, faint logo off the right edge, so the box isn't flat. */}
      <DiscordLogo
        aria-hidden
        className="absolute -right-8 -bottom-10 -z-10 size-48 rotate-12 text-white/10 sm:size-56"
      />

      <div className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-white/15 ring-1 ring-white/25">
        <DiscordLogo aria-hidden className="size-8" />
      </div>

      <div className="min-w-0 flex-1">
        <h2
          id="discord-bot-heading"
          className="text-xl font-black tracking-tight sm:text-2xl"
        >
          Discord Alternative
        </h2>
        <p className="mt-1.5 text-base leading-relaxed text-pretty text-white/90">
          Add our bot to your server and turn .lrc files into .srt subtitles
          in seconds, without leaving Discord. They’re ready for YouTube or
          any video editor you use.
        </p>
      </div>

      <a
        href={social.discordBot.link}
        target="_blank"
        rel="noopener noreferrer"
        className={cn(
          buttonVariants({ size: "lg" }),
          "shrink-0 self-start bg-white font-semibold text-[#5865F2] shadow-sm hover:bg-white/90 sm:self-center",
        )}
      >
        Add LRC Generator Bot
        <ArrowUpRight aria-hidden />
        <span className="sr-only">(opens in a new tab)</span>
      </a>
    </section>
  );
}

/** Discord's logo mark. react-feather doesn't have one. */
function DiscordLogo(props: React.SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill="currentColor" {...props}>
      <path d="M20.317 4.3698a19.7913 19.7913 0 00-4.8851-1.5152.0741.0741 0 00-.0785.0371c-.211.3753-.4447.8648-.6083 1.2495-1.8447-.2762-3.68-.2762-5.4868 0-.1636-.3933-.4058-.8742-.6177-1.2495a.077.077 0 00-.0785-.037 19.7363 19.7363 0 00-4.8852 1.515.0699.0699 0 00-.0321.0277C.5334 9.0458-.319 13.5799.0992 18.0578a.0824.0824 0 00.0312.0561c2.0528 1.5076 4.0413 2.4228 5.9929 3.0294a.0777.0777 0 00.0842-.0276c.4616-.6304.8731-1.2952 1.226-1.9942a.076.076 0 00-.0416-.1057c-.6528-.2476-1.2743-.5495-1.8722-.8923a.077.077 0 01-.0076-.1277c.1258-.0943.2517-.1923.3718-.2914a.0743.0743 0 01.0776-.0105c3.9278 1.7933 8.18 1.7933 12.0614 0a.0739.0739 0 01.0785.0095c.1202.099.246.1981.3728.2924a.077.077 0 01-.0066.1276 12.2986 12.2986 0 01-1.873.8914.0766.0766 0 00-.0407.1067c.3604.698.7719 1.3628 1.225 1.9932a.076.076 0 00.0842.0286c1.961-.6067 3.9495-1.5219 6.0023-3.0294a.077.077 0 00.0313-.0552c.5004-5.177-.8382-9.6739-3.5485-13.6604a.061.061 0 00-.0312-.0286zM8.02 15.3312c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9555-2.4189 2.157-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.9555 2.4189-2.1569 2.4189zm7.9748 0c-1.1825 0-2.1569-1.0857-2.1569-2.419 0-1.3332.9554-2.4189 2.1569-2.4189 1.2108 0 2.1757 1.0952 2.1568 2.419 0 1.3332-.946 2.4189-2.1568 2.4189Z" />
    </svg>
  );
}
