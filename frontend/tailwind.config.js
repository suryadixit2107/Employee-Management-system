import colors from "tailwindcss/colors";

/** @type {import('tailwindcss').Config} */
// Colours follow the OJI website (ojionline.in): warm orange, deep red, cream backgrounds.
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: {
          50: "#FFF6EE",
          100: "#FFE9D7",
          200: "#FFD0A8",
          300: "#FFB06F",
          400: "#FF8F3A",
          500: "#FF7B12", // OJI orange (accents, focus rings)
          600: "#C94001", // buttons / links: readable with white text (4.98:1)
          700: "#A33403",
          800: "#7A2804",
          900: "#351505", // OJI dark brown
        },
        oji: {
          red: "#C01603",
          amber: "#F99A2A",
          ink: "#200B00",
          cream: "#FBF8F4",
          sand: "#F1EFEB",
        },
        // warm greys instead of cool blue-greys, to match the OJI look
        slate: colors.stone,
      },
      fontFamily: {
        sans: ['"Wix Madefor Text"', "system-ui", "-apple-system", '"Segoe UI"', "Roboto", "Arial", "sans-serif"],
        display: ['"Wix Madefor Display"', '"Wix Madefor Text"', "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [],
};
