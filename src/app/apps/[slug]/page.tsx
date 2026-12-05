import type { Metadata } from "next";
import Link from "next/link";
import { Badge } from "@/components/ui/badge";
import { ChevronDown, ExternalLink } from "lucide-react";
import { notFound } from "next/navigation";
import { GuideView } from "@/components/GuideView";
import { FloatingTailor } from "@/components/FloatingTailor";
import { IntakeForm } from "@/components/IntakeForm";
import { AppLogo } from "@/components/AppLogo";
import { SITE_NAME, clip, sentence } from "@/lib/site";
import { getAppDetail } from "../../_server/backend";

// ISR: rendered on first request, then served from cache and refreshed at most every 60s (and on job completion).
export const revalidate = 60;
export async function generateStaticParams() { return []; }
type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const slug = (await params).slug;
  const d = await getAppDetail(slug);
  if (!d) return { title: "Guide not found", robots: { index: false } };
  const v = d.defaultGuide?.verdict;
  const title = `${d.app.name} OAuth setup guide`;
  const description = clip(
    v ? `${sentence(v.headline)} ${sentence(v.recommendation)}` : d.app.summary ? sentence(d.app.summary) : `How to register an OAuth app with ${d.app.name}: steps, blockers and approval time.`,
    200,
  );
  const url = `/apps/${slug}`;
  return {
    title, description, alternates: { canonical: url },
    openGraph: { type: "article", siteName: SITE_NAME, title: `${title} | ${SITE_NAME}`, description, url },
    twitter: { card: "summary_large_image", title: `${title} | ${SITE_NAME}`, description },
  };
}

export default async function AppPage({ params }: P) {
  const d = await getAppDetail((await params).slug);
  if (!d) notFound();
  const { app, factBase, defaultGuide, followupQuestions } = d;
  return (
    <div>
      <header className="mb-8 flex items-start gap-3 sm:gap-4">
        <AppLogo name={app.name} slug={app.slug} website={app.website} size={52} className="mt-0.5" />
        <div className="min-w-0">
        <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-2xl font-semibold tracking-tight">{app.name}{app.category && <Badge variant="outline" className="font-normal text-muted-foreground">{app.category}</Badge>}</h1>
        <p className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-0 text-sm text-muted-foreground sm:gap-x-4 sm:gap-y-1.5">
          {app.website && <a className="inline-flex min-h-11 min-w-0 max-w-full items-center gap-1 break-all sm:min-h-0 underline underline-offset-2 hover:text-foreground" href={app.website} target="_blank" rel="noopener noreferrer">{app.website.replace(/^https?:\/\//, "")}<ExternalLink className="size-3" aria-hidden /></a>}
          {app.docs_root && <a className="inline-flex min-h-11 min-w-11 items-center justify-center underline sm:min-h-0 underline-offset-2 hover:text-foreground" href={app.docs_root} target="_blank" rel="noopener noreferrer">Docs</a>}
          {app.last_researched_at && <span className="max-sm:py-2.5">{new Date(app.last_researched_at).toLocaleDateString("en", { dateStyle: "medium", timeZone: "UTC" })}</span>}
          {factBase && <span className="max-sm:py-2.5">{factBase.sourcesUsed.length} sources</span>}
        </p>
        </div>
      </header>

      {!defaultGuide ? (
        <p className="rounded-lg border border-border bg-card p-4 text-sm">
          {app.status === "failed" ? "Research for this app did not finish. " : "There is no guide for this app yet. "}
          <Link href="/" className="underline underline-offset-2">Back to the library</Link>
        </p>
      ) : (
        <div className="grid gap-8 pb-20 lg:pb-0 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0 lg:order-1"><GuideView guide={defaultGuide} factBase={factBase} slug={app.slug} /></div>
          <aside className="lg:order-2">
            <details id="tailor" className="group scroll-mt-4 rounded-lg border border-border bg-muted/40 p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
              <summary className="cursor-pointer list-none max-sm:min-h-11">
                <span className="flex items-center justify-between font-semibold">Tailor guide<ChevronDown className="size-4 text-muted-foreground transition-transform group-open:rotate-180" aria-hidden /></span>
                <span className="mt-1 block text-sm font-normal text-muted-foreground group-open:hidden">Answer quick questions to tailor this guide to your app.</span>
              </summary>
              <div className="mt-3"><IntakeForm slug={app.slug} appName={app.name} followups={followupQuestions} /></div>
            </details>
          </aside>
          <FloatingTailor />
        </div>
      )}
    </div>
  );
}
