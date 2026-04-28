import forms from '@tailwindcss/forms';

export default {
  content: [
    './index.html',
    './src/**/*.{js,jsx,ts,tsx}',
  ],
  theme: {
    extend: {
      colors: {
        surface: '#0F172A',
        panel: '#1E293B',
        accent: '#3B82F6',
        success: '#22C55E',
        highlight: '#A78BFA',
        textPrimary: '#F1F5F9',
        textSecondary: '#94A3B8',
      },
      boxShadow: {
        glow: '0 24px 80px rgba(15, 23, 42, 0.35)',
      },
    },
  },
  plugins: [forms],
};
