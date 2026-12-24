/**
 * Helpers for parsing, transforming and serializing LRC-style lyrics.
 *
 * The editor text is the source of truth: every line may start with one or
 * more `[mm:ss.xx]` time tags. `parseLyrics` turns that text into
 * `LyricLine[]` and `serializeLyrics` turns it back.
 */

export type LyricLine = {
  /** Line text without any leading time tags. */
  text: string;
  /** Position in seconds, or null when the line has not been synchronized. */
  time: number | null;
};

export type TransformResult = {
  text: string;
  /** How many tags / lines were removed or changed. Informational only. */
  count: number;
};

const TIME_TAG = String.raw`\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]`;
const TIME_TAG_RE = new RegExp(TIME_TAG);
const TIME_TAG_GLOBAL_RE = new RegExp(TIME_TAG, "g");
const LEADING_TIME_TAGS_RE = new RegExp(String.raw`^(?:\s*${TIME_TAG})+\s*`);
/** Enhanced-LRC word tags such as `<00:12.34>`. */
const WORD_TAG_GLOBAL_RE = /<\d{1,3}:\d{2}(?:[.:]\d{1,3})?>/g;
/** Metadata lines such as `[ti: Title]`, `[ar: Artist]`, `[offset: 500]`. */
const ID_TAG_LINE_RE =
  /^\s*\[(?:ti|ar|al|au|by|offset|re|ve|length|lr|la|tool|#)\s*:[^\]]*\]\s*$/i;
/** `[offset: +500]`: milliseconds to show every line earlier (later if negative). */
const OFFSET_LINE_RE = /^\s*\[offset\s*:\s*([+-]?\d+)\s*\]\s*$/i;
/** A line that is nothing but a single bracketed group, e.g. `[Chorus]`. */
const BRACKET_ONLY_LINE_RE = /^\s*\[[^[\]]*\]\s*$/;
/** Leftovers that come along when copying lyrics off Genius. */
const GENIUS_JUNK_RE =
  /^\s*(?:you might also like|\d*embed|see .+ liveget tickets.*)\s*$/i;

function toLines(text: string): string[] {
  return text.replace(/\r\n?/g, "\n").split("\n");
}

function pad2(n: number): string {
  return n.toString().padStart(2, "0");
}

/** `mm:ss.xx` (the inside of an LRC tag) for a position in seconds. */
export function formatTime(seconds: number): string {
  const total = Math.max(0, Math.round(seconds * 100));
  const minutes = Math.floor(total / 6000);
  const secs = Math.floor((total % 6000) / 100);
  const hundredths = total % 100;
  return `${pad2(minutes)}:${pad2(secs)}.${pad2(hundredths)}`;
}

/** `mm:ss.d` for a live counter. Tenths keep the display readable. */
export function formatClock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds * 10));
  const minutes = Math.floor(total / 600);
  const secs = Math.floor((total % 600) / 10);
  const tenths = total % 10;
  return `${pad2(minutes)}:${pad2(secs)}.${tenths}`;
}

function tagToSeconds(min: string, sec: string, frac?: string): number {
  const fraction = frac ? Number(`0.${frac}`) : 0;
  return Number(min) * 60 + Number(sec) + fraction;
}

export function parseLyrics(text: string): LyricLine[] {
  return toLines(text).map((line) => {
    const leading = LEADING_TIME_TAGS_RE.exec(line);
    if (!leading) return { text: line.trim(), time: null };
    const first = TIME_TAG_RE.exec(leading[0]);
    return {
      text: line.slice(leading[0].length).trim(),
      time: first ? tagToSeconds(first[1], first[2], first[3]) : null,
    };
  });
}

/**
 * Gives every line one time tag. A line with several (a repeated chorus)
 * becomes one line per tag, each put where it's sung, since `parseLyrics`
 * would keep the first and drop the rest. Other text is returned untouched.
 */
