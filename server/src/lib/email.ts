export interface PasswordResetEmail {
  to: string
  resetToken: string
  resetUrl: string
}

export interface EmailEnv {
  RESEND_API_KEY?: string
  EMAIL_FROM?: string
  NODE_ENV?: string
  APP_ENV?: string
}

export interface EmailProvider {
  sendPasswordResetEmail(message: PasswordResetEmail): Promise<void>
}

export type PasswordResetResult =
  | { status: 'sent' }
  | { status: 'dev_fallback' }
  | { status: 'unconfigured' }
  | { status: 'failed'; error: string }

export function isProduction(env?: EmailEnv | null): boolean {
  return (
    env?.NODE_ENV === 'production' ||
    env?.APP_ENV === 'production' ||
    process.env.NODE_ENV === 'production' ||
    process.env.APP_ENV === 'production'
  )
}

export function isBunRuntime(): boolean {
  return typeof (globalThis as { Bun?: unknown }).Bun !== 'undefined'
}

export function isLocalHostname(hostname: string): boolean {
  const normalized = hostname.trim().toLowerCase().replace(/^\[|\]$/g, '')
  return normalized === 'localhost' || normalized === '127.0.0.1' || normalized === '::1'
}

export function isDevFallbackAllowed(env?: EmailEnv | null, requestUrl?: string): boolean {
  if (!isBunRuntime()) return false
  if (isProduction(env)) return false
  const nodeEnv = env?.NODE_ENV ?? process.env.NODE_ENV
  const appEnv = env?.APP_ENV ?? process.env.APP_ENV
  if (nodeEnv === 'production' || appEnv === 'production') return false
  if (appEnv === 'development') return true
  if (!requestUrl) return false
  try {
    return isLocalHostname(new URL(requestUrl).hostname)
  } catch {
    return false
  }
}

export class ResendEmailProvider implements EmailProvider {
  constructor(
    private readonly apiKey: string,
    private readonly from: string
  ) {}

  async sendPasswordResetEmail({ to, resetUrl }: PasswordResetEmail): Promise<void> {
    const res = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${this.apiKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        from: this.from,
        to: [to],
        subject: 'Reset your SQ Atlas password',
        text: `Use this link to reset your password (valid for 30 minutes):\n\n${resetUrl}\n\nIf you did not request this, you can ignore this email.`,
      }),
      signal: AbortSignal.timeout(10_000),
    })
    if (!res.ok) {
      throw new Error(`Resend responded with HTTP ${res.status}`)
    }
  }
}

export function getEmailProvider(env?: EmailEnv | null): EmailProvider | null {
  const apiKey = env?.RESEND_API_KEY ?? process.env.RESEND_API_KEY
  if (!apiKey) return null
  const from = env?.EMAIL_FROM ?? process.env.EMAIL_FROM ?? 'SQ Atlas <noreply@example.com>'
  return new ResendEmailProvider(apiKey, from)
}

export async function sendPasswordResetEmail(
  message: PasswordResetEmail,
  env?: EmailEnv | null,
  requestUrl?: string
): Promise<PasswordResetResult> {
  const provider = getEmailProvider(env)
  if (!provider) {
    return isDevFallbackAllowed(env, requestUrl ?? message.resetUrl)
      ? { status: 'dev_fallback' }
      : { status: 'unconfigured' }
  }
  try {
    await provider.sendPasswordResetEmail(message)
    return { status: 'sent' }
  } catch (error) {
    return { status: 'failed', error: error instanceof Error ? error.message : 'send failed' }
  }
}
