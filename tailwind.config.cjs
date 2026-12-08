/** @type {import('tailwindcss').Config} */
module.exports = {
  content: [
    './index.html',
    './src/**/*.{ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        surface: {
          950: '#09090b',
          900: '#0f1014',
          850: '#14151b',
          800: '#1a1b23',
          700: '#252732',
        },
        accent: {
          500: '#7c6ff6',
          400: '#9489fa',
          600: '#6455e6',
        },
      },
      fontFamily: {
        sans: ['"Segoe UI Variable"', '"Segoe UI"', 'Inter', 'system-ui', 'sans-serif'],
      },
    },
  },
  plugins: [],
};
