import { Rotation_EQJ_HOR } from "astronomy-engine";
import type { HorizonPosition, Observer, StarRecord } from "@/types/astronomy";
import { toAstronomyObserver } from "./observer";

type Equatorial = Pick<StarRecord, "raHours" | "decDegrees">;
const DEG = Math.PI / 180;
const STAR_RADIUS = 42;
export const MILKY_WAY_RA_ORIGIN_TURNS = 0.25;
// Registration against 27 OpenNGC globular-cluster centers in the local
// equirectangular tiers shows the raster centers 0.07° east of nominal RA.
export const MILKY_WAY_RA_CORRECTION_DEGREES = 0.07;
export const MILKY_WAY_RA_SAMPLING_ORIGIN_TURNS =
  MILKY_WAY_RA_ORIGIN_TURNS + MILKY_WAY_RA_CORRECTION_DEGREES / 360;
export const MILKY_WAY_DECLINATION_ORIGIN_TURNS = 0.5;
export const MILKY_WAY_DECLINATION_CORRECTION_DEGREES = 0.014;
export const MILKY_WAY_DECLINATION_SAMPLING_ORIGIN_TURNS =
  MILKY_WAY_DECLINATION_ORIGIN_TURNS +
  MILKY_WAY_DECLINATION_CORRECTION_DEGREES / 180;

export function milkyWayUv(star: Equatorial) {
  const u = ((MILKY_WAY_RA_SAMPLING_ORIGIN_TURNS - star.raHours / 24) % 1 + 1) % 1;
  const v = MILKY_WAY_DECLINATION_SAMPLING_ORIGIN_TURNS + star.decDegrees / 180;
  return { u, v };
}

export function horizonToVector(azimuth: number, altitude: number, radius = STAR_RADIUS) {
  const horizontal = radius * Math.cos(altitude * DEG);
  return {
    x: Math.sin(azimuth * DEG) * horizontal,
    y: Math.sin(altitude * DEG) * radius,
    z: -Math.cos(azimuth * DEG) * horizontal,
  };
}

export function equatorialVector(star: Equatorial) {
  const ra = star.raHours * 15 * DEG;
  const dec = star.decDegrees * DEG;
  return { x: Math.cos(dec) * Math.cos(ra), y: Math.cos(dec) * Math.sin(ra), z: Math.sin(dec) };
}

// Astronomy Engine stores the transformed basis vectors as columns in rot[i].
// Convert (north, west, zenith) to Three.js (east, up, south). EQJ→HOR
// includes precession and nutation. Use the geometric horizon for every layer.
export function skyBasis(observer: Observer, date = new Date(observer.date)) {
  const { rot } = Rotation_EQJ_HOR(date, toAstronomyObserver(observer));
  return rot.map(([north, west, up]) => ({ x: -west, y: up, z: -north }));
}

export function starToHorizon(star: Equatorial, observer: Observer): HorizonPosition {
  const [a, b, c] = skyBasis(observer);
  const v = equatorialVector(star);
  const x = a.x * v.x + b.x * v.y + c.x * v.z;
  const y = a.y * v.x + b.y * v.y + c.y * v.z;
  const z = a.z * v.x + b.z * v.y + c.z * v.z;
  return {
    azimuth: (Math.atan2(x, -z) / DEG + 360) % 360,
    altitude: Math.atan2(y, Math.hypot(x, z)) / DEG,
    visible: y > 0,
    vector: { x: x * STAR_RADIUS, y: y * STAR_RADIUS, z: z * STAR_RADIUS },
  };
}
