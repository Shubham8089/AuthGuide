import Link from "next/link";
import { notFound } from "next/navigation";
import { IntakeForm } from "@/components/IntakeForm";
import { getAppDetail } from "../../../_server/backend";

export const dynamic = "force-dynamic";

export default async function IntakePage({ params }: { params: Promise<{ slug: string }> }) {
  const d = await getAppDetail((await params).slug);
  if (!d) notFound();
  return (
    <div className="mx-auto max-w-xl">
      <Link href={`/apps/${d.app.slug}`} className="text-sm text-muted underline">← {d.app.name} guide</Link>
      <h1 className="mb-4 mt-2 text-2xl font-semibold tracking-tight">Tailor the {d.app.name} guide</h1>
      <IntakeForm slug={d.app.slug} appName={d.app.name} followups={d.followupQuestions} />
    </div>
  );
}
