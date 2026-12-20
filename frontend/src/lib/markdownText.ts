/**
 * Converts markdown text into a compact single-line plain-text summary.
 */
export function plainTextSummary(markdown?: string | null, maxLength = 200): string {
  if (!markdown?.trim()) {
    return '';
  }

  const normalized = markdown.replace(/\r\n?/g, '\n');

  const withoutBlocks = normalized
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/\$\$[\s\S]*?\$\$/g, ' ');

  const withoutHeadingLines = withoutBlocks.replace(/^\s*#{1,6}\s+.*$/gm, '');
  const headingResolved = withoutHeadingLines.trim()
    ? withoutHeadingLines
    : withoutBlocks.replace(/^\s*#{1,6}\s+/gm, '');

  const text = headingResolved
    .replace(/^\s*[-*+]\s+/gm, '')
    .replace(/^\s*\d+\.\s+/gm, '')
    .replace(/^\s*>\s?/gm, '')
    .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\$([^$\n]+)\$/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/(^|[^\w])_([^_\n]+)_([^\w]|$)/g, '$1$2$3')
    .replace(/\s+/g, ' ')
    .trim();

  if (!text) {
    return '';
  }

  if (maxLength > 0 && text.length > maxLength) {
    const slice = text.slice(0, maxLength);
    const lastSpace = slice.lastIndexOf(' ');
    const truncated = lastSpace > 0 ? slice.slice(0, lastSpace) : slice;
    return `${truncated.trimEnd()}...`;
  }

  return text;
}

/**
 * Normalizes a markdown heading into a stable URL-safe anchor slug.
 * Supports Unicode letters (including Thai) and strips inline markdown syntax.
 */
export function slugifyHeading(rawHeading: string): string {
  const plain = rawHeading
    .replace(/!\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]*)`/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/__([^_]+)__/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/(^|[^\w])_([^_\n]+)_([^\w]|$)/g, '$1$2$3')
    .replace(/<[^>]+>/g, '')
    .normalize('NFKC')
    .toLowerCase()
    .trim()
    .replace(/[^\p{L}\p{M}\p{N}\s-]/gu, '')
    .replace(/[\s_-]+/g, '-')
    .replace(/^-+|-+$/g, '');

  return plain || 'section';
}

/**
 * Creates a per-document slug generator that disambiguates duplicate headings.
 */
export function createHeadingSlugger(): (rawHeading: string) => string {
  const seen = new Set<string>();
  return (rawHeading: string): string => {
    const base = slugifyHeading(rawHeading);
    if (!seen.has(base)) {
      seen.add(base);
      return base;
    }
    let suffix = 2;
    while (seen.has(`${base}-${suffix}`)) {
      suffix += 1;
    }
    const unique = `${base}-${suffix}`;
    seen.add(unique);
    return unique;
  };
}
