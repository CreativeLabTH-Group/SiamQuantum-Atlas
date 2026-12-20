export type VideoProvider = 'youtube' | 'vimeo'

export interface NormalizedVideo {
  provider: VideoProvider
  id: string
}

export class VideoValidationError extends Error {
  readonly status = 400
  readonly code = 'invalid_video_url'

  constructor(message: string) {
    super(message)
    this.name = 'VideoValidationError'
  }
}

const YOUTUBE_ID_RE = /^[A-Za-z0-9_-]{11}$/
const VIMEO_ID_RE = /^\d+$/
const YOUTUBE_HOSTS = new Set(['youtube.com', 'www.youtube.com', 'm.youtube.com'])

/**
 * Validates and normalizes a YouTube or Vimeo video URL into a provider + ID pair.
 * Only accepts https:// URLs on youtube.com, www.youtube.com, m.youtube.com, youtu.be, and vimeo.com.
 */
export function normalizeVideo(url: string): NormalizedVideo {
  const trimmed = url.trim()
  if (!trimmed) {
    throw new VideoValidationError('Video URL must not be empty.')
  }

  let parsed: URL
  try {
    parsed = new URL(trimmed)
  } catch {
    throw new VideoValidationError('Invalid video URL.')
  }

  if (parsed.protocol !== 'https:') {
    throw new VideoValidationError('Video URL must use https.')
  }

  if (parsed.username || parsed.password || parsed.port) {
    throw new VideoValidationError('Video URL must not include credentials or custom ports.')
  }

  const host = parsed.hostname.toLowerCase()

  if (host === 'youtu.be') {
    const segments = parsed.pathname.split('/').filter(Boolean)
    const id = segments[0]
    if (segments.length !== 1 || !id || !YOUTUBE_ID_RE.test(id)) {
      throw new VideoValidationError('Invalid youtu.be video ID.')
    }
    return { provider: 'youtube', id }
  }

  if (YOUTUBE_HOSTS.has(host)) {
    if (parsed.pathname === '/watch') {
      const id = parsed.searchParams.get('v')
      if (!id || !YOUTUBE_ID_RE.test(id)) {
        throw new VideoValidationError('Invalid YouTube watch video ID.')
      }
      return { provider: 'youtube', id }
    }

    const segments = parsed.pathname.split('/').filter(Boolean)
    if (segments.length === 2 && (segments[0] === 'embed' || segments[0] === 'shorts')) {
      const id = segments[1]
      if (!id || !YOUTUBE_ID_RE.test(id)) {
        throw new VideoValidationError('Invalid YouTube video ID.')
      }
      return { provider: 'youtube', id }
    }

    throw new VideoValidationError('Unsupported YouTube URL path.')
  }

  if (host === 'vimeo.com') {
    const segments = parsed.pathname.split('/').filter(Boolean)
    const id = segments[0]
    if (segments.length !== 1 || !id || !VIMEO_ID_RE.test(id)) {
      throw new VideoValidationError('Invalid Vimeo video ID.')
    }
    return { provider: 'vimeo', id }
  }

  throw new VideoValidationError('Only YouTube and Vimeo HTTPS URLs are supported.')
}
