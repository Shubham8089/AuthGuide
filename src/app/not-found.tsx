import Link from "next/link";
import { buttonVariants } from "@/components/ui/button";

export const metadata = { title: "Page not found", robots: { index: false } };

export default function NotFound() {
  return (
    <div className="mx-auto flex max-w-md flex-col items-start py-16">
      <p className="text-sm font-medium text-muted-foreground">404</p>
      <h1 className="mt-2 text-3xl font-semibold tracking-tight">This page does not exist</h1>
      <p className="mt-3 text-muted-foreground">The link may be old, or the guide was never researched. Search the library for the app you need.</p>
      <div className="mt-6 flex flex-wrap gap-2">
        <Link href="/" className={buttonVariants()}>Back to the library</Link>
        <Link href="/method" className={buttonVariants({ variant: "outline" })}>How guides are made</Link>
      </div>
    </div>
  );
}
