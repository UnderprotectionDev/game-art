import config from "ultracite/oxfmt";

export default {
  ...config,
  ignorePatterns: [
    ...config.ignorePatterns,
    "docs/**",
    "structure.md",
    "AGENTS.md",
    "CLAUDE.md",
    "GLOSSARY.md",
    "**/routeTree.gen.ts",
    "**/out/**",
    "**/dist/**",
    "**/storybook-static/**",
    "**/target/**",
    "**/bun.lock",
  ],
};
