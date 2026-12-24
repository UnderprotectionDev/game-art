import { readFileSync } from "node:fs";

const site = "apps/web/dist/client";

// The prerendered page lists its whole static import graph as preloads.
const landing = [
  ...new Set(
    readFileSync(`${site}/index.html`, "utf-8").match(
      /\/assets\/[^"'\s]+\.js/gu
    )
  ),
];
if (landing.length === 0) {
  throw new Error(`${site}/index.html references no JavaScript.`);
}

export default [
  {
    name: "Web landing JS",
    path: landing.map((file) => `${site}${file}`),
    limit: "155 kB",
  },
  {
    name: "Web JS, all pages",
    path: `${site}/assets/*.js`,
    limit: "294 kB",
  },
];
