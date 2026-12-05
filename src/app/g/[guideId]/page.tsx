import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { notFound } from "next/navigation";
import { CopyLinkButton } from "@/components/CopyButton";
import { CORE_QUESTIONS } from "@/components/intake-schema";
import { GuideView } from "@/components/GuideView";
import { AppLogo } from "@/components/AppLogo";
import { SITE_NAME, clip, sentence } from "@/lib/site";
import { getGuideById } from "../../_server/backend";

export const revalidate = 60;
export async function generateStaticParams() { return []; }
type P = { params: Promise<{ guideId: string }> };

export async function generateMetadata({ params }: P): Promise<Metadata> {
  const id = (await params).guideId;
  const r = await getGuideById(id);
  if (!r) return { title: "Guide not found", robots: { index: false } };
  const v = r.guide.verdict;
  const title = `${r.app.name} OAuth setup guide`;
  const description = clip(`${sentence(v.headline)} ${sentence(v.recommendation)}`, 200);
  const url = `/g/${id}`;
  return {
    title, description, robots: { index: false, follow: true }, alternates: { canonical: url },
    openGraph: { type: "article", siteName: SITE_NAME, title: `${title} | ${SITE_NAME}`, description, url },
    twitter: { card: "summary_large_image", title: `${title} | ${SITE_NAME}`, description },
  };
}

function chips(intake: unknown): string[] {
  if (!intake || typeof intake !== "object") return [];
  const out: string[] = [];
  for (const [id, val] of Object.entries(intake as Record<string, string | string[]>)) {
    const q = CORE_QUESTIONS.find((c) => c.id === id);
    for (const v of Array.isArray(val) ? val : [val]) out.push(q?.options.find((o) => o.value === v)?.label ?? v.replaceAll("_", " "));
  }
  return out;
}

export default async function SharedGuide({ params }: P) {
  const r = await getGuideById((await params).guideId);
  if (!r) notFound();
  const tags = chips(r.guide.intake);
  return (
    <div>
      <Link href={`/apps/${r.app.slug}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" aria-hidden />{r.app.name}</Link>
      <div className="mb-6 mt-2 flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-4">
          <AppLogo name={r.app.name} slug={r.app.slug} website={r.app.website} size={48} className="mt-0.5" />
          <div className="min-w-0">
          <h1 className="flex flex-wrap items-center gap-x-3 gap-y-1 text-2xl font-semibold tracking-tight">{r.app.name} plan{r.app.category && <Badge variant="outline" className="font-normal text-muted-foreground">{r.app.category}</Badge>}</h1>
          {tags.length > 0 ? (
            <p className="mt-2 flex flex-wrap items-center gap-1.5 text-sm">
              <span className="text-muted-foreground">For:</span>
              {tags.map((t, i) => <Badge key={i} variant="outline">{t}</Badge>)}
            </p>
          ) : <p className="mt-1 text-sm text-muted-foreground">General guide.</p>}
          </div>
        </div>
        <CopyLinkButton />
      </div>
      <GuideView guide={r.guide} factBase={r.factBase} slug={r.app.slug} guideId={(await params).guideId} />
    </div>
  );
}
