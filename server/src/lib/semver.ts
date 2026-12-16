import { z } from 'zod'

export const SEMVER_TAG_REGEX =
  /^v(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-((?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*)(?:\.(?:0|[1-9]\d*|\d*[a-zA-Z-][0-9a-zA-Z-]*))*))?$/

export const versionTagSchema = z
  .string()
  .trim()
  .min(1, 'Version tag is required.')
  .max(64, 'Version tag must be at most 64 characters.')
  .regex(
    SEMVER_TAG_REGEX,
    'Version tag must use strict semver with v prefix (e.g. v1.0.0 or v1.0.0-rc.1).'
  )

export interface ParsedSemver {
  major: number
  minor: number
  patch: number
  prerelease: string[]
}

export function parseSemver(tag: string): ParsedSemver | null {
  const match = SEMVER_TAG_REGEX.exec(tag.trim())
  if (!match) return null
  return {
    major: Number(match[1]),
    minor: Number(match[2]),
    patch: Number(match[3]),
    prerelease: match[4] ? match[4].split('.') : [],
  }
}

function comparePrereleaseIdentifier(a: string, b: string): number {
  const aNumeric = /^\d+$/.test(a)
  const bNumeric = /^\d+$/.test(b)
  if (aNumeric && bNumeric) return Number(a) - Number(b)
  if (aNumeric) return -1
  if (bNumeric) return 1
  if (a < b) return -1
  if (a > b) return 1
  return 0
}

/**
 * Compares two strict semver tags using SemVer 2.0.0 precedence.
 * Returns > 0 if a > b, < 0 if a < b, 0 if equal.
 */
export function compareSemver(a: string, b: string): number {
  const pa = parseSemver(a)
  const pb = parseSemver(b)
  if (!pa && !pb) return a.localeCompare(b)
  if (!pa) return -1
  if (!pb) return 1

  if (pa.major !== pb.major) return pa.major - pb.major
  if (pa.minor !== pb.minor) return pa.minor - pb.minor
  if (pa.patch !== pb.patch) return pa.patch - pb.patch

  const aPre = pa.prerelease
  const bPre = pb.prerelease
  if (aPre.length === 0 && bPre.length === 0) return 0
  if (aPre.length === 0) return 1
  if (bPre.length === 0) return -1

  const len = Math.max(aPre.length, bPre.length)
  for (let i = 0; i < len; i += 1) {
    const aPart = aPre[i]
    const bPart = bPre[i]
    if (aPart === undefined) return -1
    if (bPart === undefined) return 1
    const cmp = comparePrereleaseIdentifier(aPart, bPart)
    if (cmp !== 0) return cmp
  }
  return 0
}

export function pickLatestSemver(tags: string[]): string | null {
  let best = tags[0]
  if (best === undefined) return null
  for (let i = 1; i < tags.length; i += 1) {
    const tag = tags[i]
    if (tag !== undefined && compareSemver(tag, best) > 0) {
      best = tag
    }
  }
  return best
}
