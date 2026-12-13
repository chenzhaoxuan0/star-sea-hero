import { describe, expect, it } from "vitest";
import { AstroTime, Rotation_EQJ_HOR, RotateVector, Vector } from "astronomy-engine";
import { DEFAULT_OBSERVER } from "@/data/defaultObserver";
import { milkyWayUv, starToHorizon, horizonToVector } from "@/lib/astronomy/coordinates";
import { toAstronomyObserver, validateObserver } from "@/lib/astronomy/observer";

describe("astronomy coordinate conversion", () => {
  it("returns a stable position for a fixed star and observer", () => {
    const star = { raHours: 2.5303, decDegrees: 89.264 };
    const first = starToHorizon(star, DEFAULT_OBSERVER);
    const second = starToHorizon(star, DEFAULT_OBSERVER);

    expect(first.azimuth).toBe(second.azimuth);
    expect(first.altitude).toBe(second.altitude);
  });

  it("maps north horizon to negative Z and zenith to positive Y", () => {
    expect(horizonToVector(0, 0).z).toBeCloseTo(-42, 8);
    expect(horizonToVector(0, 90).y).toBeCloseTo(42, 8);
    expect(horizonToVector(0, 90).z).toBeCloseTo(0, 8);
  });

  it("rejects invalid geographic coordinates", () => {
    expect(() =>
      validateObserver({ ...DEFAULT_OBSERVER, latitude: 91 }),
    ).toThrow(RangeError);
    expect(() =>
      validateObserver({ ...DEFAULT_OBSERVER, longitude: 181 }),
    ).toThrow(RangeError);
  });

  it("uses the same RA seam and declination direction as the panorama", () => {
    expect(milkyWayUv({ raHours: 6, decDegrees: 0 }).u).toBeCloseTo(0.0001944444, 8);
    expect(milkyWayUv({ raHours: 0, decDegrees: 90 }).u).toBeCloseTo(0.2501944444, 8);
    expect(milkyWayUv({ raHours: 0, decDegrees: 90 }).v).toBeCloseTo(1.0000777778, 8);
    expect(milkyWayUv({ raHours: 12, decDegrees: -90 }).u).toBeCloseTo(0.7501944444, 8);
    expect(milkyWayUv({ raHours: 12, decDegrees: -90 }).v).toBeCloseTo(0.0000777778, 8);
    expect(milkyWayUv({ raHours: 24, decDegrees: 0 }).u).toBeCloseTo(0.2501944444, 8);
  });

  it("maps HIP J2000 vectors through Astronomy Engine into Three.js east/up/south", () => {
    const date = new Date(DEFAULT_OBSERVER.date);
    const astroObserver = toAstronomyObserver(DEFAULT_OBSERVER);
    const basis = Rotation_EQJ_HOR(date, astroObserver);
    for (const star of [
      { raHours: 6.75248, decDegrees: -16.7161 },
      { raHours: 18.6156, decDegrees: 38.7837 },
      { raHours: 0, decDegrees: 0 },
    ]) {
      const horizon = starToHorizon(star, DEFAULT_OBSERVER);
      const ra = star.raHours * 15 * Math.PI / 180;
      const dec = star.decDegrees * Math.PI / 180;
      const eqj = new Vector(Math.cos(dec) * Math.cos(ra), Math.cos(dec) * Math.sin(ra), Math.sin(dec), new AstroTime(date));
      const hor = RotateVector(basis, eqj);
      const expected = horizonToVector(
        (Math.atan2(-hor.y, hor.x) * 180 / Math.PI + 360) % 360,
        Math.atan2(hor.z, Math.hypot(hor.x, hor.y)) * 180 / Math.PI,
        1,
      );
      expect(horizon.vector.x / 42).toBeCloseTo(expected.x, 10);
      expect(horizon.vector.y / 42).toBeCloseTo(expected.y, 10);
      expect(horizon.vector.z / 42).toBeCloseTo(expected.z, 10);
    }
  });
});