export function expandRepeats(text: string): string {
  const out: { line: string; time: number | null }[] = [];
  const repeats: { line: string; time: number }[] = [];
  for (const line of toLines(text)) {
    const prefix = LEADING_TIME_TAGS_RE.exec(line)?.[0] ?? "";
    const times = Array.from(prefix.matchAll(TIME_TAG_GLOBAL_RE), (match) =>
      tagToSeconds(match[1], match[2], match[3]),
    ).sort((a, b) => a - b);
    if (times.length < 2) {
      out.push({ line, time: times[0] ?? null });
      continue;
    }
    const [first, ...rest] = times.map((time) => ({
      line: `[${formatTime(time)}]${line.slice(prefix.length)}`,
      time,
    }));
    out.push(first);
    repeats.push(...rest);
  }
  if (repeats.length === 0) return text;

  repeats.sort((a, b) => a.time - b.time);
  for (const repeat of repeats) {
    let at = out.findIndex(
      ({ time }) => time !== null && time > repeat.time,
    );
    // Sung last: after every timed line, but before any still without a time.
    if (at === -1) at = out.findLastIndex(({ time }) => time !== null) + 1;
    out.splice(at, 0, repeat);
  }
  return out.map(({ line }) => line).join("\n");
}

function lineToLrc(line: LyricLine): string {
  return line.time === null
    ? line.text
    : `[${formatTime(line.time)}]${line.text}`;
}

/** Round-trips `parseLyrics` output back into editor text. */
export function serializeLyrics(lines: LyricLine[]): string {
  return lines.map(lineToLrc).join("\n");
}

/** Content for a downloadable `.lrc` file. Blank untimed lines are dropped. */
export function buildLrcFile(lines: LyricLine[]): string {
  return (
    lines
      .filter((line) => line.time !== null || line.text !== "")
      .map(lineToLrc)
      .join("\n") + "\n"
  );
}

/** Drops blank lines at both ends of the lyrics. */
export function trimBlankEdges(lines: LyricLine[]): LyricLine[] {
  const isBlank = (line: LyricLine) => line.text === "" && line.time === null;
  let start = 0;
  let end = lines.length;
  while (start < end && isBlank(lines[start])) start += 1;
  while (end > start && isBlank(lines[end - 1])) end -= 1;
  return lines.slice(start, end);
}

export function isSectionHeader(line: string): boolean {
  return (
    BRACKET_ONLY_LINE_RE.test(line) &&
    !TIME_TAG_RE.test(line) &&
    !ID_TAG_LINE_RE.test(line)
  );
}

function tidyBlankLines(lines: string[]): string[] {
  const out: string[] = [];
  for (const line of lines) {
    const blank = line.trim() === "";
    if (blank && (out.length === 0 || out[out.length - 1].trim() === "")) {
      continue;
    }
    out.push(line);
  }
  while (out.length > 0 && out[out.length - 1].trim() === "") out.pop();
  return out;
}

/** Removes `[Verse 1]`, `[Chorus]`… headers and Genius copy-paste leftovers. */
export function stripSections(text: string): TransformResult {
  const kept: string[] = [];
  let count = 0;
  for (const line of toLines(text)) {
    if (isSectionHeader(line) || GENIUS_JUNK_RE.test(line)) {
      count += 1;
      continue;
    }
    kept.push(line);
  }
  return { text: tidyBlankLines(kept).join("\n"), count };
}

/** Removes every time tag (`[mm:ss.xx]`, `<mm:ss.xx>`) and metadata line. */
export function stripTags(text: string): TransformResult {
  const out: string[] = [];
  let count = 0;
  for (const line of toLines(text)) {
    if (ID_TAG_LINE_RE.test(line)) {
      count += 1;
      continue;
    }
    const timeTags = line.match(TIME_TAG_GLOBAL_RE)?.length ?? 0;
    const wordTags = line.match(WORD_TAG_GLOBAL_RE)?.length ?? 0;
    if (timeTags + wordTags === 0) {
      out.push(line);
      continue;
    }
    count += timeTags + wordTags;
    const next = line
      .replace(TIME_TAG_GLOBAL_RE, "")
      .replace(WORD_TAG_GLOBAL_RE, " ")
      .replace(/[ \t]{2,}/g, " ")
      .trim();
    // A line that was only a time tag disappears entirely.
    if (next === "" && line.trim() !== "") continue;
    out.push(next);
  }
  return { text: out.join("\n"), count };
}

/** A parenthesized aside with nothing nested inside it, plus the spaces before it. */
const PAREN_GROUP_RE = /[ \t]*(?:\([^()]*\)|（[^（）]*）)/g;

/**
 * Removes asides in parentheses such as `(Let's go)` while leaving time tags
 * and metadata alone. Innermost groups go first so nested asides are removed
 * too; an unmatched `(` is left as it is. A line that was nothing but an
 * aside disappears entirely, like a tag-only line in `stripTags`.
 */
