import { z } from "zod";
import rawCatalog from "./stations.json";
import type { Station } from "../types/radio";

const stationSchema = z.object({
  id: z.string().trim().min(1),
  name: z.string().trim().min(1),
  streamUrl: z.string().url(),
  enabled: z.boolean(),
  order: z.number(),
  artworkUrl: z.string().trim().min(1).optional(),
  notes: z.string().trim().min(1).optional(),
});

export type StationCatalogResult = {
  stations: Station[];
  issues: string[];
};

export function loadStationCatalog(): StationCatalogResult {
  const issues: string[] = [];
  const stations: Station[] = [];
  const seenStationIds = new Set<string>();
  const catalogEntries = Array.isArray(rawCatalog) ? rawCatalog : [];

  catalogEntries.forEach((entry, index) => {
    const parsed = stationSchema.safeParse(entry);

    if (!parsed.success) {
      parsed.error.issues.forEach((issue) => {
        const path = issue.path.join(".") || "value";
        issues.push(`Station ${index + 1}: ${path} ${issue.message.toLowerCase()}.`);
      });
      return;
    }

    if (seenStationIds.has(parsed.data.id)) {
      issues.push(`Duplicate station id "${parsed.data.id}" was ignored.`);
      return;
    }

    seenStationIds.add(parsed.data.id);
    stations.push(parsed.data);
  });

  if (stations.length === 0) {
    issues.push("No valid stations were available in the catalog.");
  }

  stations.sort((left, right) => {
    if (left.order !== right.order) {
      return left.order - right.order;
    }

    return left.name.localeCompare(right.name);
  });

  return { stations, issues };
}
