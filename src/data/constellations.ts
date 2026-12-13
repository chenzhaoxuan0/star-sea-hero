import type { ConstellationDefinition } from "@/types/astronomy";
import figures from "./figures.json";
import { STAR_BY_ID } from "./stars";

// Stellarium modern figures, CC BY-SA 4.0. Each polyline starts independently,
// including the two parts of Serpens. A shared star keeps the same HIP id.
export const CONSTELLATIONS: ConstellationDefinition[] = figures.map(({ lines, ...names }) => {
  const segments: [string, string][] = [];
  for (const line of lines) {
    for (let i = 1; i < line.length; ++i) {
      segments.push([`hip-${line[i - 1]}`, `hip-${line[i]}`]);
    }
  }
  const stars = Array.from(new Set(segments.flat()), (id) => STAR_BY_ID.get(id)!);
  const brightest = stars.reduce((a, b) => a.magnitude < b.magnitude ? a : b);
  return {
    ...names, segments,
    descriptionZh: `${names.abbreviation} · ${stars.length} 颗连线星中最亮的是 ${brightest.name}，视星等 ${brightest.magnitude.toFixed(2)}。`,
    descriptionEn: `${names.abbreviation} · Brightest of ${stars.length} figure stars: ${brightest.name} (mag ${brightest.magnitude.toFixed(2)}).`,
  };
});
