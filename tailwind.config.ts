import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        brand: "rgb(var(--brand-primary))",
        "brand-accent": "rgb(var(--brand-accent))",
        "brand-muted": "rgb(var(--brand-muted))",
      },
    },
  },
  plugins: [],
};
export default config;
