export interface ParsedResourceLink {
  cleanTitle: string;
  domain: string;
  kind: 'video' | 'pdf' | 'website';
  actionLabel: string;
}

export function parseResourceLink(
  rawTitle: string | undefined,
  url: string,
  explicitType?: 'video' | 'website' | 'pdf'
): ParsedResourceLink {
  let domain = 'website';
  try {
    domain = new URL(url).hostname.replace(/^www\./, '');
  } catch {
    domain = 'external link';
  }

  const lowerUrl = url.toLowerCase();
  const kind: 'video' | 'pdf' | 'website' =
    explicitType ??
    (domain.includes('youtu') || domain.includes('vimeo') || lowerUrl.includes('/video/')
      ? 'video'
      : lowerUrl.endsWith('.pdf') || lowerUrl.endsWith('.docx')
      ? 'pdf'
      : 'website');

  const cleanTitle = (rawTitle || domain)
    .replace(/\s*\((video|website|pdf)\)\s*$/i, '')
    .trim();

  const actionLabel =
    kind === 'video'
      ? `Watch on ${domain}`
      : kind === 'pdf'
      ? `Open document (${domain})`
      : `Visit ${domain}`;

  return { cleanTitle, domain, kind, actionLabel };
}
