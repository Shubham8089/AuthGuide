import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { notFound } from "next/navigation";
import { IntakeForm } from "@/components/IntakeForm";
import { getAppDetail } from "../../../_server/backend";

export const revalidate = 60;
export async function generateStaticParams() { return []; }

export default async function IntakePage({ params }: { params: Promise<{ slug: string }> }) {
  const d = await getAppDetail((await params).slug);
  if (!d) notFound();
  return (
    <div className="mx-auto max-w-xl">
      <Link href={`/apps/${d.app.slug}`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground"><ArrowLeft className="size-3.5" aria-hidden />{d.app.name}</Link>
      <h1 className="mb-4 mt-2 text-2xl font-semibold tracking-tight">Tailor {d.app.name}</h1>
      <IntakeForm slug={d.app.slug} appName={d.app.name} followups={d.followupQuestions} />
    </div>
  );
}
