import type { Page } from "playwright";
import { mlhEnrichedIoSchema, mlhHackathonRecordSchema, type MlhHackathonRecord } from "./types.js";

function sleep(ms: number): Promise<void> {
  return new Promise((r) => setTimeout(r, ms));
}

function isEventsMlhIo(url: string): boolean {
  try {
    const h = new URL(url).hostname.toLowerCase();
    return h === "events.mlh.io" || h.endsWith(".events.mlh.io");
  } catch {
    return false;
  }
}

async function readMetaContent(page: Page, selector: string): Promise<string | undefined> {
  const loc = page.locator(selector).first();
  const n = await loc.count();
  if (!n) return undefined;
  const v = await loc.getAttribute("content");
  return v?.trim() || undefined;
}

/**
 * Optional: open each `events.mlh.io` registration page and read OG meta (sequential + delay).
 */
export async function enrichEventsMlhIoPages(
  page: Page,
  records: MlhHackathonRecord[],
  delayMs: number,
): Promise<MlhHackathonRecord[]> {
  const out: MlhHackathonRecord[] = [];
  for (const r of records) {
    if (!isEventsMlhIo(r.officialWebsiteUrl)) {
      out.push(r);
      continue;
    }
    try {
      await page.goto(r.officialWebsiteUrl, {
        waitUntil: "domcontentloaded",
        timeout: 45_000,
      });
      const ogTitle = await readMetaContent(page, 'meta[property="og:title"]');
      const ogDescription = await readMetaContent(page, 'meta[property="og:description"]');
      const fetchedAt = new Date().toISOString();
      const enriched = mlhEnrichedIoSchema.parse({
        ogTitle,
        ogDescription,
        fetchedAt,
      });
      const merged = { ...r, enrichedFromMlhIo: enriched };
      out.push(mlhHackathonRecordSchema.parse(merged));
    } catch {
      out.push(r);
    }
    await sleep(delayMs);
  }
  return out;
}
