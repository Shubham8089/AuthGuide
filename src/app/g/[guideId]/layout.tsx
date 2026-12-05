import { notFound } from "next/navigation";
import { getGuideById } from "../../_server/backend";

// See apps/[slug]/layout.tsx: a layout-level check is what makes unknown ids return a real 404 status.
export default async function GuideLayout({ children, params }: { children: React.ReactNode; params: Promise<{ guideId: string }> }) {
  if (!(await getGuideById((await params).guideId))) notFound();
  return children;
}
