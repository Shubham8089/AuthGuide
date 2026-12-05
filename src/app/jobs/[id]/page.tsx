import { JobTimeline } from "@/components/JobTimeline";

export const metadata = { title: "Researching · AuthGuide" };

export default async function JobPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-2xl font-semibold tracking-tight">Researching…</h1>
      <p className="mb-6 mt-1 text-sm text-muted">The agent reads official docs and community threads, then verifies every quote. This takes about 3 to 4 minutes.</p>
      <JobTimeline jobId={id} />
    </div>
  );
}
