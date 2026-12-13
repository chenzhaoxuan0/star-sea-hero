import type { Observer } from "@/types/astronomy";

export type TimezonePreset = {
  id: string;
  name: string;
  offsetHours: number;
  longitude: number;
};

export type LatitudePreset = {
  id: string;
  nameZh: string;
  nameEn: string;
  latitude: number;
};

export const DEFAULT_TIMEZONE_ID = "UTC+8";

export const TIMEZONE_PRESETS: TimezonePreset[] = [
  { id: "UTC-8", name: "UTC-8 · 120°W", offsetHours: -8, longitude: -120.0 },
  { id: "UTC-5", name: "UTC-5 · 75°W", offsetHours: -5, longitude: -75.0 },
  { id: "UTC+0", name: "UTC+0 · 0°", offsetHours: 0, longitude: 0.0 },
  { id: "UTC+3", name: "UTC+3 · 45°E", offsetHours: 3, longitude: 45.0 },
  { id: "UTC+8", name: "UTC+8 · 120°E", offsetHours: 8, longitude: 120.0 },
  { id: "UTC+9", name: "UTC+9 · 135°E", offsetHours: 9, longitude: 135.0 },
  { id: "UTC+10", name: "UTC+10 · 150°E", offsetHours: 10, longitude: 150.0 },
  { id: "UTC+12", name: "UTC+12 · 180°E", offsetHours: 12, longitude: 180.0 },
];

export const LATITUDE_PRESETS: LatitudePreset[] = [
  { id: "60N", nameZh: "北纬 60° · 高纬拱极", nameEn: "60°N · High North", latitude: 60.0 },
  { id: "35N", nameZh: "北纬 35° · 温带星空", nameEn: "35°N · Mid North", latitude: 35.0 },
  { id: "0EQ", nameZh: "赤道 0° · 水天一色", nameEn: "0° · Equator", latitude: 0.0 },
  { id: "35S", nameZh: "南纬 35° · 南天银河", nameEn: "35°S · Mid South", latitude: -35.0 },
];

export function formatCoordinatesLabel(lat: number, lon: number, tzId = DEFAULT_TIMEZONE_ID): string {
  const latStr = lat >= 0 ? `${lat.toFixed(0)}°N` : `${Math.abs(lat).toFixed(0)}°S`;
  const lonStr = lon >= 0 ? `${lon.toFixed(0)}°E` : `${Math.abs(lon).toFixed(0)}°W`;
  return `${tzId} · ${lonStr}, ${latStr}`;
}

function parseTimezoneOffsetHours(tzId: string): number | null {
  const preset = TIMEZONE_PRESETS.find((t) => t.id === tzId);
  if (preset) return preset.offsetHours;

  const match = tzId.trim().match(/^UTC([+-])(\d{1,2})(?::(\d{2})|\.(\d+))?$/i);
  if (!match) return null;

  const sign = match[1] === "-" ? -1 : 1;
  const wholeHours = Number(match[2]);
  const fractionalHours = match[3]
    ? Number(match[3]) / 60
    : match[4]
      ? Number(`0.${match[4]}`)
      : 0;
  const total = sign * (wholeHours + fractionalHours);
  return total >= -14 && total <= 14 ? total : null;
}

/**
 * Resolves the observer's fixed UTC offset in hours without consulting the host OS timezone.
 */
export function getTimezoneOffsetHours(
  timezoneId?: string,
  observer?: Pick<Observer, "label" | "longitude">,
): number {
  if (timezoneId) {
    const parsed = parseTimezoneOffsetHours(timezoneId);
    if (parsed !== null) return parsed;
  }

  if (observer) {
    const labelPrefix = observer.label.split("·")[0]?.trim();
    if (labelPrefix) {
      const parsedFromLabel = parseTimezoneOffsetHours(labelPrefix);
      if (parsedFromLabel !== null) return parsedFromLabel;
    }
    if (Number.isFinite(observer.longitude)) {
      return Math.round(observer.longitude / 15);
    }
  }

  return 8;
}

/**
 * Formats an instant as wall-clock YYYY-MM-DDTHH:mm in the given observer timezone.
 */
export function formatDateInTimezone(
  dateOrIso: string | Date,
  timezoneIdOrOffset: string | number = DEFAULT_TIMEZONE_ID,
): string {
  const ms = dateOrIso instanceof Date ? dateOrIso.getTime() : Date.parse(dateOrIso);
  if (!Number.isFinite(ms)) return "";

  const offsetHours =
    typeof timezoneIdOrOffset === "number"
      ? timezoneIdOrOffset
      : getTimezoneOffsetHours(timezoneIdOrOffset);
  const shifted = new Date(ms + Math.round(offsetHours * 3600_000));

  const year = String(shifted.getUTCFullYear()).padStart(4, "0");
  const month = String(shifted.getUTCMonth() + 1).padStart(2, "0");
  const day = String(shifted.getUTCDate()).padStart(2, "0");
  const hours = String(shifted.getUTCHours()).padStart(2, "0");
  const minutes = String(shifted.getUTCMinutes()).padStart(2, "0");
  return `${year}-${month}-${day}T${hours}:${minutes}`;
}

