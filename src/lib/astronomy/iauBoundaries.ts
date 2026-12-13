import { AstroTime, RotateVector, Rotation_EQD_EQJ, Vector } from "astronomy-engine";
import rawBoundaries from "@/data/constellation-boundaries.json";
import type { IauBoundaryEdge, IauBoundaryPolyline } from "@/types/astronomy";

// The IAU boundary grid is defined at B1875.0. Convert from that mean equator
// and equinox into J2000 before placing it alongside the HIP catalog and image.
const B1875_JD = 2_405_889.258550475;
const B1875 = new AstroTime(B1875_JD - 2_451_545.0);
const B1875_TO_J2000 = Rotation_EQD_EQJ(B1875);
const DEG = Math.PI / 180;
const SKY_RADIUS = 420;
const MAX_SAMPLE_DEGREES = 0.5;

function normalizeHours(hours: number) {
  return ((hours % 24) + 24) % 24;
}

function equatorialToJ2000(raHours: number, decDegrees: number): [number, number, number] {
  const ra = raHours * 15 * DEG;
  const dec = decDegrees * DEG;
  const source = new Vector(
    Math.cos(dec) * Math.cos(ra),
    Math.cos(dec) * Math.sin(ra),
    Math.sin(dec),
    B1875,
  );
  const result = RotateVector(B1875_TO_J2000, source);
  return [result.x * SKY_RADIUS, result.y * SKY_RADIUS, result.z * SKY_RADIUS];
}

function sampleBoundary(edge: IauBoundaryEdge): number[] {
  const startRa = edge.ra1Hours;
  const endRa =
    edge.edgeType === "P+" && edge.ra2Hours < startRa
      ? edge.ra2Hours + 24
      : edge.ra2Hours;
  const middleDec = (edge.dec1Degrees + edge.dec2Degrees) / 2;
  const raDistance = Math.abs(endRa - startRa) * 15 * Math.cos(middleDec * DEG);
  const decDistance = Math.abs(edge.dec2Degrees - edge.dec1Degrees);
  const steps = Math.max(1, Math.ceil(Math.hypot(raDistance, decDistance) / MAX_SAMPLE_DEGREES));
  const positions: number[] = [];

  for (let i = 0; i <= steps; ++i) {
    const t = i / steps;
    const ra = normalizeHours(startRa + (endRa - startRa) * t);
    const dec = edge.dec1Degrees + (edge.dec2Degrees - edge.dec1Degrees) * t;
    positions.push(...equatorialToJ2000(ra, dec));
  }

  return positions;
}

export const IAU_BOUNDARIES: IauBoundaryPolyline[] = (rawBoundaries as IauBoundaryEdge[]).map(
  (edge) => ({
    id: edge.id,
    constellationIds: edge.constellationIds,
    positions: sampleBoundary(edge),
  }),
);
