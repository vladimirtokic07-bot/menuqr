/**
 * Pure helpers for building the guest-menu URL that gets encoded into the QR
 * code. No window/document access here, so this runs (and is unit-tested)
 * under plain Node.
 */

/**
 * Builds the public guest-menu URL for a business slug.
 *
 * - Validates the origin (throws on empty, malformed, or non-http(s) input).
 * - Normalizes trailing slashes so we never emit a double slash (`//m/...`).
 * - Percent-encodes the slug (throws on an empty / whitespace-only slug).
 */
export function buildMenuUrl(origin: string, slug: string): string {
  const base = normalizeOrigin(origin)
  const trimmedSlug = slug.trim()

  if (!trimmedSlug) {
    throw new Error("Menu QR slug is empty.")
  }

  return `${base}/m/${encodeURIComponent(trimmedSlug)}`
}

function normalizeOrigin(origin: string): string {
  const trimmed = origin.trim()

  if (!trimmed) {
    throw new Error("Menu QR origin is empty.")
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new Error(`Invalid menu QR origin: "${trimmed}"`)
  }

  if (parsed.protocol !== "http:" && parsed.protocol !== "https:") {
    throw new Error(`Unsupported menu QR origin protocol: "${parsed.protocol}"`)
  }

  // URL.origin already drops any path/query/hash and any trailing slash, so
  // "https://x.com/" and "https://x.com" both normalize to "https://x.com".
  return parsed.origin
}
