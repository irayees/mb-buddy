/**
 * Validates that a URL uses the https: protocol to prevent javascript:, data:, or vbscript: XSS.
 * Returns the trimmed, safe URL string or null if invalid/unsafe.
 */
export function sanitizeHttpsUrl(rawUrl?: string | null): string | null {
  if (!rawUrl || typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:') {
      return null;
    }
    return parsed.toString();
  } catch {
    return null;
  }
}
