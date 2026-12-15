/** @type {import('tailwindcss').Config} */
const c = (v) => `rgb(var(--${v}) / <alpha-value>)`;
export default {
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  darkMode: ["class", '[data-theme="dark"]'],
  theme: {
    extend: {
      colors: {
        bg: c("bg"), surface: c("surface"), raised: c("raised"), line: c("line"),
        ink: c("ink"), mute: c("mute"), faint: c("faint"),
        accent: c("accent"), "accent-ink": c("accent-ink"),
        good: c("good"), warn: c("warn"), bad: c("bad"), info: c("info"), violet: c("violet"),
        prot: c("prot"), carb: c("carb"), gord: c("gord"),
      },
      fontFamily: {
        display: ['"Inter Variable"', "system-ui", "sans-serif"],
        sans: ['"Inter Variable"', "system-ui", "sans-serif"],
      },
      borderRadius: { xl2: "1.25rem" },
      keyframes: {
        rise: { "0%": { opacity: 0, transform: "translateY(8px)" }, "100%": { opacity: 1, transform: "none" } },
        pop: { "0%": { transform: "scale(.9)", opacity: 0 }, "100%": { transform: "scale(1)", opacity: 1 } },
        sheet: { "0%": { transform: "translateY(12px) scale(.98)", opacity: 0 }, "100%": { transform: "none", opacity: 1 } },
        fade: { "0%": { opacity: 0 }, "100%": { opacity: 1 } },
      },
      animation: { rise: "rise .4s ease both", pop: "pop .2s ease both", sheet: "sheet .25s ease both", fade: "fade .25s ease both" },
    },
  },
  plugins: [],
};
