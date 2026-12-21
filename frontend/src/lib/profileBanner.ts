import type { CSSProperties } from 'vue'

export type ProfileBannerId = 'default' | 'aurora' | 'quantum' | 'midnight'

export interface ProfileBannerTheme {
  readonly id: ProfileBannerId
  readonly label: string
  readonly style: CSSProperties
}

export const PROFILE_BANNER_THEMES: readonly ProfileBannerTheme[] = [
  {
    id: 'default',
    label: 'Default',
    style: {
      backgroundColor: '#071a33',
      backgroundImage:
        'radial-gradient(circle at 82% 18%, rgba(56, 189, 248, 0.78), transparent 40%), radial-gradient(circle at 68% 88%, rgba(14, 165, 233, 0.38), transparent 46%), linear-gradient(135deg, #061224 0%, #0a2540 44%, #0f3f66 100%)',
      boxShadow:
        'inset 0 0 0 1px rgba(56, 189, 248, 0.55), inset 0 1px 0 rgba(186, 230, 253, 0.45)',
    },
  },
  {
    id: 'aurora',
    label: 'Aurora',
    style: {
      backgroundColor: '#04231f',
      backgroundImage:
        'radial-gradient(ellipse at 80% 16%, rgba(94, 234, 212, 0.78), transparent 42%), radial-gradient(ellipse at 62% 92%, rgba(45, 212, 191, 0.48), transparent 46%), radial-gradient(ellipse at 30% 10%, rgba(16, 185, 129, 0.32), transparent 45%), linear-gradient(135deg, #021d1a 0%, #064e3b 46%, #0f766e 100%)',
      boxShadow:
        'inset 0 0 0 1px rgba(94, 234, 212, 0.5), inset 0 1px 0 rgba(167, 243, 208, 0.38)',
    },
  },
  {
    id: 'quantum',
    label: 'Quantum',
    style: {
      backgroundColor: '#1b0b3a',
      backgroundImage:
        'radial-gradient(circle at 82% 22%, rgba(217, 70, 239, 0.72), transparent 42%), radial-gradient(circle at 64% 88%, rgba(59, 130, 246, 0.65), transparent 46%), linear-gradient(135deg, #160a33 0%, #2e1065 45%, #4c1d95 100%)',
      boxShadow:
        'inset 0 0 0 1px rgba(129, 140, 248, 0.55), inset 0 1px 0 rgba(233, 213, 255, 0.35)',
    },
  },
  {
    id: 'midnight',
    label: 'Midnight',
    style: {
      backgroundColor: '#0b0a09',
      backgroundImage:
        'radial-gradient(ellipse at 78% 100%, rgba(251, 191, 36, 0.74), transparent 50%), radial-gradient(ellipse at 64% 82%, rgba(245, 158, 11, 0.42), transparent 44%), linear-gradient(180deg, #0a0908 0%, #14110c 52%, #2a1d09 100%)',
      boxShadow:
        'inset 0 0 0 1px rgba(251, 191, 36, 0.46), inset 0 1px 0 rgba(253, 230, 138, 0.34)',
    },
  },
]

const PROFILE_COVER_VARIANTS = ['datasets', 'models', 'notebooks', 'courses', 'competitions'] as const

export function getProfileBannerTheme(variant: string | null | undefined): ProfileBannerTheme {
  const normalized = typeof variant === 'string' ? variant.trim().toLowerCase() : ''
  return PROFILE_BANNER_THEMES.find((theme) => theme.id === normalized) ?? PROFILE_BANNER_THEMES[0]
}

export function getProfileCoverImage(variant: string | null | undefined): string | null {
  const normalized = typeof variant === 'string' ? variant.trim().toLowerCase() : ''
  if (!(PROFILE_COVER_VARIANTS as readonly string[]).includes(normalized)) return null
  return `/covers/${normalized}.jpg`
}
