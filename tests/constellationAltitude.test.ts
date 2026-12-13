import { Body, Equator, Horizon } from "astronomy-engine";
import { describe, expect, it } from "vitest";
import { CONSTELLATIONS } from "@/data/constellations";
import {
  DEFAULT_OBSERVER,
  LATITUDE_PRESETS,
  TIMEZONE_PRESETS,
} from "@/data/defaultObserver";
import { STAR_BY_ID } from "@/data/stars";
import {
  CONSTELLATION_OPTIMAL_MAP,
  getOptimalObserverForConstellation,
} from "@/lib/astronomy/constellationFocus";
import { starToHorizon } from "@/lib/astronomy/coordinates";
import { toAstronomyObserver } from "@/lib/astronomy/observer";

const RAD_TO_DEG = 180 / Math.PI;

function getUniqueEndpointIds(segments: Array<[string, string]>): string[] {
  const starIds = new Set<string>();
  for (const [a, b] of segments) {
    starIds.add(a);
    starIds.add(b);
  }
  return Array.from(starIds);
}

describe("constellation optimal observation conditions", () => {
  it("builds CONSTELLATION_OPTIMAL_MAP for all 88 constellations with valid center geometry", () => {
    expect(CONSTELLATIONS).toHaveLength(88);
    expect(Object.keys(CONSTELLATION_OPTIMAL_MAP)).toHaveLength(88);

    const validLatitudeIds = new Set(LATITUDE_PRESETS.map((l) => l.id));

    for (const constellation of CONSTELLATIONS) {
      const info = CONSTELLATION_OPTIMAL_MAP[constellation.id];
      expect(info, `Missing map entry for ${constellation.id}`).toBeDefined();
      expect(info.id).toBe(constellation.id);
      expect(info.nameZh).toBe(constellation.nameZh);
      expect(info.raHours).toBeGreaterThanOrEqual(0);
      expect(info.raHours).toBeLessThan(24);
      expect(info.decDegrees).toBeGreaterThanOrEqual(-90);
      expect(info.decDegrees).toBeLessThanOrEqual(90);
      expect(validLatitudeIds.has(info.optimalLatitudeId)).toBe(true);
      expect(info.optimalLatitudeNameZh.length).toBeGreaterThan(0);
      expect(info.seasonNameZh.length).toBeGreaterThan(0);
      expect(info.dayOfYear).toBeGreaterThanOrEqual(1);
      expect(info.dayOfYear).toBeLessThanOrEqual(366);
    }

    // Verify 0h/24h wraparound, polar constellations, and two-part Serpens centers
    expect(
      CONSTELLATION_OPTIMAL_MAP.pisces.raHours < 2 ||
        CONSTELLATION_OPTIMAL_MAP.pisces.raHours > 22,
    ).toBe(true);
    expect(CONSTELLATION_OPTIMAL_MAP["ursa-minor"].decDegrees).toBeGreaterThan(75);
    expect(CONSTELLATION_OPTIMAL_MAP.octans.decDegrees).toBeLessThan(-75);
    expect(CONSTELLATION_OPTIMAL_MAP.serpens.raHours).toBeGreaterThan(15);
    expect(CONSTELLATION_OPTIMAL_MAP.serpens.raHours).toBeLessThan(19);
    expect(Math.abs(CONSTELLATION_OPTIMAL_MAP.serpens.decDegrees)).toBeLessThan(10);
  });

  it("places all 88 constellations across all timezone presets with all endpoints above horizon, center > 15°, and Sun below horizon", () => {
    const latitudeById = new Map(LATITUDE_PRESETS.map((l) => [l.id, l]));

    for (const tz of TIMEZONE_PRESETS) {
      for (const constellation of CONSTELLATIONS) {
        const optimal = getOptimalObserverForConstellation(
          constellation.id,
          DEFAULT_OBSERVER,
          tz.id,
        );
        expect(
          optimal,
          `Optimal config for ${constellation.id} in ${tz.id}`,
        ).not.toBeNull();
        if (!optimal) continue;

        const preset = latitudeById.get(optimal.latitudeId);
        expect(preset, `Valid latitude preset for ${constellation.id}`).toBeDefined();
        expect(optimal.observer.latitude).toBe(preset?.latitude);
        expect(optimal.observer.longitude).toBe(tz.longitude);

        const starIds = getUniqueEndpointIds(constellation.segments);
        expect(starIds.length, `Star count for ${constellation.id}`).toBeGreaterThan(0);

        let cx = 0;
        let cy = 0;
        let cz = 0;

        for (const id of starIds) {
          const star = STAR_BY_ID.get(id);
          expect(star, `Missing star ${id} for ${constellation.id}`).toBeDefined();
          if (!star) continue;

          const h = starToHorizon(star, optimal.observer);
          expect(
            h.altitude,
            `${constellation.id} endpoint ${id} in ${tz.id} (${optimal.latitudeId}) should be above horizon`,
          ).toBeGreaterThan(0);

          cx += h.vector.x;
          cy += h.vector.y;
          cz += h.vector.z;
        }

        const len = Math.hypot(cx, cy, cz) || 1;
        const centerAltitudeDeg =
          Math.asin(Math.max(-1, Math.min(1, cy / len))) * RAD_TO_DEG;

        expect(
          centerAltitudeDeg,
          `${constellation.id} center in ${tz.id} (${optimal.latitudeId}) should be > 15°`,
        ).toBeGreaterThan(15);

        const obsDate = new Date(optimal.observer.date);
        const astroObs = toAstronomyObserver(optimal.observer);
        const sunEq = Equator(Body.Sun, obsDate, astroObs, true, true);
        const sunHorizon = Horizon(obsDate, astroObs, sunEq.ra, sunEq.dec);

        expect(
          sunHorizon.altitude,
          `Sun altitude for ${constellation.id} in ${tz.id} (${optimal.latitudeId}) should be below horizon`,
        ).toBeLessThan(0);
      }
    }
  });

  it("tracks the observer's year dynamically and returns null for unknown constellations", () => {
    expect(
      getOptimalObserverForConstellation("non-existent-constellation", DEFAULT_OBSERVER),
    ).toBeNull();

    const observer2028 = {
      ...DEFAULT_OBSERVER,
      date: "2028-06-15T12:00:00.000Z",
    };
    const optimal = getOptimalObserverForConstellation("orion", observer2028, "UTC-5");
    expect(optimal).not.toBeNull();
    if (!optimal) return;

    const resultYear = new Date(optimal.observer.date).getUTCFullYear();
    expect(resultYear).toBe(2028);
    expect(optimal.observer.longitude).toBe(-75);

    const obsDate = new Date(optimal.observer.date);
    const astroObs = toAstronomyObserver(optimal.observer);
    const sunEq = Equator(Body.Sun, obsDate, astroObs, true, true);
    const sunHorizon = Horizon(obsDate, astroObs, sunEq.ra, sunEq.dec);
    expect(sunHorizon.altitude).toBeLessThan(0);
  });
});
