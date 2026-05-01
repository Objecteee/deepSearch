import type { MlhHackathonRecord } from "./types.js";

export type ValidationResult = {
  ok: boolean;
  errors: string[];
  warnings: string[];
  stats: {
    count: number;
    dateTextNonEmptyRate: number;
    duplicateGroups: number;
  };
};

function normalizeName(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/\s+/g, " ");
}

function dedupeKey(r: MlhHackathonRecord): string {
  return `${normalizeName(r.name)}|${r.officialWebsiteUrl}`;
}

export function validateSeasonRecords(
  records: MlhHackathonRecord[],
  opts?: { minCount?: number; minDateTextRate?: number },
): ValidationResult {
  const minCount = opts?.minCount ?? 5;
  const minDateTextRate = opts?.minDateTextRate ?? 0.85;
  const errors: string[] = [];
  const warnings: string[] = [];

  if (records.length < minCount) {
    errors.push(`Expected at least ${minCount} events, got ${records.length}.`);
  }

  let dateOk = 0;
  for (const r of records) {
    if (r.dateTextRaw && r.dateTextRaw.trim()) dateOk++;
    if (!r.name?.trim()) errors.push(`Empty name for mlhId=${r.mlhId}`);
    try {
      const u = new URL(r.officialWebsiteUrl);
      if (u.protocol !== "http:" && u.protocol !== "https:") {
        errors.push(`Bad protocol for ${r.name}: ${r.officialWebsiteUrl}`);
      }
    } catch {
      errors.push(`Invalid officialWebsiteUrl for ${r.name}: ${r.officialWebsiteUrl}`);
    }
    if (!r.startDate && !r.dateTextRaw) {
      warnings.push(`No ISO start and no dateTextRaw for ${r.name}`);
    }
  }

  const dateTextNonEmptyRate = records.length ? dateOk / records.length : 0;
  if (dateTextNonEmptyRate < minDateTextRate) {
    errors.push(
      `dateTextRaw non-empty rate ${(dateTextNonEmptyRate * 100).toFixed(1)}% is below ${(minDateTextRate * 100).toFixed(0)}%.`,
    );
  }

  const buckets = new Map<string, MlhHackathonRecord[]>();
  for (const r of records) {
    const k = dedupeKey(r);
    const arr = buckets.get(k) ?? [];
    arr.push(r);
    buckets.set(k, arr);
  }
  let duplicateGroups = 0;
  for (const [, arr] of buckets) {
    if (arr.length > 1) {
      duplicateGroups++;
      warnings.push(`Duplicate group (${arr.length}): ${arr[0].name} @ ${arr[0].officialWebsiteUrl}`);
    }
  }

  return {
    ok: errors.length === 0,
    errors,
    warnings,
    stats: {
      count: records.length,
      dateTextNonEmptyRate,
      duplicateGroups,
    },
  };
}

export function sampleRecords(records: MlhHackathonRecord[], n: number): MlhHackathonRecord[] {
  if (records.length <= n) return [...records];
  const step = Math.max(1, Math.floor(records.length / n));
  const out: MlhHackathonRecord[] = [];
  for (let i = 0; i < records.length && out.length < n; i += step) {
    out.push(records[i]!);
  }
  return out;
}
