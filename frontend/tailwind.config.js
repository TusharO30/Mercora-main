/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ['./app/**/*.{js,ts,jsx,tsx,mdx}', './components/**/*.{js,ts,jsx,tsx,mdx}'],
  theme: {
    container: { center: true, padding: { DEFAULT: '1rem', md: '1.5rem', xl: '2rem' } },
    extend: {
      colors: {
        // Every text/background pairing used in the UI is checked against WCAG AA (4.5:1).
        brand: { DEFAULT: '#E11D54', bright: '#FF3F6C', dark: '#B8123F', soft: '#FFF0F4' },
        ink: { DEFAULT: '#282C3F', 2: '#535766', 3: '#696E79', 4: '#94969F' }, // 4 = decorative only
        line: '#EAEAEC',
        surface: { DEFAULT: '#F5F5F6', 2: '#FAFAFB' },
        success: { DEFAULT: '#0B7A63', soft: '#E6F6F2' },
        flash: { DEFAULT: '#C2410C', soft: '#FFF1E8', bright: '#FF905A' },
        danger: { DEFAULT: '#C62828', soft: '#FDECEC' },
      },
      fontFamily: { sans: ['var(--font-sans)', 'system-ui', '-apple-system', 'Segoe UI', 'Roboto', 'sans-serif'] },
      boxShadow: {
        card: '0 1px 2px rgba(40,44,63,.06), 0 4px 16px rgba(40,44,63,.06)',
        pop: '0 8px 30px rgba(40,44,63,.16)',
        header: '0 2px 4px rgba(40,44,63,.08)',
      },
      keyframes: {
        'fade-up': { from: { opacity: 0, transform: 'translateY(8px)' }, to: { opacity: 1, transform: 'none' } },
        'slide-in': { from: { transform: 'translateX(-100%)' }, to: { transform: 'none' } },
        'sheet-up': { from: { transform: 'translateY(100%)' }, to: { transform: 'none' } },
        shimmer: { '100%': { transform: 'translateX(100%)' } },
        'pulse-ring': {
          '0%': { boxShadow: '0 0 0 0 rgba(255,144,90,.55)' },
          '70%': { boxShadow: '0 0 0 7px rgba(255,144,90,0)' },
          '100%': { boxShadow: '0 0 0 0 rgba(255,144,90,0)' },
        },
      },
      animation: {
        'fade-up': 'fade-up .35s ease-out both', 'slide-in': 'slide-in .25s ease-out both',
        'sheet-up': 'sheet-up .28s ease-out both', 'pulse-ring': 'pulse-ring 1.8s infinite',
      },
    },
  },
  plugins: [],
};
