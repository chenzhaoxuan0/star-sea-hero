import { Body, Constellation, Equator, Horizon, SiderealTime } from "astronomy-engine";
import { CONSTELLATIONS } from "@/data/constellations";
import {
  formatCoordinatesLabel,
  LATITUDE_PRESETS,
  TIMEZONE_PRESETS,
  type LatitudePreset,
  type TimezonePreset,
} from "@/data/defaultObserver";
import { STAR_BY_ID } from "@/data/stars";
import { starToHorizon } from "@/lib/astronomy/coordinates";
import { toAstronomyObserver } from "@/lib/astronomy/observer";
import type {
  ConstellationDefinition,
  Observer,
  StarRecord,
} from "@/types/astronomy";

export type ConstellationOptimalInfo = {
  id: string;
  nameZh: string;
  raHours: number;
  decDegrees: number;
  optimalLatitudeId: string;
  optimalLatitudeNameZh: string;
  optimalLatitude: number;
  dayOfYear: number;
  seasonNameZh: string;
};

type ConstellationGeometry = {
  constellation: ConstellationDefinition;
  stars: StarRecord[];
  raHours: number;
  decDegrees: number;
};

type LatitudeEvaluation = {
  preset: LatitudePreset;
  minStarAltitude: number;
  centerAltitude: number;
  sunAltitude: number;
};

type CachedOptimalSelection = {
  dateIso: string;
  latitudeId: string;
  info: ConstellationOptimalInfo;
};

const DEG_TO_RAD = Math.PI / 180;
const RAD_TO_DEG = 180 / Math.PI;
const HOURS_TO_RAD = Math.PI / 12;
const RAD_TO_HOURS = 12 / Math.PI;
const MS_PER_HOUR = 3_600_000;
const MS_PER_DAY = 86_400_000;
// Sidereal clock advances ~3m56.55s per solar day relative to solar clock.
const SIDEREAL_ADVANCE_HOURS_PER_DAY = 24 / 365.24219;
// Local 23:30 stays near midnight for minimal twilight/midnight-sun impact while remaining on the calendar night.
const LOCAL_OBSERVATION_HOUR = 23.5;
const DEFAULT_TIMEZONE_ID = "UTC+8";
const DEFAULT_ELEVATION_METERS = 20;

function normalizeHours(hours: number): number {
  const wrapped = hours % 24;
  return wrapped < 0 ? wrapped + 24 : wrapped;
}

function isLeapYear(year: number): boolean {
  return year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
}

function resolveTimezonePreset(timezoneId: string): TimezonePreset {
  return (
    TIMEZONE_PRESETS.find((t) => t.id === timezoneId) ??
    TIMEZONE_PRESETS.find((t) => t.id === DEFAULT_TIMEZONE_ID) ??
    TIMEZONE_PRESETS[0]
  );
}

function resolveObservationYear(dateInput: string): number {
  const parsed = new Date(dateInput);
  return Number.isNaN(parsed.getTime())
    ? new Date().getUTCFullYear()
    : parsed.getUTCFullYear();
}

/**
 * Computes each constellation's J2000 center via 3D unit-vector averaging of all unique
 * figure segment endpoints, cleanly handling RA 0h/24h wraparound, poles, and multi-part
 * figures such as Serpens.
 */
function buildConstellationGeometry(
  constellation: ConstellationDefinition,
): ConstellationGeometry {
  const uniqueIds = new Set<string>();
  for (const [a, b] of constellation.segments) {
    uniqueIds.add(a);
    uniqueIds.add(b);
  }

  const stars: StarRecord[] = [];
  let sx = 0;
  let sy = 0;
  let sz = 0;

  for (const id of uniqueIds) {
    const star = STAR_BY_ID.get(id);
    if (!star) continue;
    stars.push(star);

    const raRad = star.raHours * HOURS_TO_RAD;
    const decRad = star.decDegrees * DEG_TO_RAD;
    const cosDec = Math.cos(decRad);
    sx += cosDec * Math.cos(raRad);
    sy += cosDec * Math.sin(raRad);
    sz += Math.sin(decRad);
  }

  const len = Math.hypot(sx, sy, sz);
  if (len <= 1e-12) {
    return { constellation, stars, raHours: 0, decDegrees: 0 };
  }

  const nx = sx / len;
  const ny = sy / len;
  const nz = sz / len;
  const decDegrees = Math.asin(Math.max(-1, Math.min(1, nz))) * RAD_TO_DEG;
  const xyLen = Math.hypot(nx, ny);
  const raHours =
    xyLen > 1e-12 ? normalizeHours(Math.atan2(ny, nx) * RAD_TO_HOURS) : 0;

  return { constellation, stars, raHours, decDegrees };
}

