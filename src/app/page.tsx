import { ProcessFlow } from "@/components/Flow";
import { Library } from "@/components/Library";
import { listApps } from "./_server/backend";

export const dynamic = "force-dynamic";

export default async function Home() {
  const apps = await listApps();
  return (
    <div>
      <section className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">AuthGuide</h1>
        <p className="mt-2 max-w-2xl text-lg text-muted">OAuth approval, rated before you build.</p>
      </section>
      <Library apps={apps} />
      <section className="mt-10">
        <h2 className="mb-3 text-lg font-semibold tracking-tight">How it works</h2>
        <ProcessFlow />
      </section>
    </div>
  );
}
