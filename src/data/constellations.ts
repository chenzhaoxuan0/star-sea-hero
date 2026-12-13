import type { ConstellationDefinition } from "@/types/astronomy";
import figures from "./figures.json";
import { STAR_BY_ID } from "./stars";

// Stellarium modern_iau figures, CC BY-SA 4.0. Each polyline starts independently,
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
  const descriptionZh =
    `${names.abbreviation} · ${stars.length} 颗图形端点星；最亮的是 ${brightest.name}，视星等 ${brightest.magnitude.toFixed(2)}。` +
    "连线描绘传统星图形状，并不是天区边界。天区归属按 IAU 的 B1875 赤道坐标边界判定，再转换到 J2000 与恒星和银河底图共同显示。";
  return {
    ...names, segments,
    descriptionZh,
    descriptionEn:
      `${names.abbreviation} · ${stars.length} chart endpoints; brightest is ${brightest.name} (mag ${brightest.magnitude.toFixed(2)}). ` +
      "The lines show the traditional figure, not the region boundary. Region membership follows the IAU B1875 equatorial boundaries transformed to J2000 for display with the stars and Milky Way.",
  };
});
