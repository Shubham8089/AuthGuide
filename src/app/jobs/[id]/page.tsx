import { JobTimeline } from "@/components/JobTimeline";

export const metadata = { title: "Researching", robots: { index: false } };

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-2xl font-semibold tracking-tight">Researching this app</h1>
      <p className="mb-6 mt-1 text-sm text-muted-foreground">This usually takes about 3 minutes. Keep this tab open.</p>
      <JobTimeline jobId={id} />
    </div>
  );
}
