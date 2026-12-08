import { describe, expect, it } from "vitest"

import {
  analyticsWindowStart,
  buildDailyScanCounts,
  countScansInWindow,
  countScansToday,
  countUniqueVisitors,
  startOfUtcDay,
  type ScanRow,
} from "@/lib/analytics"

// Fixed reference instant: Tuesday 2026-12-08 15:30 UTC.
const now = new Date("2026-12-08T15:30:00.000Z")

function row(scanned_at: string, ip_hash: string | null = "hash"): ScanRow {
  return { scanned_at, ip_hash }
}

describe("startOfUtcDay", () => {
  it("returns UTC midnight of the given instant", () => {
    expect(startOfUtcDay(now).toISOString()).toBe("2026-12-08T00:00:00.000Z")
  })

  it("stays on the same UTC day just before midnight", () => {
    expect(
      startOfUtcDay(new Date("2026-12-08T23:59:59.999Z")).toISOString(),
    ).toBe("2026-12-08T00:00:00.000Z")
  })
})

describe("analyticsWindowStart", () => {
  it("starts six days before today's UTC midnight for a 7-day window", () => {
    expect(analyticsWindowStart(now, 7).toISOString()).toBe(
      "2026-12-02T00:00:00.000Z",
    )
  })

  it("defaults to seven days", () => {
    expect(analyticsWindowStart(now).toISOString()).toBe(
      "2026-12-02T00:00:00.000Z",
    )
  })
})

describe("countScansToday", () => {
  it("returns zero for no rows", () => {
    expect(countScansToday([], now)).toBe(0)
  })

  it("counts only rows from the current UTC day", () => {
    const rows = [
      row("2026-12-08T00:00:00.000Z"),
      row("2026-12-08T15:00:00.000Z"),
      row("2026-12-07T23:59:59.999Z"),
      row("2026-12-09T00:00:00.000Z"),
    ]
    expect(countScansToday(rows, now)).toBe(2)
  })

  it("includes a scan exactly at UTC midnight", () => {
    expect(countScansToday([row("2026-12-08T00:00:00.000Z")], now)).toBe(1)
  })

  it("excludes a scan exactly at the next UTC midnight", () => {
    expect(countScansToday([row("2026-12-09T00:00:00.000Z")], now)).toBe(0)
  })
})

describe("countScansInWindow", () => {
  it("returns zero for no rows", () => {
    expect(countScansInWindow([], now)).toBe(0)
  })

  it("counts rows across the seven-day window", () => {
    const rows = [
      row("2026-12-02T00:00:00.000Z"),
      row("2026-12-05T10:00:00.000Z"),
      row("2026-12-08T09:00:00.000Z"),
    ]
    expect(countScansInWindow(rows, now)).toBe(3)
  })

  it("includes a scan exactly at the window start", () => {
    expect(countScansInWindow([row("2026-12-02T00:00:00.000Z")], now)).toBe(1)
  })

  it("excludes a scan one millisecond before the window start", () => {
    expect(countScansInWindow([row("2026-12-01T23:59:59.999Z")], now)).toBe(0)
  })

  it("excludes a scan at the next UTC midnight (window end)", () => {
    expect(countScansInWindow([row("2026-12-09T00:00:00.000Z")], now)).toBe(0)
  })

  it("supports a custom window length", () => {
    const rows = [
      row("2026-12-08T09:00:00.000Z"),
      row("2026-12-07T09:00:00.000Z"),
      row("2026-12-06T09:00:00.000Z"),
    ]
    expect(countScansInWindow(rows, now, 2)).toBe(2)
  })
})

describe("countUniqueVisitors", () => {
  const since = analyticsWindowStart(now) // 2026-12-02T00:00:00Z

  it("returns zero for no rows", () => {
    expect(countUniqueVisitors([], since)).toBe(0)
  })

  it("counts distinct ip hashes", () => {
    const rows = [
      row("2026-12-08T09:00:00.000Z", "a"),
      row("2026-12-08T10:00:00.000Z", "a"),
      row("2026-12-07T10:00:00.000Z", "b"),
    ]
    expect(countUniqueVisitors(rows, since)).toBe(2)
  })

  it("ignores null ip hashes", () => {
    const rows = [
      row("2026-12-08T09:00:00.000Z", null),
      row("2026-12-08T10:00:00.000Z", null),
      row("2026-12-08T11:00:00.000Z", "a"),
    ]
    expect(countUniqueVisitors(rows, since)).toBe(1)
  })

  it("returns zero when every ip hash is null", () => {
    const rows = [
      row("2026-12-08T09:00:00.000Z", null),
      row("2026-12-08T10:00:00.000Z", null),
    ]
    expect(countUniqueVisitors(rows, since)).toBe(0)
  })

  it("ignores rows before the since boundary", () => {
    const rows = [
      row("2026-12-01T23:59:59.999Z", "old"),
      row("2026-12-08T09:00:00.000Z", "new"),
    ]
    expect(countUniqueVisitors(rows, since)).toBe(1)
  })
})

describe("buildDailyScanCounts", () => {
  it("returns zero-filled buckets, oldest first and today last", () => {
    const bars = buildDailyScanCounts([], now)

    expect(bars).toHaveLength(7)
    expect(bars[0].day).toBe("2026-12-02")
    expect(bars[6].day).toBe("2026-12-08")
    expect(bars.every((bar) => bar.count === 0)).toBe(true)
  })

  it("places scans into their UTC day bucket", () => {
    const rows = [
      row("2026-12-02T05:00:00.000Z"),
      row("2026-12-08T09:00:00.000Z"),
      row("2026-12-08T22:00:00.000Z"),
    ]
    const bars = buildDailyScanCounts(rows, now)

    expect(bars[0]).toEqual({ day: "2026-12-02", count: 1 })
    expect(bars[6]).toEqual({ day: "2026-12-08", count: 2 })
  })

  it("ignores scans outside the window", () => {
    const bars = buildDailyScanCounts([row("2026-12-01T23:59:59.999Z")], now)

    expect(bars.every((bar) => bar.count === 0)).toBe(true)
  })

  it("sums to the same total as countScansInWindow", () => {
    const rows = [
      row("2026-12-02T05:00:00.000Z"),
      row("2026-12-05T05:00:00.000Z"),
      row("2026-12-05T06:00:00.000Z"),
      row("2026-12-08T09:00:00.000Z"),
      row("2026-12-01T23:59:59.999Z"),
      row("2026-12-09T00:00:00.000Z"),
    ]
    const barTotal = buildDailyScanCounts(rows, now).reduce(
      (sum, bar) => sum + bar.count,
      0,
    )

    expect(barTotal).toBe(countScansInWindow(rows, now))
  })

  it("supports a custom window length", () => {
    const bars = buildDailyScanCounts([], now, 3)

    expect(bars.map((bar) => bar.day)).toEqual([
      "2026-12-06",
      "2026-12-07",
      "2026-12-08",
    ])
  })
})