/**
 * Parses a wall-clock YYYY-MM-DDTHH:mm string in the given observer timezone into a UTC ISO string.
 */
export function parseDateInputToIso(
  dateInput: string,
  timezoneIdOrOffset: string | number = DEFAULT_TIMEZONE_ID,
): string | null {
  const trimmed = dateInput.trim();
  if (!trimmed) return null;

  if (/(?:Z|[+-]\d{2}:?\d{2})$/i.test(trimmed)) {
    const ms = Date.parse(trimmed);
    return Number.isFinite(ms) ? new Date(ms).toISOString() : null;
  }

  const match = trimmed.match(
    /^(\d{4})-(\d{2})-(\d{2})[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.(\d{1,3}))?)?$/,
  );
  if (!match) return null;

  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const hours = Number(match[4]);
  const minutes = Number(match[5]);
  const seconds = match[6] ? Number(match[6]) : 0;
  const ms = match[7] ? Number(match[7].padEnd(3, "0")) : 0;

  if (
    month < 1 ||
    month > 12 ||
    day < 1 ||
    day > 31 ||
    hours < 0 ||
    hours > 23 ||
    minutes < 0 ||
    minutes > 59 ||
    seconds < 0 ||
    seconds > 59
  ) {
    return null;
  }

  const wallClockMs = Date.UTC(year, month - 1, day, hours, minutes, seconds, ms);
  const check = new Date(wallClockMs);
  if (
    check.getUTCFullYear() !== year ||
    check.getUTCMonth() !== month - 1 ||
    check.getUTCDate() !== day
  ) {
    return null;
  }

  const offsetHours =
    typeof timezoneIdOrOffset === "number"
      ? timezoneIdOrOffset
      : getTimezoneOffsetHours(timezoneIdOrOffset);
  const utcMs = wallClockMs - Math.round(offsetHours * 3600_000);
  return new Date(utcMs).toISOString();
}

/**
 * Computes 21:30 on the observer's current local calendar date as a UTC ISO string.
 */
export function getDefaultNightDate(
  timezoneIdOrOffset: string | number = DEFAULT_TIMEZONE_ID,
  referenceNow: Date = new Date(),
): string {
  const offsetHours =
    typeof timezoneIdOrOffset === "number"
      ? timezoneIdOrOffset
      : getTimezoneOffsetHours(timezoneIdOrOffset);
  const offsetMs = Math.round(offsetHours * 3600_000);
  const localNow = new Date(referenceNow.getTime() + offsetMs);

  const utcMs =
    Date.UTC(
      localNow.getUTCFullYear(),
      localNow.getUTCMonth(),
      localNow.getUTCDate(),
      21,
      30,
      0,
      0,
    ) - offsetMs;
  return new Date(utcMs).toISOString();
}

// Deterministic fallback instant (2026-09-15 21:30 UTC+8) so SSR/static HTML matches initial hydration.
const SSR_FALLBACK_REFERENCE_DATE = new Date("2026-09-15T12:00:00.000Z");

export const DEFAULT_OBSERVER: Observer = {
  latitude: 35.0,
  longitude: 120.0,
  elevation: 20,
  date: getDefaultNightDate(DEFAULT_TIMEZONE_ID, SSR_FALLBACK_REFERENCE_DATE),
  label: "UTC+8 · 120°E, 35°N",
};

export function observerDateValue(observer: Observer, timezoneId?: string): string {
  return formatDateInTimezone(observer.date, getTimezoneOffsetHours(timezoneId, observer));
}

export function observerFromDateInput(
  observer: Observer,
  dateInput: string,
  timezoneId?: string,
): Observer {
  const iso = parseDateInputToIso(dateInput, getTimezoneOffsetHours(timezoneId, observer));
  if (!iso) return observer;
  return {
    ...observer,
    date: iso,
  };
}

/**
 * Switches observer preset timezone/longitude while preserving the exact UTC instant.
 */
export function switchObserverTimezone(
  observer: Observer,
  timezoneId: string,
): Observer {
  const tz = TIMEZONE_PRESETS.find((t) => t.id === timezoneId);
  if (!tz) return observer;
  return {
    ...observer,
    longitude: tz.longitude,
    label: formatCoordinatesLabel(observer.latitude, tz.longitude, tz.id),
  };
}

