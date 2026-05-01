import { load } from "cheerio";
import {
  mlhHackathonRecordSchema,
  mlhRawEventSchema,
  mlhSeasonPayloadSchema,
  type MlhHackathonRecord,
  type MlhRawEvent,
} from "./types.js";

const MLH_ORIGIN = "https://www.mlh.com";

/** Decode HTML-escaped JSON inside `data-page`. */
export function decodeDataPageAttribute(raw: string): string {
  return raw
    .replaceAll("&quot;", '"')
    .replaceAll("&#39;", "'")
    .replaceAll("&lt;", "<")
    .replaceAll("&gt;", ">")
    .replaceAll("&amp;", "&");
}

function parseInertiaPayloadJson(jsonStr: string): {
  upcoming: MlhRawEvent[];
  past: MlhRawEvent[];
} {
  const parsed = JSON.parse(jsonStr) as unknown;
  const page = mlhSeasonPayloadSchema.parse(parsed);
  if (page.component !== "EventsListing") {
    throw new Error(`Unexpected Inertia component: ${page.component}`);
  }
  return {
    upcoming: page.props.upcomingEvents.map((e) => mlhRawEventSchema.parse(e)),
    past: page.props.pastEvents.map((e) => mlhRawEventSchema.parse(e)),
  };
}

/** Prefer `page.locator("#app").getAttribute("data-page")` (browser returns decoded JSON). */
export function parseEventsFromDataPageRaw(rawAttr: string): {
  upcoming: MlhRawEvent[];
  past: MlhRawEvent[];
} {
  try {
    return parseInertiaPayloadJson(rawAttr);
  } catch {
    return parseInertiaPayloadJson(decodeDataPageAttribute(rawAttr));
  }
}

/** Fallback: parse saved HTML / Cheerio when attribute API is unavailable. */
export function parseEventsFromSeasonHtml(html: string): {
  upcoming: MlhRawEvent[];
  past: MlhRawEvent[];
} {
  const $ = load(html);
  const rawAttr = $("#app").attr("data-page");
  if (!rawAttr) {
    throw new Error('Missing #app[data-page]; MLH markup may have changed.');
  }
  return parseEventsFromDataPageRaw(rawAttr);
}

function formatTypeLabel(formatType: string | null | undefined): string | null {
  if (!formatType) return null;
  const t = formatType.toLowerCase();
  if (t === "physical") return "In-Person";
  if (t === "digital") return "Digital";
  if (t === "hybrid") return "Hybrid";
  return formatType;
}

function locationText(raw: MlhRawEvent): string | null {
  if (raw.location && raw.location.trim()) return raw.location.trim();
  const v = raw.venueAddress;
  if (v && typeof v === "object") {
    const parts = [v.city, v.state, v.country].filter((p) => p && String(p).trim());
    if (parts.length) return parts.join(", ");
  }
  return null;
}

function buildFormatTags(raw: MlhRawEvent): string[] {
  const tags: string[] = [];
  const fmt = formatTypeLabel(raw.formatType);
  if (fmt) tags.push(fmt);
  const cf = raw.customFields;
  if (cf && typeof cf === "object" && "underserved_types" in cf) {
    const ut = (cf as { underserved_types?: unknown }).underserved_types;
    if (Array.isArray(ut)) {
      for (const x of ut) {
        if (typeof x === "string" && x.trim()) tags.push(x.trim());
      }
    }
  }
  return [...new Set(tags)];
}

function officialUrl(raw: MlhRawEvent): string {
  if (raw.websiteUrl && /^https?:\/\//i.test(raw.websiteUrl.trim())) {
    return raw.websiteUrl.trim();
  }
  return new URL(raw.url, MLH_ORIGIN).href;
}

export function mapRawToRecord(
  raw: MlhRawEvent,
  seasonYear: number,
  mlhListingUrl: string,
  scrapedAt: string,
): MlhHackathonRecord {
  const mlhSitePathUrl = new URL(raw.url, MLH_ORIGIN).href;
  return mlhHackathonRecordSchema.parse({
    source: "mlh.com/seasons",
    seasonYear,
    name: raw.name,
    officialWebsiteUrl: officialUrl(raw),
    mlhListingUrl,
    mlhSitePathUrl,
    dateTextRaw: raw.dateRange?.trim() || "",
    locationTextRaw: locationText(raw),
    formatTags: buildFormatTags(raw),
    scrapedAt,
    mlhId: raw.id,
    slug: raw.slug,
    eventStatus: raw.status,
    startDate: raw.startsAt ?? null,
    endDate: raw.endsAt ?? null,
    region: raw.region ?? null,
    logoUrl: raw.logoUrl ?? null,
  });
}

export function mergeUpcomingPast(
  upcoming: MlhRawEvent[],
  past: MlhRawEvent[],
  seasonYear: number,
  mlhListingUrl: string,
  scrapedAt: string,
): MlhHackathonRecord[] {
  const seen = new Set<string>();
  const out: MlhHackathonRecord[] = [];
  for (const raw of [...upcoming, ...past]) {
    const key = raw.id;
    if (seen.has(key)) continue;
    seen.add(key);
    out.push(mapRawToRecord(raw, seasonYear, mlhListingUrl, scrapedAt));
  }
  return out;
}
