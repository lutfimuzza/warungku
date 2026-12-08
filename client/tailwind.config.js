/** @type {import('tailwindcss').Config} */
export default {
  content: ['./index.html', './src/**/*.{js,jsx,ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['"Plus Jakarta Sans"', 'system-ui', '-apple-system', 'sans-serif'],
        serif: ['"Instrument Serif"', 'Georgia', 'serif'],
      },
      colors: {
        warung: {
          bg: '#FAF8F5',
          surface: '#FFFFFF',
          ink: '#1C1917',
          muted: '#78716C',
          border: '#E7E5E4',
          primary: '#1F5E4B',
          'primary-hover': '#184A3B',
          accent: '#B45309',
        },
      },
    },
  },
  plugins: [],
};
