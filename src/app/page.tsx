import { Library } from "@/components/Library";
import { listApps } from "./_server/backend";

export const dynamic = "force-dynamic";

export default async function Home() {
  const apps = await listApps();
  return <Library apps={apps} />;
}
