import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { GuideView } from "@/components/GuideView";
import { IntakeForm } from "@/components/IntakeForm";
import { getAppDetail } from "../../_server/backend";

export const dynamic = "force-dynamic";
type P = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const d = await getAppDetail((await params).slug);
  return { title: d ? `${d.app.name} OAuth guide · AuthGuide` : "Not found · AuthGuide" };
}

export default async function AppPage({ params }: P) {
  const d = await getAppDetail((await params).slug);
  if (!d) notFound();
  const { app, factBase, defaultGuide, followupQuestions } = d;
  return (
    <div>
      <header className="mb-6">
        <h1 className="text-2xl font-semibold tracking-tight">{app.name}</h1>
        <p className="mt-1 flex flex-wrap gap-x-4 text-sm text-muted">
          {app.category && <span>{app.category}</span>}
          {app.website && <a className="underline" href={app.website} target="_blank" rel="noopener noreferrer">{app.website.replace(/^https?:\/\//, "")}</a>}
          {app.docs_root && <a className="underline" href={app.docs_root} target="_blank" rel="noopener noreferrer">Docs</a>}
          {app.last_researched_at && <span>Researched {new Date(app.last_researched_at).toLocaleDateString("en", { dateStyle: "medium" })}</span>}
          {factBase && <span>{factBase.sourcesUsed.length} sources</span>}
        </p>
      </header>

      {!defaultGuide ? (
        <p className="rounded-lg border border-border bg-card p-4 text-sm">
          {app.status === "failed" ? "Research for this app failed. " : "No guide is ready yet. "}
          <Link href="/" className="text-accent underline">Back to the library</Link>
        </p>
      ) : (
        <div className="grid gap-8 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <div className="min-w-0 lg:order-1"><GuideView guide={defaultGuide} factBase={factBase} /></div>
          <aside className="lg:order-2">
            <details open className="rounded-lg border border-border bg-card p-4 lg:sticky lg:top-4 lg:max-h-[calc(100vh-2rem)] lg:overflow-y-auto">
              <summary className="font-semibold">Tailor this guide to your case</summary>
              <div className="mt-3"><IntakeForm slug={app.slug} appName={app.name} followups={followupQuestions} /></div>
            </details>
          </aside>
        </div>
      )}
    </div>
  );
}
