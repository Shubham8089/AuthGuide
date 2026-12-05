"use client";
import Link from "next/link";
import { Button, buttonVariants } from "@/components/ui/button";

export default function ErrorPage({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div role="alert" className="mx-auto flex max-w-md flex-col items-start py-16">
      <h1 className="text-3xl font-semibold tracking-tight">This page did not load</h1>
      <p className="mt-3 text-muted-foreground">Something broke on our side. Try again, and if it keeps happening, come back in a few minutes.</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Button onClick={reset}>Try again</Button>
        <Link href="/" className={buttonVariants({ variant: "outline" })}>Back to the library</Link>
      </div>
    </div>
  );
}
