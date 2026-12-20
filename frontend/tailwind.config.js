import colors from "tailwindcss/colors";
import plugin from "tailwindcss/plugin";

/** @type {import('tailwindcss').Config} */
// Colours follow the OJI website (ojionline.in): warm orange, deep red, cream backgrounds.
//
// Dark mode: the greys, the soft brand tints and the status colours are CSS variables.
// Light mode uses the normal values; under <html class="dark"> each scale is re-stepped
// (light tints become dark tints, dark text becomes light text), so every page works
// in both themes without a dark: class on each element.

const rgb = (hex) => {
  const n = parseInt(hex.slice(1), 16);
  return `${(n >> 16) & 255} ${(n >> 8) & 255} ${n & 255}`;
};
const STEPS = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
const variable = (name) => `rgb(var(--c-${name}) / <alpha-value>)`;
const scale = (family) => Object.fromEntries(STEPS.map((s) => [s, variable(`${family}-${s}`)]));

// warm greys (stone) - light values, then the dark-mode steps (reversed, a little lifted)
const GREY_LIGHT = colors.stone;
const GREY_DARK = {
  50: "#171412", 100: "#26221f", 200: "#38322e", 300: "#524b46", 400: "#8a837e",
  500: "#a8a29e", 600: "#c4bfba", 700: "#d6d3d1", 800: "#e7e5e4", 900: "#f5f5f4", 950: "#fafaf9",
};

// status families: tints become dark tints, text steps become light
const STATUS = ["green", "red", "amber", "sky", "yellow", "orange", "violet"];
const darkStatus = (c) => ({
  50: c[950], 100: c[900], 200: c[800], 300: c[700], 400: c[400], 500: c[500],
  600: c[400], 700: c[300], 800: c[200], 900: c[100], 950: c[50],
});

const BRAND = {
  50: "#FFF6EE", 100: "#FFE9D7", 200: "#FFD0A8", 300: "#FFB06F", 400: "#FF8F3A",
  500: "#FF7B12", // OJI orange (accents, focus rings)
  600: "#C94001", // buttons / links: readable with white text (4.98:1)
  700: "#A33403", 800: "#7A2804", 900: "#351505", // OJI dark brown
};
// only the soft tints change in dark mode; text uses of brand-600..800 are lifted in index.css
const BRAND_DARK = { ...BRAND, 50: "#2B1608", 100: "#3D1E0A", 200: "#5C2C0C", 300: "#8A3F10" };
const BRAND_VARS = [50, 100, 200, 300];

const SURFACE = {
  light: { white: "#FFFFFF", cream: "#FBF8F4", sand: "#F1EFEB" },
  dark: { white: "#1F1B18", cream: "#12100E", sand: "#2A2522" },
};

function vars(mode) {
  const out = {};
  const grey = mode === "light" ? GREY_LIGHT : GREY_DARK;
  STEPS.forEach((s) => (out[`--c-slate-${s}`] = rgb(grey[s])));
  STATUS.forEach((family) => {
    const values = mode === "light" ? colors[family] : darkStatus(colors[family]);
    STEPS.forEach((s) => (out[`--c-${family}-${s}`] = rgb(values[s])));
  });
  const brand = mode === "light" ? BRAND : BRAND_DARK;
  BRAND_VARS.forEach((s) => (out[`--c-brand-${s}`] = rgb(brand[s])));
  Object.entries(SURFACE[mode]).forEach(([k, v]) => (out[`--c-${k}`] = rgb(v)));
  return out;
}

export default {
  darkMode: "class",
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      colors: {
        brand: { ...BRAND, ...Object.fromEntries(BRAND_VARS.map((s) => [s, variable(`brand-${s}`)])) },
        oji: {
          red: "#C01603",
          amber: "#F99A2A",
          ink: "#200B00",
          cream: variable("cream"),
          sand: variable("sand"),
        },
        surface: variable("white"), // card / panel background (white in light mode)
        // warm greys instead of cool blue-greys, to match the OJI look
        slate: scale("slate"),
        ...Object.fromEntries(STATUS.map((f) => [f, scale(f)])),
      },
      fontFamily: {
        sans: ['"Wix Madefor Text"', "system-ui", "-apple-system", '"Segoe UI"', "Roboto", "Arial", "sans-serif"],
        display: ['"Wix Madefor Display"', '"Wix Madefor Text"', "system-ui", "sans-serif"],
      },
    },
  },
  plugins: [
    plugin(({ addBase }) => {
      addBase({ ":root": vars("light"), ".dark": { ...vars("dark"), colorScheme: "dark" } });
    }),
  ],
};
