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
    "**/cn-tables.gen.ts",
    "**/out/**",
    "**/dist/**",
    "**/storybook-static/**",
    "**/target/**",
    "**/bun.lock",
    // Upstream components installed verbatim from their registries/CLI for the
    // landing lab (docs/references/landing/17-tasarim-plani.md); kept unmodified.
    "apps/web/src/features/product/ui/components/{PixelTrail,Crosshair,SplitFlapText,RewriteDiff,RefineFrame,LatticeLoader,AgentRelay,vertical-tabs,stacked-outline-text,sticky-footer-demo}.tsx",
    "apps/web/src/features/product/ui/components/{ui,kokonutui,uicapsule,dither-kit,snake-404,draggable-grid}/**",
  ],
};
