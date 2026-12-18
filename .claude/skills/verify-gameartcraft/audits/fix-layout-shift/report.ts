// Aggregates <dir>/*.json shift recordings into <dir>/report.md.
// Usage: bun report.ts <dir>
import { readdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";

interface Src {
  node: string;
  interactive: boolean;
  from: number[];
  to: number[];
}
interface S {
  t: number;
  step: string;
  value: number;
  afterInput: boolean;
  sources: Src[];
}

const dir = resolve(process.argv[2] ?? ".");
const files = readdirSync(dir)
  .filter((f) => f.endsWith(".json"))
  .toSorted();

/** Chrome CLS: largest session window (gap < 1s, window <= 5s), no recent input. */
function cls(shifts: S[]) {
  let best = 0;
  let cur = 0;
  let start = -1;
  let last = -1;
  for (const s of shifts.filter((x) => !x.afterInput)) {
    if (start < 0 || s.t - last >= 1000 || s.t - start > 5000) {
      cur = 0;
      start = s.t;
    }
    cur += s.value;
    last = s.t;
    best = Math.max(best, cur);
  }
  return best;
}

const lines = [
  "# Layout shifts",
  "",
  "| Flow | Width | CLS (no input) | Shifts | Moved interactive | After input |",
  "| --- | --- | --- | --- | --- | --- |",
];
const detail: string[] = [];
for (const f of files) {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the audit reads JSON it wrote itself
  const { label, width, shifts } = JSON.parse(
    readFileSync(resolve(dir, f), "utf-8")
  ) as { label: string; width: number; shifts: S[] };
  lines.push(
    `| ${label.replace(/-\d+$/u, "")} | ${width} | ${cls(shifts).toFixed(4)} | ${shifts.length} | ${shifts.filter((s) => s.sources.some((x) => x.interactive)).length} | ${shifts.filter((s) => s.afterInput).length} |`
  );
  detail.push("", `## ${label}`, "");
  for (const s of shifts) {
    detail.push(
      `- ${s.t}ms \`${s.step}\` score ${s.value}${s.afterInput ? " (after input)" : ""}`
    );
    for (const x of s.sources) {
      detail.push(
        `  - ${x.interactive ? "**interactive** " : ""}\`${x.node}\` [${x.from.join(",")}] → [${x.to.join(",")}]`
      );
    }
  }
}
writeFileSync(
  resolve(dir, "report.md"),
  `${[...lines, ...detail].join("\n")}\n`
);
console.log(lines.join("\n"));