const CONSTELLATION_GEOMETRY_MAP = new Map<string, ConstellationGeometry>(
  CONSTELLATIONS.map((c) => [c.id, buildConstellationGeometry(c)]),
);

/** J2000 direction of each figure's unique endpoint centroid. */
export const CONSTELLATION_CENTERS = new Map<string, StarRecord>(
  Array.from(CONSTELLATION_GEOMETRY_MAP, ([id, geometry]) => [
    id,
    {
      id: `center-${id}`,
      name: geometry.constellation.nameEn,
      raHours: geometry.raHours,
      decDegrees: geometry.decDegrees,
      magnitude: 99,
      color: "#ffffff",
      constellation: id,
    },
  ]),
);

// Positions in HYG are already expressed at J2000 equinox. Re-evaluate the
// actual IAU B1875 boundaries here so the handful of catalog records whose
// `con` field disagrees with their coordinates receive the correct region id.
const IAU_REGION_BY_ABBREVIATION = new Map(
  CONSTELLATIONS.map((constellation) => [
    constellation.abbreviation,
    constellation.id,
  ]),
);
export const IAU_CLASSIFIED_STARS = STAR_BY_ID.size
  ? new Map(
      Array.from(STAR_BY_ID.values(), (star) => {
        const code = Constellation(star.raHours, star.decDegrees).symbol;
        return [star.id, IAU_REGION_BY_ABBREVIATION.get(code) ?? star.constellation] as const;
      }),
    )
  : new Map<string, string>();

/**
 * Finds the night in `year` when `targetRaHours` is closest to meridian transit
 * at `LOCAL_OBSERVATION_HOUR` local time for the timezone's longitude.
 */
function findMeridianTransitDate(
  year: number,
  targetRaHours: number,
  tz: TimezonePreset,
): { date: Date; dayOfYear: number } {
  const daysInYear = isLeapYear(year) ? 366 : 365;
  const baseUtcMs =
    Date.UTC(year, 0, 1, 0, 0, 0) +
    (LOCAL_OBSERVATION_HOUR - tz.offsetHours) * MS_PER_HOUR;

  const gmst0 = SiderealTime(new Date(baseUtcMs));
  const lst0 = normalizeHours(gmst0 + tz.longitude / 15);
  const deltaHours = normalizeHours(targetRaHours - lst0);
  const approxDayOffset = Math.round(deltaHours / SIDEREAL_ADVANCE_HOURS_PER_DAY);

  let bestDayOffset = 0;
  let bestDate = new Date(baseUtcMs);
  let bestHourDiff = Infinity;

  for (let d = approxDayOffset - 2; d <= approxDayOffset + 2; d++) {
    const wrappedOffset = ((d % daysInYear) + daysInYear) % daysInYear;
    const candidate = new Date(baseUtcMs + wrappedOffset * MS_PER_DAY);
    const lst = normalizeHours(SiderealTime(candidate) + tz.longitude / 15);
    let diff = Math.abs(lst - targetRaHours);
    if (diff > 12) diff = 24 - diff;
    if (diff < bestHourDiff) {
      bestHourDiff = diff;
      bestDayOffset = wrappedOffset;
      bestDate = candidate;
    }
  }

  return { date: bestDate, dayOfYear: bestDayOffset + 1 };
}

