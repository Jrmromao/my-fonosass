/** @type {import('tailwindcss').Config} */
module.exports = {
  // `dark:` follows the `.dark` class on <html>, which only the dashboard sets
  // (components/theme/DashboardThemeProvider.tsx). Public pages stay light.
  darkMode: 'class',
  content: [
    './pages/**/*.{js,ts,jsx,tsx,mdx}',
    './components/**/*.{js,ts,jsx,tsx,mdx}',
    './app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ['var(--font-inter)', 'system-ui', 'sans-serif'],
        display: [
          'var(--font-nunito)',
          'var(--font-inter)',
          'system-ui',
          'sans-serif',
        ],
        // Phoneme labels such as /l/. The system mono font draws "l" like "1".
        phoneme: [
          'var(--font-nunito)',
          'var(--font-inter)',
          'system-ui',
          'sans-serif',
        ],
      },
      colors: {
        background: 'hsl(var(--background))',
        foreground: 'hsl(var(--foreground))',
        // Brand coral ramp — the single source of truth for the accent color.
        coral: {
          50: 'hsl(var(--coral-50))',
          100: 'hsl(var(--coral-100))',
          200: 'hsl(var(--coral-200))',
          300: 'hsl(var(--coral-300))',
          400: 'hsl(var(--coral-400))',
          500: 'hsl(var(--coral-500))',
          600: 'hsl(var(--coral-600))',
          700: 'hsl(var(--coral-700))',
          800: 'hsl(var(--coral-800))',
          900: 'hsl(var(--coral-900))',
          DEFAULT: 'hsl(var(--coral-500))',
        },
        // WhatsApp brand green, only for links that open a WhatsApp chat
        // (DESIGN_SYSTEM.md, "WhatsApp button"). 700 = #075E54: white text
        // 7.7:1 (AA); the lighter brand greens fail AA with white text.
        whatsapp: {
          700: '#075E54',
          800: '#054A42',
        },
        // Logo colors: surfaces only, never text (see DESIGN_SYSTEM.md).
        sun: {
          50: 'hsl(var(--sun-50))',
          100: 'hsl(var(--sun-100))',
          200: 'hsl(var(--sun-200))',
          300: 'hsl(var(--sun-300))',
          400: 'hsl(var(--sun-400))',
          500: 'hsl(var(--sun-500))',
          DEFAULT: 'hsl(var(--sun-400))',
        },
        cream: {
          50: 'hsl(var(--cream-50))',
          100: 'hsl(var(--cream-100))',
          200: 'hsl(var(--cream-200))',
          300: 'hsl(var(--cream-300))',
        },
        // Neutral ramp — navy-tinted. Use this ONE family app-wide (not gray+slate).
        neutral: {
          50: 'hsl(var(--neutral-50))',
          100: 'hsl(var(--neutral-100))',
          200: 'hsl(var(--neutral-200))',
          300: 'hsl(var(--neutral-300))',
          400: 'hsl(var(--neutral-400))',
          500: 'hsl(var(--neutral-500))',
          600: 'hsl(var(--neutral-600))',
          700: 'hsl(var(--neutral-700))',
          800: 'hsl(var(--neutral-800))',
          900: 'hsl(var(--neutral-900))',
        },
        // Alias Tailwind's default `gray` onto the brand neutral ramp so the
        // ~1600 legacy `gray-*` usages across the app render in the brand's
        // navy-tinted neutral automatically. New code should prefer `neutral-*`.
        gray: {
          50: 'hsl(var(--neutral-50))',
          100: 'hsl(var(--neutral-100))',
          200: 'hsl(var(--neutral-200))',
          300: 'hsl(var(--neutral-300))',
          400: 'hsl(var(--neutral-400))',
          500: 'hsl(var(--neutral-500))',
          600: 'hsl(var(--neutral-600))',
          700: 'hsl(var(--neutral-700))',
          800: 'hsl(var(--neutral-800))',
          900: 'hsl(var(--neutral-900))',
        },
        card: {
          DEFAULT: 'hsl(var(--card))',
          foreground: 'hsl(var(--card-foreground))',
        },
        popover: {
          DEFAULT: 'hsl(var(--popover))',
          foreground: 'hsl(var(--popover-foreground))',
        },
        primary: {
          DEFAULT: 'hsl(var(--primary))',
          foreground: 'hsl(var(--primary-foreground))',
        },
        secondary: {
          DEFAULT: 'hsl(var(--secondary))',
          foreground: 'hsl(var(--secondary-foreground))',
        },
        muted: {
          DEFAULT: 'hsl(var(--muted))',
          foreground: 'hsl(var(--muted-foreground))',
        },
        accent: {
          DEFAULT: 'hsl(var(--accent))',
          foreground: 'hsl(var(--accent-foreground))',
        },
        destructive: {
          DEFAULT: 'hsl(var(--destructive))',
          foreground: 'hsl(var(--destructive-foreground))',
        },
        border: 'hsl(var(--border))',
        input: 'hsl(var(--input))',
        ring: 'hsl(var(--ring))',
      },
      backgroundImage: {
        'brand-gradient': 'var(--brand-gradient)',
      },
      fontSize: {
        // Deliberate, Linear-style type scale (size / line-height / tracking).
        xs: ['0.75rem', { lineHeight: '1rem' }],
        sm: ['0.875rem', { lineHeight: '1.375rem' }],
        base: ['1rem', { lineHeight: '1.625rem' }],
        lg: ['1.125rem', { lineHeight: '1.75rem' }],
        xl: ['1.25rem', { lineHeight: '1.75rem', letterSpacing: '-0.01em' }],
        '2xl': ['1.5rem', { lineHeight: '2rem', letterSpacing: '-0.015em' }],
        '3xl': [
          '1.875rem',
          { lineHeight: '2.25rem', letterSpacing: '-0.02em' },
        ],
        '4xl': ['2.25rem', { lineHeight: '2.5rem', letterSpacing: '-0.025em' }],
        '5xl': ['3rem', { lineHeight: '1.1', letterSpacing: '-0.03em' }],
        '6xl': ['3.75rem', { lineHeight: '1.05', letterSpacing: '-0.03em' }],
      },
      keyframes: {
        'skeleton-in': { from: { opacity: '0' }, to: { opacity: '1' } },
        // Christmas hero (components/landing/SeasonalDecor.tsx).
        snowfall: {
          '0%': {
            transform: 'translate3d(0, -2rem, 0) rotate(0deg)',
            opacity: '0',
          },
          '10%': { opacity: '1' },
          '50%': { transform: 'translate3d(1.5rem, 24rem, 0) rotate(120deg)' },
          '90%': { opacity: '1' },
          '100%': {
            transform: 'translate3d(-1rem, 50rem, 0) rotate(240deg)',
            opacity: '0',
          },
        },
        'gentle-bob': {
          '0%, 100%': { transform: 'translateY(0)' },
          '50%': { transform: 'translateY(-6px)' },
        },
      },
      animation: {
        // Pulse that only appears after 150ms, so fast loads never flash.
        skeleton:
          'pulse 2s cubic-bezier(0.4,0,0.6,1) 0.15s infinite, skeleton-in 0.2s ease-out 0.15s backwards',
        snowfall: 'snowfall 9s linear infinite',
        'gentle-bob': 'gentle-bob 3.5s ease-in-out infinite',
      },
      borderRadius: {
        lg: 'var(--radius)',
        md: 'calc(var(--radius) - 2px)',
        sm: 'calc(var(--radius) - 4px)',
      },
    },
  },
  plugins: [require('tailwindcss-animate')],
};
