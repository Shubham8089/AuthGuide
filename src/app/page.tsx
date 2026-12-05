import { Library } from "@/components/Library";
import { listApps } from "./_server/backend";

export const dynamic = "force-dynamic";

export default async function Home() {
  const apps = await listApps();
  return (
    <div>
      <section className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">AuthGuide</h1>
        <p className="mt-2 max-w-2xl text-lg text-muted">How hard is it to get your OAuth app approved? Find out before you build.</p>
      </section>
      <Library apps={apps} />
    </div>
  );
}
