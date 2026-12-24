/// <reference types="node" />
import { builtinModules } from "node:module";

import core from "ultracite/oxlint/core";
import react from "ultracite/oxlint/react";
import vitest from "ultracite/oxlint/vitest";

const noNative = ["@gameartcraft/native", "@gameartcraft/native/*"];
const noNode = ["node:*"];
const noElectron = ["electron", "electron/*"];
const noUi = ["@gameartcraft/ui", "@gameartcraft/ui/*"];
const noApplication = [
  "**/apps/**",
  "@gameartcraft/desktop",
  "@gameartcraft/web",
];

/**
 * @param {string} root Source directory owning the imports.
 * @param {string[]} patterns Module paths outside that boundary.
 */
function restrictImports(root, patterns) {
  return {
    files: [`${root}/**/*.{ts,tsx}`],
    rules: {
      "import/no-dynamic-require": ["error", { esmodule: true }],
      "no-restricted-imports": [
        "error",
        { patterns, paths: patterns.includes("node:*") ? builtinModules : [] },
      ],
    },
  };
}

export default {
  extends: [core, react, vitest],
  ignorePatterns: [
    "**/routeTree.gen.ts",
    "**/cn-tables.gen.ts",
    "**/node_modules/**",
    "**/out/**",
    "**/dist/**",
    "**/storybook-static/**",
    "**/target/**",
    // Upstream components installed verbatim from their registries/CLI for the
    // landing lab (docs/references/landing/17-tasarim-plani.md); kept unmodified.
    "apps/web/src/features/product/ui/components/{PixelTrail,Crosshair,SplitFlapText,RewriteDiff,RefineFrame,LatticeLoader,AgentRelay,vertical-tabs,stacked-outline-text,sticky-footer-demo}.tsx",
    "apps/web/src/features/product/ui/components/{ui,kokonutui,uicapsule,dither-kit,snake-404,draggable-grid}/**",
  ],
  // Registry code and legacy report tooling retain their upstream idioms.
  // These scoped exceptions are removed when those files are intentionally refactored.
  overrides: [
    restrictImports("apps/desktop/src/renderer", [
      ...noNode,
      ...noElectron,
      ...noNative,
      "**/main/**",
      "**/preload/**",
      "**/worker/**",
    ]),
    restrictImports("apps/desktop/src/main", [
      ...noNative,
      ...noUi,
      "**/renderer/**",
      "**/preload/**",
      "**/worker/**",
    ]),
    restrictImports("apps/desktop/src/preload", [
      ...noNode,
      ...noNative,
      ...noUi,
      "**/renderer/**",
      "**/main/**",
      "**/worker/**",
    ]),
    restrictImports("apps/desktop/src/worker", [
      ...noElectron,
      ...noUi,
      "**/renderer/**",
      "**/main/**",
      "**/preload/**",
    ]),
    restrictImports("packages/contracts/src", [
      ...noApplication,
      ...noNode,
      ...noElectron,
      ...noNative,
      ...noUi,
      "**/packages/ui/**",
      "**/ui/src/**",
    ]),
    restrictImports("packages/ui/src", [
      ...noApplication,
      ...noNode,
      ...noElectron,
      ...noNative,
      "@gameartcraft/contracts",
      "**/contracts/src/**",
    ]),
    {
      files: [
        "packages/ui/src/components/calendar.tsx",
        "packages/ui/src/components/sidebar.tsx",
      ],
      rules: { "eslint/arrow-body-style": "off" },
    },
    {
      files: ["packages/ui/src/components/chart.tsx"],
      rules: { "eslint/complexity": "off" },
    },
    {
      files: [
        "packages/ui/src/components/calendar.tsx",
        "packages/ui/src/components/carousel.tsx",
      ],
      rules: { "eslint/curly": "off" },
    },
    {
      files: [
        "packages/ui/src/components/chart.tsx",
        "packages/ui/src/components/drawer.tsx",
        "packages/ui/src/components/field.tsx",
      ],
      rules: { "eslint/eqeqeq": "off" },
    },
    {
      files: [
        "packages/ui/src/components/code-block.tsx",
        "packages/ui/src/hooks/use-highlighted-code.ts",
      ],
      rules: { "eslint/no-empty-function": "off" },
    },
    {
      files: [
        "packages/ui/src/components/chart.tsx",
        "packages/ui/src/components/drawer.tsx",
      ],
      rules: { "eslint/no-eq-null": "off" },
    },
    {
      files: ["packages/ui/src/components/slider.tsx"],
      rules: { "eslint/no-nested-ternary": "off" },
    },
    {
      files: ["packages/ui/src/components/sidebar.tsx"],
      rules: { "eslint/no-param-reassign": "off" },
    },
    {
      files: [
        "packages/ui/src/components/calendar.tsx",
        "packages/ui/src/components/carousel.tsx",
        "packages/ui/src/components/chart.tsx",
        "packages/ui/src/components/sidebar.tsx",
        "packages/ui/src/lib/highlighter.tsx",
      ],
      rules: { "eslint/no-shadow": "off" },
    },
    {
      files: [
        "packages/ui/src/components/calendar.tsx",
        "packages/ui/src/components/chart.tsx",
        "packages/ui/src/components/code-block.tsx",
        "packages/ui/src/components/navigation-menu.tsx",
        "packages/ui/src/components/progress.tsx",
        "packages/ui/src/components/scroll-area.tsx",
        "packages/ui/src/components/select.tsx",
      ],
      rules: { "eslint/no-use-before-define": "off" },
    },
    {
      files: ["packages/ui/src/components/carousel.tsx"],
      rules: { "eslint/object-shorthand": "off" },
    },
    {
      files: ["packages/ui/src/components/toast.tsx"],
      rules: { "eslint/prefer-destructuring": "off" },
    },
    {
      files: [
        "packages/ui/src/components/chart.tsx",
        "packages/ui/src/components/code-block.tsx",
      ],
      rules: { "eslint/require-unicode-regexp": "off" },
    },
    {
      files: [
        "packages/ui/src/components/alert.tsx",
        "packages/ui/src/components/attachment.tsx",
        "packages/ui/src/components/badge.tsx",
        "packages/ui/src/components/bubble.tsx",
        "packages/ui/src/components/button-group.tsx",
        "packages/ui/src/components/button.tsx",
        "packages/ui/src/components/calendar.tsx",
        "packages/ui/src/components/carousel.tsx",
        "packages/ui/src/components/code-block.tsx",
        "packages/ui/src/components/empty.tsx",
        "packages/ui/src/components/field.tsx",
        "packages/ui/src/components/input-group.tsx",
        "packages/ui/src/components/item.tsx",
        "packages/ui/src/components/marker.tsx",
        "packages/ui/src/components/questionnaire.tsx",
        "packages/ui/src/components/sidebar.tsx",
        "packages/ui/src/components/sonner.tsx",
        "packages/ui/src/components/tabs.tsx",
        "packages/ui/src/components/toggle-group.tsx",
        "packages/ui/src/components/toggle.tsx",
        "packages/ui/src/lib/highlighter.tsx",
      ],
      rules: { "import/consistent-type-specifier-style": "off" },
    },
    {
      files: ["packages/ui/src/components/input-group.tsx"],
      rules: { "jsx-a11y/click-events-have-key-events": "off" },
    },
    {
      files: [
        "packages/ui/src/components/field.tsx",
        "packages/ui/src/components/label.tsx",
      ],
      rules: { "jsx-a11y/label-has-associated-control": "off" },
    },
    {
      files: ["packages/ui/src/components/input-group.tsx"],
      rules: { "jsx-a11y/no-noninteractive-element-interactions": "off" },
    },
    {
      files: ["packages/ui/src/components/code-block.tsx"],
      rules: { "jsx-a11y/no-noninteractive-tabindex": "off" },
    },
    {
      files: [
        "packages/ui/src/components/breadcrumb.tsx",
        "packages/ui/src/components/button-group.tsx",
        "packages/ui/src/components/carousel.tsx",
        "packages/ui/src/components/field.tsx",
        "packages/ui/src/components/input-group.tsx",
        "packages/ui/src/components/input-otp.tsx",
        "packages/ui/src/components/item.tsx",
        "packages/ui/src/components/spinner.tsx",
      ],
      rules: { "jsx-a11y/prefer-tag-over-role": "off" },
    },
    {
      files: ["packages/ui/src/hooks/use-highlighted-code.ts"],
      rules: { "promise/always-return": "off" },
    },
    {
      files: ["packages/ui/src/components/sidebar.tsx"],
      rules: { "react/button-has-type": "off" },
    },
    {
      files: ["packages/ui/src/components/sidebar.tsx"],
      rules: { "react/hook-use-state": "off" },
    },
    {
      files: [
        "packages/ui/src/components/carousel.tsx",
        "packages/ui/src/components/chart.tsx",
        "packages/ui/src/components/toggle-group.tsx",
      ],
      rules: { "react/jsx-no-constructed-context-values": "off" },
    },
    {
      files: ["packages/ui/src/components/chart.tsx"],
      rules: { "react/no-danger": "off" },
    },
    {
      files: ["packages/ui/src/components/toast.tsx"],
      rules: { "react/no-object-type-as-default-prop": "off" },
    },
    {
      files: ["packages/ui/src/components/calendar.tsx"],
      rules: { "react/no-unstable-nested-components": "off" },
    },
    {
      files: [
        "packages/ui/src/components/carousel.tsx",
        "packages/ui/src/hooks/use-mobile.ts",
      ],
      rules: { "react/set-state-in-effect": "off" },
    },
    {
      files: ["packages/ui/src/components/toast.tsx"],
      rules: { "react/todo": "off" },
    },
    {
      files: ["packages/ui/src/components/field.tsx"],
      rules: { "typescript/array-type": "off" },
    },
    {
      files: [
        "packages/ui/src/components/carousel.tsx",
        "packages/ui/src/components/code-block.tsx",
      ],
      rules: { "typescript/consistent-return": "off" },
    },
    {
      files: [
        "packages/ui/src/components/carousel.tsx",
        "packages/ui/src/components/chart.tsx",
        "packages/ui/src/components/drawer.tsx",
        "packages/ui/src/components/sidebar.tsx",
      ],
      rules: { "typescript/consistent-type-definitions": "off" },
    },
    {
      files: [
        "packages/ui/src/components/code-block.tsx",
        "packages/ui/src/components/sidebar.tsx",
        "packages/ui/src/hooks/use-mobile.ts",
      ],
      rules: { "typescript/no-confusing-void-expression": "off" },
    },
    {
      files: ["packages/ui/src/components/toggle-group.tsx"],
      rules: { "typescript/no-import-type-side-effects": "off" },
    },
    {
      files: ["packages/ui/src/components/chart.tsx"],
      rules: { "typescript/no-unnecessary-type-assertion": "off" },
    },
    {
      files: ["packages/ui/src/components/chart.tsx"],
      rules: { "typescript/no-unsafe-argument": "off" },
    },
    {
      files: ["packages/ui/src/components/chart.tsx"],
      rules: { "typescript/no-unsafe-assignment": "off" },
    },
    {
      files: ["packages/ui/src/components/chart.tsx"],
      rules: { "typescript/no-unsafe-member-access": "off" },
    },
    {
      files: [
        "packages/ui/src/components/aspect-ratio.tsx",
        "packages/ui/src/components/chart.tsx",
        "packages/ui/src/components/input-group.tsx",
        "packages/ui/src/components/sidebar.tsx",
        "packages/ui/src/components/sonner.tsx",
        "packages/ui/src/components/toggle-group.tsx",
        "packages/ui/src/lib/highlighter.tsx",
      ],
      rules: { "typescript/no-unsafe-type-assertion": "off" },
    },
    {
      files: ["packages/ui/src/components/toggle-group.tsx"],
      rules: { "typescript/prefer-nullish-coalescing": "off" },
    },
    {
      files: [
        "packages/ui/src/components/field.tsx",
        "packages/ui/src/lib/highlighter.tsx",
      ],
      rules: { "typescript/promise-function-async": "off" },
    },
    {
      files: ["packages/ui/src/components/chart.tsx"],
      rules: { "typescript/restrict-template-expressions": "off" },
    },
    {
      files: [
        "packages/ui/src/components/calendar.tsx",
        "packages/ui/src/components/chart.tsx",
        "packages/ui/src/components/field.tsx",
        "packages/ui/src/components/pagination.tsx",
        "packages/ui/src/components/resizable.tsx",
        "packages/ui/src/components/sidebar.tsx",
        "packages/ui/src/hooks/use-mobile.ts",
      ],
      rules: { "typescript/strict-boolean-expressions": "off" },
    },
    {
      files: ["packages/ui/src/components/sidebar.tsx"],
      rules: { "unicorn/no-document-cookie": "off" },
    },
    {
      files: [
        "packages/ui/src/components/chart.tsx",
        "packages/ui/src/components/sidebar.tsx",
      ],
      rules: { "unicorn/no-negated-condition": "off" },
    },
    {
      files: ["packages/ui/src/components/chart.tsx"],
      rules: { "unicorn/no-useless-undefined": "off" },
    },
    {
      files: ["packages/ui/src/components/message-scroller.tsx"],
      rules: { "unicorn/prefer-export-from": "off" },
    },
    {
      files: ["packages/ui/src/components/chart.tsx"],
      rules: { "unicorn/prefer-string-replace-all": "off" },
    },
    {
      files: ["scripts/check-report.ts", "scripts/check-report.test.ts"],
      rules: {
        "eslint/complexity": "off",
        "eslint/no-shadow": "off",
        "eslint/prefer-destructuring": "off",
        "eslint/prefer-named-capture-group": "off",
        "eslint/prefer-template": "off",
        "typescript/no-unsafe-argument": "off",
        "typescript/strict-boolean-expressions": "off",
        "unicorn/new-for-builtins": "off",
        "unicorn/no-array-sort": "off",
      },
    },
  ],
  rules: {
    // Function declarations are canonical across generated and handwritten React code.
    "eslint/func-style": "off",
    "unicorn/import-style": "off",
  },
};
