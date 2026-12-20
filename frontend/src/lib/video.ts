export type VideoProvider = 'youtube' | 'vimeo'

export interface NormalizedVideo {
  provider: VideoProvider
  id: string
}

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/
const VIMEO_ID_RE = /^\d+$/
const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com'])

export function normalizeVideoUrl(rawUrl: string): NormalizedVideo | null {
  const trimmed = rawUrl.trim()
  if (!trimmed) return null

  let url: URL
  try {
    url = new URL(trimmed)
  } catch {
    return null
  }

  if (url.protocol !== 'https:') return null

  const host = url.hostname.toLowerCase()
  const segments = url.pathname.split('/').filter(Boolean)

  if (host === 'youtu.be') {
    const id = segments[0]
    if (segments.length === 1 && id && YOUTUBE_ID_RE.test(id)) {
      return { provider: 'youtube', id }
    }
    return null
  }

  if (YOUTUBE_HOSTS.has(host)) {
    if (url.pathname === '/watch') {
      const id = url.searchParams.get('v') ?? ''
      if (YOUTUBE_ID_RE.test(id)) {
        return { provider: 'youtube', id }
      }
      return null
    }
    if (segments.length === 2 && (segments[0] === 'embed' || segments[0] === 'shorts')) {
      const id = segments[1]
      if (id && YOUTUBE_ID_RE.test(id)) {
        return { provider: 'youtube', id }
      }
    }
    return null
  }

  if (host === 'vimeo.com') {
    const id = segments[0]
    if (segments.length === 1 && id && VIMEO_ID_RE.test(id)) {
      return { provider: 'vimeo', id }
    }
    return null
  }

  return null
}

export function isValidVideoUrl(rawUrl: string): boolean {
  return normalizeVideoUrl(rawUrl) !== null
}
