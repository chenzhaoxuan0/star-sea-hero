import { describe, expect, it } from "vitest";
import {
  DEFAULT_OBSERVER,
  formatDateInTimezone,
  getDefaultNightDate,
  observerDateValue,
  observerFromDateInput,
  parseDateInputToIso,
  switchObserverTimezone,
} from "@/data/defaultObserver";

describe("observer timezone and date conversions", () => {
  it("provides a deterministic DEFAULT_OBSERVER at 21:30 UTC+8 for SSR consistency", () => {
    expect(DEFAULT_OBSERVER.label).toBe("UTC+8 · 120°E, 35°N");
    expect(Number.isNaN(Date.parse(DEFAULT_OBSERVER.date))).toBe(false);
    expect(observerDateValue(DEFAULT_OBSERVER, "UTC+8")).toMatch(/^\d{4}-\d{2}-\d{2}T21:30$/);
  });

  it("computes 21:30 on the observer's local calendar date for positive and negative timezones", () => {
    // 2026-12-14T03:00Z is still 2026-12-13 19:00 in UTC-8
    const lateUtcMorning = new Date("2026-12-14T03:00:00.000Z");
    const utcMinus8Night = getDefaultNightDate("UTC-8", lateUtcMorning);
    expect(utcMinus8Night).toBe("2026-12-14T05:30:00.000Z");
    expect(formatDateInTimezone(utcMinus8Night, "UTC-8")).toBe("2026-12-13T21:30");

    // 2026-12-13T15:00Z is already 2026-12-14 03:00 in UTC+12
    const afternoonUtc = new Date("2026-12-13T15:00:00.000Z");
    const utcPlus12Night = getDefaultNightDate("UTC+12", afternoonUtc);
    expect(utcPlus12Night).toBe("2026-12-14T09:30:00.000Z");
    expect(formatDateInTimezone(utcPlus12Night, "UTC+12")).toBe("2026-12-14T21:30");
  });

  it("roundtrips across day, month, and year boundaries in negative timezones without host-TZ drift", () => {
    const baseObserver = switchObserverTimezone(DEFAULT_OBSERVER, "UTC-8");

    // 2026-12-31 21:30 in UTC-8 -> 2027-01-01 05:30Z (crosses day & year)
    const updated = observerFromDateInput(baseObserver, "2026-12-31T21:30", "UTC-8");
    expect(updated.date).toBe("2027-01-01T05:30:00.000Z");
    expect(observerDateValue(updated, "UTC-8")).toBe("2026-12-31T21:30");

    // Second roundtrip without explicit timezoneId (inferred from observer.label) must stay identical
    const twice = observerFromDateInput(updated, observerDateValue(updated));
    expect(twice.date).toBe("2027-01-01T05:30:00.000Z");
    expect(observerDateValue(twice)).toBe("2026-12-31T21:30");

    // Fixed-offset UTC-5 must not skip 02:30 during US DST spring-forward date
    const utcMinus5 = switchObserverTimezone(DEFAULT_OBSERVER, "UTC-5");
    const dstGapInput = observerFromDateInput(utcMinus5, "2026-03-08T02:30", "UTC-5");
    expect(dstGapInput.date).toBe("2026-03-08T07:30:00.000Z");
    expect(observerDateValue(dstGapInput, "UTC-5")).toBe("2026-03-08T02:30");
  });

  it("roundtrips across day, month, and year boundaries in positive timezones", () => {
    const utcPlus9 = switchObserverTimezone(DEFAULT_OBSERVER, "UTC+9");

    // 2026-01-01 02:15 in UTC+9 -> 2025-12-31 17:15Z (crosses day & year backwards)
    const updatedJan1 = observerFromDateInput(utcPlus9, "2026-01-01T02:15", "UTC+9");
    expect(updatedJan1.date).toBe("2025-12-31T17:15:00.000Z");
    expect(observerDateValue(updatedJan1, "UTC+9")).toBe("2026-01-01T02:15");

    // 2026-03-01 05:45 in UTC+12 -> 2026-02-28 17:45Z (crosses month boundary)
    const utcPlus12 = switchObserverTimezone(DEFAULT_OBSERVER, "UTC+12");
    const updatedMar1 = observerFromDateInput(utcPlus12, "2026-03-01T05:45", "UTC+12");
    expect(updatedMar1.date).toBe("2026-02-28T17:45:00.000Z");
    expect(observerDateValue(updatedMar1)).toBe("2026-03-01T05:45");
  });

  it("preserves the exact UTC instant when switching timezones", () => {
    const start = {
      ...DEFAULT_OBSERVER,
      date: "2026-06-21T19:30:00.000Z",
    };

    const inMinus5 = switchObserverTimezone(start, "UTC-5");
    expect(inMinus5.date).toBe("2026-06-21T19:30:00.000Z");
    expect(inMinus5.longitude).toBe(-75);
    expect(inMinus5.label).toBe("UTC-5 · 75°W, 35°N");
    expect(observerDateValue(inMinus5, "UTC-5")).toBe("2026-06-21T14:30");

    const inPlus12 = switchObserverTimezone(inMinus5, "UTC+12");
    expect(inPlus12.date).toBe("2026-06-21T19:30:00.000Z");
    expect(inPlus12.longitude).toBe(180);
    expect(inPlus12.label).toBe("UTC+12 · 180°E, 35°N");
    expect(observerDateValue(inPlus12, "UTC+12")).toBe("2026-06-22T07:30");
  });

  it("rejects impossible calendar dates instead of silently rolling over", () => {
    expect(parseDateInputToIso("2026-02-30T21:30", "UTC+8")).toBeNull();
    expect(parseDateInputToIso("not-a-date", "UTC-5")).toBeNull();

    const unchanged = observerFromDateInput(DEFAULT_OBSERVER, "2026-02-30T21:30", "UTC+8");
    expect(unchanged).toEqual(DEFAULT_OBSERVER);
  });
});
