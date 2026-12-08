/**
 * Pure helpers for the dashboard scan analytics (P3-T6). No Supabase imports:
 * the server component fetches rows and passes them in, so everything here is
 * trivial to unit test.
 *
 * All day maths is done in UTC. The `businesses` table has no timezone column,
 * so a single, explicit UTC calendar is the only deterministic choice.
 */

export type ScanRow = {
  scanned_at: string
  ip_hash: string | null
}

export type DailyScanCount = {
  day: string
  count: number
}

export type AnalyticsSummary = {
  scansToday: number
  scans7Days: number
  totalScans: number
  uniqueVisitors: number
  daily: DailyScanCount[]
}

const MS_PER_DAY = 24 * 60 * 60 * 1000

/** Default analytics window: seven UTC calendar days including today. */
const WINDOW_DAYS = 7

function toTime(row: ScanRow): number {
  return new Date(row.scanned_at).getTime()
}

/** UTC midnight of the given instant. */
export function startOfUtcDay(now: Date): Date {
  return new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  )
}

/**
 * First instant of a calendar-aligned window of `days` UTC days that includes
 * today. For days = 7 that is UTC midnight six days ago.
 *
 * Calendar alignment (rather than a rolling "now - 7d") keeps the window in
 * sync with buildDailyScanCounts, so sum(bars) === countScansInWindow.
 */
export function analyticsWindowStart(now: Date, days = WINDOW_DAYS): Date {
  const start = startOfUtcDay(now)
  start.setUTCDate(start.getUTCDate() - (days - 1))
  return start
}

/** Scans since UTC midnight of `now` (powers the "Scans today" card). */
export function countScansToday(rows: ScanRow[], now: Date): number {
  const start = startOfUtcDay(now).getTime()
  const end = start + MS_PER_DAY // UTC days are always 24h (no DST)
  return rows.filter((row) => {
    const time = toTime(row)
    return time >= start && time < end
  }).length
}

/**
 * Scans inside the calendar-aligned `days`-day window including today
 * (powers the "Scans last 7 days" card).
 */
export function countScansInWindow(
  rows: ScanRow[],
  now: Date,
  days = WINDOW_DAYS,
): number {
  const start = analyticsWindowStart(now, days).getTime()
  const end = startOfUtcDay(now).getTime() + MS_PER_DAY
  return rows.filter((row) => {
    const time = toTime(row)
    return time >= start && time < end
  }).length
}

/**
 * Distinct, non-null ip_hash values seen at or after `since` (powers the
 * "Unique visitors" card). Null hashes are ignored: a row without an ip_hash
 * cannot identify a visitor.
 */
export function countUniqueVisitors(rows: ScanRow[], since: Date): number {
  const sinceTime = since.getTime()
  const seen = new Set<string>()
  for (const row of rows) {
    if (row.ip_hash === null) continue
    if (toTime(row) < sinceTime) continue
    seen.add(row.ip_hash)
  }
  return seen.size
}

/**
 * Zero-filled daily buckets, oldest first and today last. Only rows whose UTC
 * day falls inside the window are counted, so the buckets always sum to
 * countScansInWindow for the same rows.
 */
export function buildDailyScanCounts(
  rows: ScanRow[],
  now: Date,
  days = WINDOW_DAYS,
): DailyScanCount[] {
  const windowStart = analyticsWindowStart(now, days)
  const buckets: DailyScanCount[] = []
  const indexByDay = new Map<string, number>()

  for (let offset = 0; offset < days; offset += 1) {
    const day = new Date(windowStart)
    day.setUTCDate(day.getUTCDate() + offset)
    const key = day.toISOString().slice(0, 10)
    indexByDay.set(key, buckets.length)
    buckets.push({ day: key, count: 0 })
  }

  for (const row of rows) {
    const key = new Date(toTime(row)).toISOString().slice(0, 10)
    const position = indexByDay.get(key)
    if (position === undefined) continue
    buckets[position].count += 1
  }

  return buckets
}

/** Neutral analytics, used while the dashboard cannot load scan data. */
export const EMPTY_ANALYTICS: AnalyticsSummary = {
  scansToday: 0,
  scans7Days: 0,
  totalScans: 0,
  uniqueVisitors: 0,
  daily: [],
}
