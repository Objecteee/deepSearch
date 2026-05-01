import * as fs from "node:fs";
import * as path from "node:path";
import { chromium, type Response } from "playwright";
import { mergeUpcomingPast, parseEventsFromDataPageRaw, parseEventsFromSeasonHtml } from "./parseDataPage.js";
import type { MlhHackathonRecord } from "./types.js";

const DEFAULT_UA =
  "MLHHackathonSeasonCrawler/0.1 (+https://github.com/mlh; contact: local-dev)";

export type FetchSeasonOptions = {
  seasonYear: number;
  headless?: boolean;
  /** Write JSON responses from mlh.com / api.mlh.com (truncated) for debugging. */
  debugNetworkPath?: string;
};

function seasonUrl(year: number): string {
  return `https://www.mlh.com/seasons/${year}/events`;
}

async function maybeLogNetwork(res: Response, samples: { url: string; status: number; bodyPreview: string }[]) {
  const url = res.url();
  if (!url.includes("mlh.com") && !url.includes("mlh.io")) return;
  const ct = (res.headers()["content-type"] ?? "").toLowerCase();
  if (!ct.includes("application/json")) return;
  if (samples.length >= 25) return;
  try {
    const txt = await res.text();
    samples.push({
      url,
      status: res.status(),
      bodyPreview: txt.slice(0, 2000),
    });
  } catch {
    /* body not always readable */
  }
}

export async function fetchSeasonEvents(opts: FetchSeasonOptions): Promise<MlhHackathonRecord[]> {
  const { seasonYear, headless = true, debugNetworkPath } = opts;
  const listingUrl = seasonUrl(seasonYear);
  const scrapedAt = new Date().toISOString();
  const networkSamples: { url: string; status: number; bodyPreview: string }[] = [];

  const browser = await chromium.launch({ headless });
  try {
    const context = await browser.newContext({
      userAgent: DEFAULT_UA,
      locale: "en-US",
    });
    const page = await context.newPage();
    page.on("response", (res) => {
      void maybeLogNetwork(res, networkSamples);
    });

    await page.goto(listingUrl, {
      waitUntil: "domcontentloaded",
      timeout: 90_000,
    });
    const rawAttr = await page.locator("#app").getAttribute("data-page");
    const { upcoming, past } = rawAttr
      ? parseEventsFromDataPageRaw(rawAttr)
      : parseEventsFromSeasonHtml(await page.content());
    const records = mergeUpcomingPast(upcoming, past, seasonYear, listingUrl, scrapedAt);

    if (debugNetworkPath && networkSamples.length) {
      fs.mkdirSync(path.dirname(debugNetworkPath), { recursive: true });
      fs.writeFileSync(debugNetworkPath, JSON.stringify(networkSamples, null, 2), "utf8");
    }

    return records;
  } finally {
    await browser.close();
  }
}
