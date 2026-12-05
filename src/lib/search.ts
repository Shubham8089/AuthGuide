// Brave Search wrapper with ~1s spacing and 429 retry (specs §26 #6).
const ENDPOINT = "https://api.search.brave.com/res/v1/web/search";
const MIN_GAP_MS = 1100;

let lastCall = 0;
let chain: Promise<unknown> = Promise.resolve();

const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

export interface SearchResult {
  title: string;
  url: string;
  description: string;
  age?: string;
}

/** Serialize calls and space them out so the free tier QPS limit is respected. */
function throttled<T>(fn: () => Promise<T>): Promise<T> {
  const run = chain.then(async () => {
    const wait = lastCall + MIN_GAP_MS - Date.now();
    if (wait > 0) await sleep(wait);
    try {
      return await fn();
    } finally {
      lastCall = Date.now();
    }
  });
  chain = run.catch(() => undefined);
  return run;
}

export function stripTags(s: string): string {
  return s.replace(/<[^>]+>/g, "").replace(/&quot;/g, '"').replace(/&amp;/g, "&").replace(/&#x27;|&#39;/g, "'").trim();
}

export async function braveSearch(q: string, count = 10): Promise<SearchResult[]> {
  const key = process.env.BRAVE_SEARCH_API_KEY;
  if (!key) throw new Error("BRAVE_SEARCH_API_KEY is not set");
  const url = `${ENDPOINT}?${new URLSearchParams({ q, count: String(Math.min(Math.max(count, 1), 20)) })}`;

  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await throttled(() =>
      fetch(url, {
        headers: { Accept: "application/json", "X-Subscription-Token": key },
        signal: AbortSignal.timeout(15_000),
      }),
    );
    if (res.status === 429) {
      const ra = Number(res.headers.get("retry-after"));
      await sleep(Math.min(Number.isFinite(ra) && ra > 0 ? ra * 1000 : 1500 * (attempt + 1), 8000));
      continue;
    }
    if (!res.ok) throw new Error(`Brave search failed: HTTP ${res.status}`);
    const json = (await res.json()) as {
      web?: { results?: { title?: string; url?: string; description?: string; age?: string; page_age?: string }[] };
    };
    return (json.web?.results ?? [])
      .filter((r) => r.url)
      .map((r) => ({
        title: stripTags(r.title ?? ""),
        url: r.url as string,
        description: stripTags(r.description ?? ""),
        age: r.age ?? r.page_age,
      }));
  }
  throw new Error("Brave search rate limited (429) after retries");
}

/** `site:` query helper. */
export const siteQuery = (domain: string, terms: string) => `site:${domain} ${terms}`.trim();
