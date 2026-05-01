#!/usr/bin/env node
import * as fs from "node:fs";
import * as path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";
import { enrichEventsMlhIoPages } from "../src/enrichMlhIo.js";
import { fetchSeasonEvents } from "../src/fetchSeason.js";
import { sampleRecords, validateSeasonRecords } from "../src/validate.js";

const pkgRoot = path.join(path.dirname(fileURLToPath(import.meta.url)), "..");

function parseSeasons(s: string): number[] {
  return s
    .split(",")
    .map((x) => x.trim())
    .filter(Boolean)
    .map((x) => {
      const n = Number(x);
      if (!Number.isFinite(n) || n < 2000 || n > 2100) {
        throw new Error(`Invalid season year: ${x}`);
      }
      return Math.trunc(n);
    });
}

function parseArgv(argv: string[]): {
  seasons: number[];
  debugNetwork: boolean;
  enrich: boolean;
  headless: boolean;
} {
  const rest = argv.slice(2);
  let seasons: number[] | null = null;
  let debugNetwork = false;
  let enrich = false;
  let headless = true;

  for (let i = 0; i < rest.length; i++) {
    const a = rest[i];
    if (a === "--seasons" && rest[i + 1]) {
      seasons = parseSeasons(rest[++i]!);
    } else if (a?.startsWith("--seasons=")) {
      seasons = parseSeasons(a.slice("--seasons=".length));
    } else if (a === "--debug-network") {
      debugNetwork = true;
    } else if (a === "--enrich") {
      enrich = true;
    } else if (a === "--headful") {
      headless = false;
    } else if (a === "--help" || a === "-h") {
      console.log(
        `Usage: npm run fetch --prefix crawler/mlh -- [--seasons=2025,2026] [--debug-network] [--enrich] [--headful]`,
      );
      process.exit(0);
    }
  }

  return {
    seasons: seasons ?? [2026],
    debugNetwork,
    enrich,
    headless,
  };
}

async function main() {
  const { seasons, debugNetwork, enrich, headless } = parseArgv(process.argv);
  const dataDir = path.join(pkgRoot, "data");
  fs.mkdirSync(dataDir, { recursive: true });

  for (const year of seasons) {
    console.log(`\n--- MLH season ${year} ---`);
    const debugPath = debugNetwork
      ? path.join(pkgRoot, "debug", `mlh-network-${year}.json`)
      : undefined;
    let records = await fetchSeasonEvents({
      seasonYear: year,
      headless,
      debugNetworkPath: debugPath,
    });
    console.log(`Fetched ${records.length} unique events (upcoming + past, deduped by id).`);

    if (enrich) {
      const browser = await chromium.launch({ headless });
      try {
        const ctx = await browser.newContext({
          userAgent:
            "MLHHackathonSeasonCrawler/0.1 (+https://www.mlh.com; enrich=events.mlh.io)",
          locale: "en-US",
        });
        const page = await ctx.newPage();
        records = await enrichEventsMlhIoPages(page, records, 800);
      } finally {
        await browser.close();
      }
      console.log(`Enrichment pass done (--enrich).`);
    }

    const outPath = path.join(dataDir, `mlh-season-${year}.json`);
    fs.writeFileSync(outPath, JSON.stringify(records, null, 2), "utf8");
    console.log(`Wrote ${outPath}`);

    const v = validateSeasonRecords(records);
    console.log("Validation stats:", v.stats);
    if (v.warnings.length) {
      console.log("Warnings:");
      for (const w of v.warnings.slice(0, 15)) console.log(`  - ${w}`);
      if (v.warnings.length > 15) console.log(`  ... and ${v.warnings.length - 15} more`);
    }
    if (!v.ok) {
      console.error("Validation failed:");
      for (const e of v.errors) console.error(`  - ${e}`);
      process.exitCode = 1;
      return;
    }

    console.log("Sample records (manual sanity check):");
    for (const s of sampleRecords(records, 5)) {
      console.log(
        `  - ${s.name} | ${s.dateTextRaw} | ${s.officialWebsiteUrl.slice(0, 72)}${s.officialWebsiteUrl.length > 72 ? "…" : ""}`,
      );
    }
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
