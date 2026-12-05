import type { Metadata } from "next";
import Link from "next/link";
import { GeistSans } from "geist/font/sans";
import { GeistMono } from "geist/font/mono";
import { ShieldCheck } from "lucide-react";
import "./globals.css";

export const metadata: Metadata = {
  title: "AuthGuide",
  description: "OAuth approval, rated before you build.",
};

const navLink = "rounded-md px-2.5 py-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground";

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${GeistSans.variable} ${GeistMono.variable}`} style={{ colorScheme: "light" }}>
      <body className="flex min-h-screen flex-col">
        <header className="border-b border-border">
          <div className="mx-auto flex max-w-6xl items-center justify-between px-4 py-3">
            <Link href="/" className="flex items-center gap-2 font-semibold tracking-tight">
              <ShieldCheck className="size-5" strokeWidth={1.75} aria-hidden />
              AuthGuide
            </Link>
            <nav className="flex gap-1 text-sm">
              <Link href="/" className={navLink}>Library</Link>
              <Link href="/method" className={navLink}>Method</Link>
            </nav>
          </div>
        </header>
        <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-10">{children}</main>
        <footer className="border-t border-border">
          <div className="mx-auto max-w-6xl px-4 py-6 text-xs text-muted-foreground">
            Cited and rated. Verify critical details.
          </div>
        </footer>
      </body>
    </html>
  );
}
