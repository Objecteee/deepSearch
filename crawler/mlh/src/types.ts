import { z } from "zod";

/** Raw event object embedded in `#app[data-page]` (Inertia / MLH frontend). */
export const mlhRawEventSchema = z.object({
  id: z.string(),
  slug: z.string(),
  name: z.string(),
  status: z.string().optional(),
  startsAt: z.string().nullable().optional(),
  endsAt: z.string().nullable().optional(),
  dateRange: z.string().nullable().optional(),
  url: z.string(),
  location: z.string().nullable().optional(),
  formatType: z.string().nullable().optional(),
  backgroundUrl: z.string().nullable().optional(),
  logoUrl: z.string().nullable().optional(),
  websiteUrl: z.string().nullable().optional(),
  region: z.string().nullable().optional(),
  customFields: z.record(z.unknown()).optional(),
  venueAddress: z
    .object({
      city: z.string().optional(),
      state: z.string().optional(),
      country: z.string().optional(),
    })
    .nullable()
    .optional(),
});

export type MlhRawEvent = z.infer<typeof mlhRawEventSchema>;

export const mlhEnrichedIoSchema = z.object({
  ogTitle: z.string().optional(),
  ogDescription: z.string().optional(),
  fetchedAt: z.string(),
});

export const mlhHackathonRecordSchema = z.object({
  source: z.literal("mlh.com/seasons"),
  seasonYear: z.number().int(),
  name: z.string(),
  officialWebsiteUrl: z.string().url(),
  mlhListingUrl: z.string().url(),
  mlhSitePathUrl: z.string().url(),
  dateTextRaw: z.string(),
  locationTextRaw: z.string().nullable(),
  formatTags: z.array(z.string()),
  scrapedAt: z.string(),
  mlhId: z.string(),
  slug: z.string(),
  eventStatus: z.string().optional(),
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  region: z.string().nullable().optional(),
  logoUrl: z.string().nullable().optional(),
  enrichedFromMlhIo: mlhEnrichedIoSchema.optional(),
});

export type MlhHackathonRecord = z.infer<typeof mlhHackathonRecordSchema>;

export const mlhSeasonPayloadSchema = z.object({
  component: z.string(),
  props: z.object({
    upcomingEvents: z.array(mlhRawEventSchema),
    pastEvents: z.array(mlhRawEventSchema),
  }),
});
