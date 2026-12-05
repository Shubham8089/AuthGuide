import { notFound } from "next/navigation";
import { getAppDetail } from "../../_server/backend";

// Unknown slugs must answer HTTP 404. The page sits under loading.tsx (streamed inside Suspense), so by the time the
// page calls notFound() the 200 status has been sent. The layout runs before streaming starts; getAppDetail is
// React-cached, so the page and metadata reuse this read.
export default async function AppLayout({ children, params }: { children: React.ReactNode; params: Promise<{ slug: string }> }) {
  if (!(await getAppDetail((await params).slug))) notFound();
  return children;
}