function formatSeasonNameZh(
  date: Date,
  offsetHours: number,
  latitude: number,
): string {
  const localDate = new Date(date.getTime() + offsetHours * MS_PER_HOUR);
  const month = localDate.getUTCMonth() + 1;

  if (Math.abs(latitude) <= 15) {
    return `${month} 月赤道夜空`;
  }

  const northSeason =
    month >= 3 && month <= 5
      ? "春夜"
      : month >= 6 && month <= 8
        ? "夏夜"
        : month >= 9 && month <= 11
          ? "秋夜"
          : "冬夜";

  if (latitude > 15) {
    return `${month} 月北天${northSeason}`;
  }

  const southSeason =
    month >= 3 && month <= 5
      ? "秋夜"
      : month >= 6 && month <= 8
        ? "冬夜"
        : month >= 9 && month <= 11
          ? "春夜"
          : "夏夜";
  return `${month} 月南天${southSeason}`;
}

function evaluateLatitudePreset(
  geometry: ConstellationGeometry,
  preset: LatitudePreset,
  date: Date,
  dateIso: string,
  tz: TimezonePreset,
  elevation: number,
): LatitudeEvaluation {
  const candidateObserver: Observer = {
    latitude: preset.latitude,
    longitude: tz.longitude,
    elevation,
    date: dateIso,
    label: formatCoordinatesLabel(preset.latitude, tz.longitude, tz.id),
  };

  const astroObs = toAstronomyObserver(candidateObserver);
  const sunEq = Equator(Body.Sun, date, astroObs, true, true);
  const sunAltitude = Horizon(date, astroObs, sunEq.ra, sunEq.dec).altitude;

  let minStarAltitude = Infinity;
  let cx = 0;
  let cy = 0;
  let cz = 0;

  for (const star of geometry.stars) {
    const h = starToHorizon(star, candidateObserver);
    if (h.altitude < minStarAltitude) {
      minStarAltitude = h.altitude;
    }
    cx += h.vector.x;
    cy += h.vector.y;
    cz += h.vector.z;
  }

  const vecLen = Math.hypot(cx, cy, cz) || 1;
  const centerAltitude =
    Math.asin(Math.max(-1, Math.min(1, cy / vecLen))) * RAD_TO_DEG;

  return {
    preset,
    minStarAltitude: Number.isFinite(minStarAltitude) ? minStarAltitude : 0,
    centerAltitude,
    sunAltitude,
  };
}

function scoreLatitudeEvaluation(ev: LatitudeEvaluation): [number, number, number, number, number] {
  const visibilityTier =
    ev.minStarAltitude > 0 && ev.centerAltitude > 15 && ev.sunAltitude < 0
      ? 0
      : ev.minStarAltitude > 0 && ev.sunAltitude < 0
        ? 1
        : ev.sunAltitude < 0
          ? 2
          : 3;

  // Prefer astronomical night (<= -18°), then nautical (<= -12°), civil (<= -6°), then < 0°.
  const darknessTier =
    ev.sunAltitude <= -18
      ? 0
      : ev.sunAltitude <= -12
        ? 1
        : ev.sunAltitude <= -6
          ? 2
          : ev.sunAltitude < 0
            ? 3
            : 4;

  // Prefer constellation center within 35°–65° above horizon; tie-break toward 50°.
  const bandDistance =
    ev.centerAltitude < 35
      ? 35 - ev.centerAltitude
      : ev.centerAltitude > 65
        ? ev.centerAltitude - 65
        : 0;
  const midpointDistance = Math.abs(ev.centerAltitude - 50);

  return [
    visibilityTier,
    darknessTier,
    bandDistance,
    midpointDistance,
    -ev.minStarAltitude,
  ];
}

function compareScores(a: number[], b: number[]): number {
  for (let i = 0; i < a.length; i++) {
    if (a[i] !== b[i]) return a[i] - b[i];
  }
  return 0;
}

