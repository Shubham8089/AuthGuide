import { getAppDetail } from "../../_server/backend";
import { appImage, siteImage, OG_SIZE, OG_TYPE } from "@/lib/og";

export const dynamic = "force-dynamic";
export const alt = "OAuth setup guide on AuthGuide";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const d = await getAppDetail((await params).slug);
  if (!d) return siteImage();
  const { app, defaultGuide } = d;
  return appImage({
    name: app.name, slug: app.slug, website: app.website, category: app.category,
    confidence: app.overall_confidence, difficulty: app.difficulty,
    approvalWait: defaultGuide?.verdict.approvalWait ?? app.approval_wait ?? null,
  });
}
