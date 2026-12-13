import type { StarRecord } from "@/types/astronomy";
import figures from "./figures.json";
import catalog from "./hip.json";

const slug = new Map(figures.map((c) => [c.abbreviation, c.id]));
type HipRow = [number, number, number, number, number | null, string, string];

// Illustrative palette by HYG B−V index, not a photometric calibration.
function starColor(ci: number | null) {
  if (ci === null) return "#ffffff";
  if (ci < 0) return "#bbccff";
  if (ci < 0.3) return "#dae7ff";
  if (ci < 0.6) return "#fffdf6";
  if (ci < 1) return "#ffebc7";
  return "#ffc193";
}

// HYG v4.1, CC BY-SA 4.0. Generated data and license details in DATA_SOURCES.md.
export const BRIGHT_STARS: StarRecord[] = (catalog as HipRow[]).map(
  ([hip, raHours, decDegrees, magnitude, ci, name, code]) => ({
    id: `hip-${hip}`, name: name || `HIP ${hip}`, raHours, decDegrees, magnitude,
    color: starColor(ci), constellation: slug.get(code)!,
  }),
);

export const STAR_BY_ID = new Map(BRIGHT_STARS.map((s) => [s.id, s]));
