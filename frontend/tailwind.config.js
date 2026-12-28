/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      colors: {
        void: '#0e0e0e',
        canvas: '#131313',
        surface: '#1f1f1f',
        'surface-low': '#1c1b1b',
        'surface-inset': '#1b1b1b',
        'surface-high': '#2a2a2a',
        'surface-highest': '#353534',
        primary: '#ffb1c3',
        'on-primary': '#66002c',
        'primary-container': '#ff4b89',
        'primary-soft': '#ffd9e0',
        tertiary: '#00dbe9',
        'tertiary-bg': '#002f33',
        'tertiary-border': '#00a0aa',
        'text-main': '#e2e2e2',
        'text-silver': '#e5e2e1',
        'text-muted': '#e5bcc4',
        'outline-subtle': '#5c3f45',
        'outline-variant': '#524346',
      },
      fontFamily: {
        sans: ['"DM Sans"', 'sans-serif'],
        dm: ['"DM Sans"', 'sans-serif'],
        space: ['"DM Sans"', 'sans-serif'],
        inter: ['"DM Sans"', 'sans-serif'],
        mono: [
          '"JetBrains Mono"',
          'ui-monospace',
          'SFMono-Regular',
          'Menlo',
          'Monaco',
          'Consolas',
          'monospace',
        ],
      },
      boxShadow: {
        'pink-glow': '0 0 22px rgba(255, 177, 195, 0.35)',
        'pink-glow-sm': '0 0 14px rgba(255, 177, 195, 0.25)',
        'pink-glow-lg': '0 0 28px rgba(255, 177, 195, 0.55)',
        'cyan-glow': '0 0 16px rgba(0, 219, 233, 0.25)',
        'hero-glass':
          '0 0 20px rgba(255, 177, 195, 0.2), 0 24px 48px -12px rgba(0, 0, 0, 0.65)',
      },
      borderRadius: {
        card: '32px',
      },
    },
  },
  plugins: [],
};