function computeOptimalSelection(
  geometry: ConstellationGeometry,
  year: number,
  tz: TimezonePreset,
  elevation: number,
): CachedOptimalSelection {
  const { date, dayOfYear } = findMeridianTransitDate(
    year,
    geometry.raHours,
    tz,
  );
  const dateIso = date.toISOString();

  let bestEval: LatitudeEvaluation | null = null;
  let bestScore: number[] | null = null;

  for (const preset of LATITUDE_PRESETS) {
    const evaluation = evaluateLatitudePreset(
      geometry,
      preset,
      date,
      dateIso,
      tz,
      elevation,
    );
    const score = scoreLatitudeEvaluation(evaluation);
    if (!bestScore || compareScores(score, bestScore) < 0) {
      bestScore = score;
      bestEval = evaluation;
    }
  }

  const chosen = bestEval!.preset;
  const info: ConstellationOptimalInfo = {
    id: geometry.constellation.id,
    nameZh: geometry.constellation.nameZh,
    raHours: geometry.raHours,
    decDegrees: geometry.decDegrees,
    optimalLatitudeId: chosen.id,
    optimalLatitudeNameZh: chosen.nameZh,
    optimalLatitude: chosen.latitude,
    dayOfYear,
    seasonNameZh: formatSeasonNameZh(date, tz.offsetHours, chosen.latitude),
  };

  return {
    dateIso,
    latitudeId: chosen.id,
    info,
  };
}

const OPTIMAL_SELECTION_CACHE = new Map<string, CachedOptimalSelection>();

function getCachedOptimalSelection(
  geometry: ConstellationGeometry,
  year: number,
  tz: TimezonePreset,
  elevation: number,
): CachedOptimalSelection {
  const key = `${geometry.constellation.id}|${year}|${tz.id}|${elevation}`;
  let cached = OPTIMAL_SELECTION_CACHE.get(key);
  if (!cached) {
    cached = computeOptimalSelection(geometry, year, tz, elevation);
    OPTIMAL_SELECTION_CACHE.set(key, cached);
  }
  return cached;
}

/**
 * Calibrated celestial parameters and optimal observation conditions for all 88 IAU constellations.
 * Centers are computed via J2000 unit-vector averaging of unique figure endpoints; observation dates
 * and latitude presets are solved dynamically for the current year and dark midnight skies.
 */
export const CONSTELLATION_OPTIMAL_MAP: Record<string, ConstellationOptimalInfo> =
  (() => {
    const defaultTz = resolveTimezonePreset(DEFAULT_TIMEZONE_ID);
    const currentYear = new Date().getUTCFullYear();
    const map: Record<string, ConstellationOptimalInfo> = {};

    for (const constellation of CONSTELLATIONS) {
      const geometry = CONSTELLATION_GEOMETRY_MAP.get(constellation.id);
      if (!geometry) continue;
      const selection = getCachedOptimalSelection(
        geometry,
        currentYear,
        defaultTz,
        DEFAULT_ELEVATION_METERS,
      );
      map[constellation.id] = selection.info;
    }

    return map;
  })();

/**
 * Calculates optimal observation time (near local midnight at meridian transit) and viewing latitude
 * so the selected constellation has all endpoints above the horizon in dark night skies.
 */
export function getOptimalObserverForConstellation(
  constellationId: string,
  currentObserver: Observer,
  timezoneId = DEFAULT_TIMEZONE_ID,
): {
  observer: Observer;
  latitudeId: string;
  info: ConstellationOptimalInfo;
} | null {
  const geometry = CONSTELLATION_GEOMETRY_MAP.get(constellationId);
  if (!geometry) return null;

  const tz = resolveTimezonePreset(timezoneId);
  const year = resolveObservationYear(currentObserver.date);
  const elevation = Number.isFinite(currentObserver.elevation)
    ? currentObserver.elevation
    : DEFAULT_ELEVATION_METERS;

  const selection = getCachedOptimalSelection(geometry, year, tz, elevation);

  const newObserver: Observer = {
    ...currentObserver,
    latitude: selection.info.optimalLatitude,
    longitude: tz.longitude,
    date: selection.dateIso,
    label: formatCoordinatesLabel(
      selection.info.optimalLatitude,
      tz.longitude,
      tz.id,
    ),
  };

  return {
    observer: newObserver,
    latitudeId: selection.latitudeId,
    info: selection.info,
  };
}
