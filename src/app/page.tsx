import { Library } from "@/components/Library";
import { listApps, type AppSummary } from "./_server/backend";

// ISR: cached and refreshed at most every 60s (and right after a generation job completes).
export const revalidate = 60;

export default async function Home() {
  let apps: AppSummary[] = [];
  try {
    apps = await listApps();
  } catch (e) {
    // The build must not need the database: with no DB configured, prerender an empty library (revalidated on first real request window).
    if (process.env.NEXT_PHASE !== "phase-production-build") throw e;
  }
  return <Library apps={apps} />;
}
