/** @type {import('tailwindcss').Config} */
module.exports = {
  content: ["./app/**/*.{js,ts,jsx,tsx}", "./components/**/*.{js,ts,jsx,tsx}"],
  theme: {
    extend: {
      colors: {
        canvas: "#14171a",
        canvas2: "#1b1f23",
        canvas3: "#22272c",
        mist: "#ece9e2",
        mist2: "#9aa0a6",
        amber: "#d98e3f",
        amber2: "#f0b06b",
        sage: "#5fb08c",
        rose: "#d9706a",
        line: "rgba(236,233,226,0.10)",
        line2: "rgba(236,233,226,0.18)",
      },
      fontFamily: {
        display: ["'Fraunces'", "ui-serif", "Georgia", "serif"],
        body: ["'Inter'", "system-ui", "sans-serif"],
        mono: ["'IBM Plex Mono'", "ui-monospace", "monospace"],
      },
      borderRadius: {
        DEFAULT: "10px",
      },
    },
  },
  plugins: [],
};
