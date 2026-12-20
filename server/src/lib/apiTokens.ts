export const SCOPES = [
  'read',
  'datasets:write',
  'submissions:write',
  'notebooks:write',
  'models:write',
  'discussions:write',
] as const

export type Scope = (typeof SCOPES)[number]

export const EXPIRY_DAYS = [7, 30, 90, 365] as const
export type ExpiryDays = (typeof EXPIRY_DAYS)[number]
export const DEFAULT_EXPIRY_DAYS: ExpiryDays = 90
export const MAX_ACTIVE_TOKENS = 10

export const TOKEN_PREFIX = 'sqa_pat_'
export const TOKEN_REGEX = /^sqa_pat_([A-Za-z0-9]{8})_([A-Za-z0-9_-]{43})$/

const BASE62 = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789'
const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_'

function randomBase62(length: number): string {
  const limit = 256 - (256 % BASE62.length)
  let result = ''
  while (result.length < length) {
    const bytes = crypto.getRandomValues(new Uint8Array(Math.max(16, (length - result.length) * 2)))
    for (const byte of bytes) {
      if (byte >= limit) continue
      const char = BASE62.charAt(byte % BASE62.length)
      result += char
      if (result.length === length) break
    }
  }
  return result
}

function encodeBase64Url(bytes: Uint8Array): string {
  let result = ''
  for (let index = 0; index < bytes.length; index += 3) {
    const b0 = bytes[index] ?? 0
    const b1 = bytes[index + 1]
    const b2 = bytes[index + 2]
    result += BASE64URL.charAt(b0 >> 2)
    result += BASE64URL.charAt(((b0 & 0x03) << 4) | ((b1 ?? 0) >> 4))
    if (b1 === undefined) break
    result += BASE64URL.charAt(((b1 & 0x0f) << 2) | ((b2 ?? 0) >> 6))
    if (b2 === undefined) break
    result += BASE64URL.charAt(b2 & 0x3f)
  }
  return result
}

interface DigestSubtleCrypto {
  digest(algorithm: 'SHA-256', data: Uint8Array): Promise<ArrayBuffer>
}

interface GlobalWithSubtleCrypto {
  crypto: {
    subtle: DigestSubtleCrypto
  }
}

export async function hashToken(token: string): Promise<string> {
  const { subtle } = (globalThis as unknown as GlobalWithSubtleCrypto).crypto
  const digest = await subtle.digest('SHA-256', new TextEncoder().encode(token))
  const bytes = new Uint8Array(digest)
  let hex = ''
  for (const byte of bytes) {
    hex += byte.toString(16).padStart(2, '0')
  }
  return hex
}

export function timingSafeEqualHex(a: string, b: string): boolean {
  if (a.length !== b.length) return false
  let diff = 0
  for (let index = 0; index < a.length; index += 1) {
    diff |= a.charCodeAt(index) ^ b.charCodeAt(index)
  }
  return diff === 0
}

export async function generateToken(): Promise<{ token: string; prefix: string; hash: string }> {
  const prefix = randomBase62(8)
  const secret = encodeBase64Url(crypto.getRandomValues(new Uint8Array(32)))
  const token = `${TOKEN_PREFIX}${prefix}_${secret}`
  const hash = await hashToken(token)
  return { token, prefix, hash }
}
