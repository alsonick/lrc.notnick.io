import type { Metadata } from "next";
import Link from "next/link";

import { ErrorScreen } from "@/components/error-screen";
import { buttonVariants } from "@/components/ui/button";

export const metadata: Metadata = {
  title: "Page not found",
  // Null, as leaving it out would inherit the home page's.
  description: null,
  robots: { index: false },
};

export default function NotFound() {
  return (
    <ErrorScreen
      code={404}
      title="There's no page here"
      actions={
        <>
          <Link href="/" className={buttonVariants({ size: "lg" })}>
            Go to the editor
          </Link>
          <Link
            href="/usage"
            className={buttonVariants({ variant: "outline", size: "lg" })}
          >
            See who uses it
          </Link>
        </>
      }
    >
      <p>The link may be out of date, or the address may have a typo in it.</p>
    </ErrorScreen>
  );
}
