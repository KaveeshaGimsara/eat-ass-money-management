import type { Config } from "tailwindcss";
const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: { extend: { colors: { ink: "#18212F", muted: "#778294", canvas: "#F5F7FA", line: "#E8ECF2", brand: "#5B6CFF", mint: "#19A982" }, boxShadow: { soft: "0 10px 35px rgba(28, 39, 58, .055)" } } },
  plugins: [],
};
export default config;