export function stripParentheses(text: string): TransformResult {
  const out: string[] = [];
  let count = 0;
  for (const line of toLines(text)) {
    if (ID_TAG_LINE_RE.test(line)) {
      out.push(line);
      continue;
    }
    const prefix = LEADING_TIME_TAGS_RE.exec(line)?.[0] ?? "";
    let body = line.slice(prefix.length);
    let removed = 0;
    for (;;) {
      const groups = body.match(PAREN_GROUP_RE);
      if (!groups) break;
      removed += groups.length;
      body = body.replace(PAREN_GROUP_RE, "");
    }
    if (removed === 0) {
      out.push(line);
      continue;
    }
    count += removed;
    const next = body.replace(/[ \t]{2,}/g, " ").trim();
    if (next === "") continue;
    out.push(prefix + next);
  }
  return { text: out.join("\n"), count };
}

/** Changes the case of lyric text while leaving time tags and metadata alone. */
export function changeCase(
  text: string,
  mode: "lower" | "upper",
): TransformResult {
  let count = 0;
  const out = toLines(text).map((line) => {
    if (ID_TAG_LINE_RE.test(line)) return line;
    const prefix = LEADING_TIME_TAGS_RE.exec(line)?.[0] ?? "";
    const body = line.slice(prefix.length);
    const changed = mode === "lower" ? body.toLowerCase() : body.toUpperCase();
    if (changed !== body) count += 1;
    return prefix + changed;
  });
  return { text: out.join("\n"), count };
}

/**
 * Puts case-changed lines back the way they were written in `original`.
 * Lines are matched by their text ignoring case and leading time tags, so
 * stamps added later survive and lines that were edited since are left alone.
 */
export function restoreOriginalCase(text: string, original: string): string {
  const originals = new Map<string, string>();
  for (const line of toLines(original)) {
    if (ID_TAG_LINE_RE.test(line)) continue;
    const prefix = LEADING_TIME_TAGS_RE.exec(line)?.[0] ?? "";
    const body = line.slice(prefix.length);
    const key = body.toLowerCase();
    if (key.trim() !== "" && !originals.has(key)) originals.set(key, body);
  }
  return toLines(text)
    .map((line) => {
      if (ID_TAG_LINE_RE.test(line)) return line;
      const prefix = LEADING_TIME_TAGS_RE.exec(line)?.[0] ?? "";
      const body = line.slice(prefix.length);
      const restored = originals.get(body.toLowerCase());
      return restored === undefined ? line : prefix + restored;
    })
    .join("\n");
}

/** True for LRC metadata such as `[ti: Title]` or `[offset: 500]`. */
export function isMetadataLine(line: string): boolean {
  return ID_TAG_LINE_RE.test(line);
}

/** True for a line that takes a timestamp: it has text and isn't metadata. */
export function isLyric(line: LyricLine): boolean {
  return line.text !== "" && !isMetadataLine(line.text);
}

export function countSyncable(lines: LyricLine[]): number {
  return lines.filter(isLyric).length;
}

export function countSynced(lines: LyricLine[]): number {
  return lines.filter((line) => isLyric(line) && line.time !== null).length;
}

/**
 * Where the stamp that ends the last line is: a time tag on a line of its
 * own, after every line of lyrics. -1 when there's none, and the last line
 * then lasts until the song ends.
 */
export function findEndStamp(lines: readonly LyricLine[]): number {
  for (let index = lines.length - 1; index >= 0; index -= 1) {
    const { text, time } = lines[index];
    // Lyrics or metadata come last, so nothing ends them.
    if (text !== "") return -1;
    if (time !== null) {
      return lines.slice(0, index).some(isLyric) ? index : -1;
    }
  }
  return -1;
}

/**
 * The lyrics with their last line ending at `time`, in seconds, or lasting
 * until the song ends when `time` is null. A stamp that ended it before is
 * replaced, and blank lines after the lyrics are dropped so the new stamp
 * comes straight after them.
 */
export function setEndStamp(
  lines: readonly LyricLine[],
  time: number | null,
): LyricLine[] {
  const at = findEndStamp(lines);
  let keep = at === -1 ? lines.length : at;
  while (keep > 0 && lines[keep - 1].text === "" && lines[keep - 1].time === null) {
    keep -= 1;
  }
  const kept = lines.slice(0, keep);
  return time === null ? kept : [...kept, { text: "", time }];
}

/**
 * Clears the stamps from line `from` on. A stamp ending the last line is
 * removed rather than cleared, or it would stay behind as an empty line.
 */
