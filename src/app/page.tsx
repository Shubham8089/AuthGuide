import { ProcessFlow } from "@/components/Flow";
import { Library } from "@/components/Library";
import { Separator } from "@/components/ui/separator";
import { listApps } from "./_server/backend";

export const dynamic = "force-dynamic";

export default async function Home() {
  const apps = await listApps();
  return (
    <div>
      <section className="mb-8">
        <h1 className="text-3xl font-semibold tracking-tight sm:text-4xl">AuthGuide</h1>
        <p className="mt-2 max-w-2xl text-lg text-muted-foreground">OAuth approval, rated before you build.</p>
      </section>
      <Library apps={apps} />
      <Separator className="mt-12" />
      <section className="mt-10">
        <h2 className="mb-4 text-base font-semibold tracking-tight">How it works</h2>
        <ProcessFlow />
      </section>
    </div>
  );
}
