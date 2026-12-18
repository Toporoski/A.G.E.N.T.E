export default {
  content: ['./index.html', './src/**/*.{ts,tsx}'],
  theme: {
    extend: {
      fontFamily: {
        sans: ['Inter', 'system-ui', 'sans-serif'],
        mono: ['JetBrains Mono', 'ui-monospace', 'SFMono-Regular', 'monospace'],
      },
      colors: {
        obsidian: {
          950: '#050608',
          900: '#0a0c10',
          850: '#0f1218',
          800: '#151922',
          700: '#212633',
        },
        ordo: {
          blood: '#dc2626',
          death: '#a1a1aa',
          knowledge: '#eab308',
          energy: '#a855f7',
          fear: '#e2e8f0',
        },
      },
    },
  },
  plugins: [],
};
