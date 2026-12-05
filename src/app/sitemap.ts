import type { MetadataRoute } from "next";
import { listApps } from "./_server/backend";
import { baseUrl } from "@/lib/site";

export const dynamic = "force-dynamic";

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const base = baseUrl();
  let apps: Awaited<ReturnType<typeof listApps>> = [];
  try { apps = await listApps(); } catch { /* list unavailable: ship the static pages only */ }
  return [
    { url: base, changeFrequency: "weekly", priority: 1 },
    { url: `${base}/method`, changeFrequency: "monthly", priority: 0.5 },
    ...apps.map((a) => ({ url: `${base}/apps/${a.slug}`, changeFrequency: "weekly" as const, priority: 0.8 })),
  ];
}
