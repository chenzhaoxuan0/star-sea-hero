import { Constellation } from "astronomy-engine";
import { describe, expect, it } from "vitest";
import { CONSTELLATIONS } from "@/data/constellations";
import { STAR_BY_ID } from "@/data/stars";
import { IAU_BOUNDARIES } from "@/lib/astronomy/iauBoundaries";
import { IAU_CLASSIFIED_STARS } from "@/lib/astronomy/constellationFocus";

describe("independent IAU catalog registration", () => {
  it("contains all 88 IAU regions, registered B1875 borders, and HIP star identities", () => {
    expect(CONSTELLATIONS).toHaveLength(88);
    expect(IAU_BOUNDARIES).toHaveLength(781);
    expect(STAR_BY_ID.size).toBe(8_871);
    expect(IAU_CLASSIFIED_STARS.size).toBe(STAR_BY_ID.size);

    const ids = new Set(CONSTELLATIONS.map((constellation) => constellation.id));
    const edgeIds = new Set(IAU_BOUNDARIES.map((edge) => edge.id));
    expect(edgeIds.size).toBe(IAU_BOUNDARIES.length);

    for (const constellation of CONSTELLATIONS) {
      expect(constellation.boundarySegmentIds.length).toBeGreaterThan(0);
      for (const edgeId of constellation.boundarySegmentIds) {
        const edge = IAU_BOUNDARIES.find((candidate) => candidate.id === edgeId);
        expect(edge?.constellationIds).toContain(constellation.id);
      }
    }

    for (const star of STAR_BY_ID.values()) {
      const regionId = IAU_CLASSIFIED_STARS.get(star.id);
      expect(regionId, star.id).toBeDefined();
      expect(ids.has(regionId!), star.id).toBe(true);
      expect(
        regionId,
        `IAU boundary classification for HIP ${star.id}`,
      ).toBe(CONSTELLATIONS.find((c) => c.abbreviation === Constellation(star.raHours, star.decDegrees).symbol)?.id);
    }
  });

  it("uses the IAU chart's 13 Leo figure stars and direct HIP endpoints", () => {
    const leo = CONSTELLATIONS.find((constellation) => constellation.id === "leo")!;
    const endpoints = new Set(leo.segments.flat());
    expect(endpoints.size).toBe(14);
    expect(endpoints).toContain("hip-53954"); // 60 Leonis closes the mane
    expect(endpoints).toContain("hip-49669"); // Regulus
    expect(endpoints).toContain("hip-50583"); // Algieba
    expect(endpoints).toContain("hip-57632"); // Denebola
  });
});
