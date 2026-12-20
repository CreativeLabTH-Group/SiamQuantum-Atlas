import { clsx, type ClassValue } from 'clsx'
import { twMerge } from 'tailwind-merge'

export function cn(...inputs: ClassValue[]) {
  return twMerge(clsx(inputs))
}

export function getCanvasColor(): string {
  if (typeof document === 'undefined') return '#080F1B'
  return (
    getComputedStyle(document.documentElement).getPropertyValue('--sqa-canvas').trim() ||
    '#080F1B'
  )
}
