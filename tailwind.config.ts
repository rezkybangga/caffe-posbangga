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
        odoo: {
          purple: "#714B67",
          purpleDark: "#5A3B52",
          teal: "#017E84",
          tealDark: "#016267",
          amber: "#F59E0B",
          bg: "#F8F9FA",
        },
      },
    },
  },
  plugins: [],
};
export default config;
