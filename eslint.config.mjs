import next from "eslint-config-next/core-web-vitals";
const config = [
  ...next,
  { ignores: [".next/**", "drizzle/**", "next-env.d.ts", ".local-archive/**", ".local-reference/**", ".vercel/**"] },
];
export default config;