export function clearStamps(
  lines: readonly LyricLine[],
  from: number,
): LyricLine[] {
  return setEndStamp(lines, null).map((line, index) =>
    index >= from ? { ...line, time: null } : line,
  );
}

/*
 * Raw LRC text, as edited line by line in the export panel. Unlike
 * `parseLyrics`, these keep every time tag on a line and never reformat it.
 */

/** A run of characters in one line of LRC text, for syntax highlighting. */
export type LrcToken = {
  /** `time` is the inside of a leading time tag, `bracket` one of its ends. */
  kind: "text" | "bracket" | "time" | "word" | "meta";
  text: string;
};

/**
 * Splits one line into tokens whose texts join back into exactly that line,
 * so an editor can colour it without moving a single character.
 */
export function tokenizeLrcLine(line: string): LrcToken[] {
  if (ID_TAG_LINE_RE.test(line)) return [{ kind: "meta", text: line }];
  const tokens: LrcToken[] = [];
  const prefix = LEADING_TIME_TAGS_RE.exec(line)?.[0] ?? "";
  // The prefix is nothing but time tags and the spaces around them.
  for (const part of prefix.split(/(\[[^\]]*\])/)) {
    if (part === "") continue;
    if (part.startsWith("[")) {
      tokens.push(
        { kind: "bracket", text: "[" },
        { kind: "time", text: part.slice(1, -1) },
        { kind: "bracket", text: "]" },
      );
    } else {
      tokens.push({ kind: "text", text: part });
    }
  }
  const rest = line.slice(prefix.length);
  let from = 0;
  for (const match of rest.matchAll(WORD_TAG_GLOBAL_RE)) {
    if (match.index > from) {
      tokens.push({ kind: "text", text: rest.slice(from, match.index) });
    }
    tokens.push({ kind: "word", text: match[0] });
    from = match.index + match[0].length;
  }
  if (from < rest.length) tokens.push({ kind: "text", text: rest.slice(from) });
  return tokens;
}

export type LrcLineInfo =
  | { kind: "blank" }
  /** `offset` is in seconds, for an `[offset: …]` line. */
  | { kind: "meta"; offset: number | null }
  /** Text without a time tag. Players skip it. */
  | { kind: "untimed"; text: string }
  /** `text` is empty for a lone time tag, which ends the line before it. */
  | { kind: "timed"; times: number[]; text: string };

export function inspectLrcLine(line: string): LrcLineInfo {
  if (line.trim() === "") return { kind: "blank" };
  if (ID_TAG_LINE_RE.test(line)) {
    const offset = OFFSET_LINE_RE.exec(line);
    return { kind: "meta", offset: offset ? Number(offset[1]) / 1000 : null };
  }
  const prefix = LEADING_TIME_TAGS_RE.exec(line)?.[0] ?? "";
  const text = line
    .slice(prefix.length)
    .replace(WORD_TAG_GLOBAL_RE, " ")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (prefix === "") return { kind: "untimed", text };
  const times = Array.from(prefix.matchAll(TIME_TAG_GLOBAL_RE), (match) =>
    tagToSeconds(match[1], match[2], match[3]),
  );
  return { kind: "timed", times, text };
}

/** A line of LRC text that probably isn't what its author meant. */
export type LrcIssue = {
  /** Index of the line in the text. */
  line: number;
  /** `untimed`: lyric with no time tag. `order`: starts before the line above. */
  kind: "untimed" | "order";
};

export function findLrcIssues(text: string): LrcIssue[] {
  const issues: LrcIssue[] = [];
  let previous = -Infinity;
  toLines(text).forEach((line, index) => {
    const info = inspectLrcLine(line);
    if (info.kind === "untimed") {
      issues.push({ line: index, kind: "untimed" });
    } else if (info.kind === "timed") {
      // A line may carry several tags (a repeated chorus); its first
      // appearance is what has to follow the timed line above it. Comparing
      // with that line alone flags one line per mistyped stamp, not every
      // line after it.
      const first = Math.min(...info.times);
      if (first < previous) issues.push({ line: index, kind: "order" });
      previous = first;
    }
  });
  return issues;
}

/**
 * Content for a downloadable `.lrc` file from raw LRC text. Like
 * `buildLrcFile`, blank lines are dropped; every other line stays as written.
 */
export function buildLrcFileFromText(text: string): string {
  const kept = toLines(text)
    .map((line) => line.trim())
    .filter((line) => line !== "");
  return kept.length === 0 ? "" : `${kept.join("\n")}\n`;
}
