import { Geist_Mono, Inter } from "next/font/google";

const inter = Inter({
  variable: "--font-inter",
  subsets: ["latin"],
});

const geistMono = Geist_Mono({
  variable: "--font-geist-mono",
  subsets: ["latin"],
});

/** Goes on `<html>`. Shared by the layout and the page that stands in for it. */
export const FONT_CLASS = `${inter.variable} ${geistMono.variable}`;
