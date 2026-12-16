import type { Config } from 'tailwindcss'

export default {
  content: [
    './index.html',
    './src/**/*.{vue,js,ts,jsx,tsx}',
  ],
  darkMode: 'class',
  theme: {
    extend: {
      colors: {
        page: 'var(--bg-page)',
        surface: 'var(--bg-surface)',
        'surface-hover': 'var(--bg-surface-hover)',
        subtle: 'var(--border-subtle)',
        primary: 'var(--text-primary)',
        secondary: 'var(--text-secondary)',
        muted: 'var(--text-muted)',
        accent: {
          DEFAULT: 'var(--accent)',
          hover: 'var(--accent-hover)',
          tint: 'var(--accent-tint)',
        },
        danger: 'var(--danger)',
        success: 'var(--success)',
        sq: {
          bg: 'var(--bg-page)',
          sidebar: 'var(--bg-page)',
          surface: 'var(--bg-surface)',
          'surface-2': 'var(--bg-surface-hover)',
          'surface-hover': 'var(--bg-surface-hover)',
          primary: 'var(--accent)',
          secondary: 'var(--success)',
          tertiary: 'var(--accent)',
          warning: '#F59E0B',
          danger: 'var(--danger)',
        },
      },
      borderRadius: {
        sm: 'var(--radius-sm)',
        md: 'var(--radius-md)',
        lg: 'var(--radius-lg)',
      },
      boxShadow: {
        popover: 'var(--shadow-popover)',
      },
      fontFamily: {
        sans: ['"IBM Plex Sans Thai"', 'system-ui', '-apple-system', 'sans-serif'],
        mono: ['"JetBrains Mono"', 'monospace'],
      },
    },
  },
  plugins: [],
} satisfies Config
