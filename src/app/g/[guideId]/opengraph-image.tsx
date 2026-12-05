import { getGuideById } from "../../_server/backend";
import { appImage, siteImage, OG_SIZE, OG_TYPE } from "@/lib/og";

export const dynamic = "force-dynamic";
export const alt = "Tailored OAuth plan on AuthGuide";
export const size = OG_SIZE;
export const contentType = OG_TYPE;

export default async function Image({ params }: { params: Promise<{ guideId: string }> }) {
  const r = await getGuideById((await params).guideId);
  if (!r) return siteImage();
  return appImage({
    name: r.app.name, slug: r.app.slug, website: r.app.website, category: r.app.category,
    confidence: r.guide.verdict.confidence, difficulty: r.guide.verdict.difficulty,
    approvalWait: r.guide.verdict.approvalWait,
  });
}
