"use client";

import { useId, useState, type ReactNode } from "react";
import { Bar, BarChart, XAxis } from "recharts";
import { toast } from "sonner";

import { Key } from "@/components/keycap";
import { Button } from "@/components/ui/button";
import {
  type ChartConfig,
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
} from "@/components/ui/chart";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import {
  Sheet,
  SheetContent,
  SheetHeader,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import { Slider } from "@/components/ui/slider";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import {
  Tooltip,
  TooltipContent,
  TooltipTrigger,
} from "@/components/ui/tooltip";
import { cn } from "@/lib/utils";

const CHART_CONFIG = {
  lines: { label: "Lines", color: "var(--chart-brand)" },
} satisfies ChartConfig;

/** Made up, only to have something to draw. */
const CHART_DATA = [
  { part: "Intro", lines: 2 },
  { part: "Verse", lines: 8 },
  { part: "Chorus", lines: 6 },
  { part: "Bridge", lines: 4 },
  { part: "Outro", lines: 3 },
];

const COUNTDOWNS = [
  { value: "0", label: "No countdown" },
  { value: "3", label: "3 seconds" },
  { value: "5", label: "5 seconds" },
];

/**
 * Every shadcn component the site uses, working, on the Branding page. They
 * are the real ones from `components/ui`, so a change there shows here too.
 * Add a card when the site starts using another. Nothing done here is saved.
 */
export function ComponentGallery() {
  const id = useId();
  const [volume, setVolume] = useState(0.6);

  return (
    // The chart takes two columns of three, so the last row comes out full.
    <ul className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
      <Example name="Button">
        <div className="flex flex-wrap justify-center gap-2">
          <Button>Default</Button>
          <Button variant="outline">Outline</Button>
          <Button variant="ghost">Ghost</Button>
          <Button variant="destructive">Destructive</Button>
        </div>
      </Example>

      <Example name="Chart" className="lg:col-span-2">
        <ChartContainer
          config={CHART_CONFIG}
          className="aspect-auto h-36 w-full"
        >
          <BarChart data={CHART_DATA}>
            <XAxis
              dataKey="part"
              tickLine={false}
              axisLine={false}
              tickMargin={8}
            />
            <ChartTooltip
              cursor={{ radius: 4 }}
              content={<ChartTooltipContent hideIndicator />}
            />
            <Bar
              dataKey="lines"
              fill="var(--color-lines)"
              radius={[4, 4, 0, 0]}
              maxBarSize={40}
            />
          </BarChart>
        </ChartContainer>
      </Example>

      <Example name="Dialog">
        <Dialog>
          <DialogTrigger render={<Button variant="outline" />}>
            Open dialog
          </DialogTrigger>
          <DialogContent>
            <DialogHeader>
              <DialogTitle>Dialog</DialogTitle>
              <DialogDescription>
                For a short task or a question, on top of the page.
              </DialogDescription>
            </DialogHeader>
            <DialogFooter>
              <DialogClose render={<Button />}>Done</DialogClose>
            </DialogFooter>
          </DialogContent>
        </Dialog>
      </Example>

      <Example name="Dropdown menu">
        <DropdownMenu>
          <DropdownMenuTrigger render={<Button variant="outline" />}>
            Open menu
          </DropdownMenuTrigger>
          <DropdownMenuContent className="w-40">
            <DropdownMenuItem>Text (.txt)</DropdownMenuItem>
            <DropdownMenuItem>Synced lyrics (.lrc)</DropdownMenuItem>
            <DropdownMenuItem disabled>Subtitles (.srt)</DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
      </Example>

      <Example name="Input">
        <Input placeholder="Song title" aria-label="Example input" />
      </Example>

      <Example name="Kbd">
        <div className="flex gap-1.5">
          <Key name="Enter" />
          <Key name="Space" />
          <Key name="P" />
        </div>
      </Example>

      <Example name="Label">
        <div className="w-full space-y-2">
          <Label htmlFor={`${id}-name`} required>
            Name
          </Label>
          <Input id={`${id}-name`} placeholder="Name" autoComplete="off" />
        </div>
      </Example>

      <Example name="Select">
        <Select defaultValue="3" items={COUNTDOWNS}>
          <SelectTrigger aria-label="Example select" className="w-40">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            {COUNTDOWNS.map((option) => (
              <SelectItem key={option.value} value={option.value}>
                {option.label}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      </Example>

      <Example name="Sheet">
        <Sheet>
          <SheetTrigger render={<Button variant="outline" />}>
            Open sheet
          </SheetTrigger>
          <SheetContent>
            <SheetHeader>
              <SheetTitle>Sheet</SheetTitle>
            </SheetHeader>
          </SheetContent>
        </Sheet>
      </Example>

      <Example name="Slider">
        <Slider
          value={volume}
          onValueChange={setVolume}
          min={0}
          max={1}
          step={0.01}
          largeStep={0.1}
          format={{ style: "percent" }}
          aria-label="Example slider"
          className="max-w-48"
        />
      </Example>

      <Example name="Switch">
        <div className="flex gap-4">
          <Switch defaultChecked aria-label="Example switch, on at first" />
          <Switch aria-label="Example switch, off at first" />
        </div>
      </Example>

      <Example name="Textarea">
        <Textarea
          placeholder="Write something"
          aria-label="Example text area"
          className="max-h-32"
        />
      </Example>

      <Example name="Toast">
        <Button
          variant="outline"
          onClick={() => toast.success("This is a toast")}
        >
          Show toast
        </Button>
      </Example>

      <Example name="Tooltip">
        <Tooltip>
          <TooltipTrigger render={<Button variant="outline" />}>
            Hover over me
          </TooltipTrigger>
          <TooltipContent>This is a tooltip</TooltipContent>
        </Tooltip>
      </Example>
    </ul>
  );
}

/** One component in a card, with its name underneath like the logos have. */
function Example({
  name,
  className,
  children,
}: {
  name: string;
  className?: string;
  children: ReactNode;
}) {
  return (
    <li
      className={cn(
        "flex flex-col overflow-hidden rounded-xl border bg-card",
        className,
      )}
    >
      <div className="flex min-h-44 flex-1 items-center justify-center p-5">
        {children}
      </div>
      <h3 className="border-t px-4 py-3 font-semibold">{name}</h3>
    </li>
  );
}
