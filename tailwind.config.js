// Values live as CSS variables in src/index.css; see STYLE.md
const token = (name) => `rgb(var(--${name}) / <alpha-value>)`

/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    "./index.html",
    "./src/**/*.{js,jsx,ts,tsx}",
  ],
  theme: {
    // Replaces Tailwind's palette, so only tokens can be used
    colors: {
      transparent: 'transparent',
      current: 'currentColor',
      canvas: token('canvas'),
      surface: token('surface'),
      hover: token('hover'),
      line: token('line'),
      control: token('control'),
      ink: token('ink'),
      muted: token('muted'),
      accent: token('accent'),
      'accent-strong': token('accent-strong'),
      'on-accent': token('on-accent'),
      success: token('success'),
      warning: token('warning'),
      danger: token('danger'),
    },
    extend: {
      fontFamily: {
        sans: 'var(--font-sans)',
        mono: 'var(--font-mono)',
      },
      borderRadius: {
        DEFAULT: 'var(--radius)',
      },
    },
  },
  plugins: [],
}
