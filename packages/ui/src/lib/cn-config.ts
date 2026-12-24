/*
 * Class merging that knows the Paper design-system scales declared in
 * src/styles/globals.css. Without these, names such as `text-label` (font
 * size) and `text-workbench-text` (colour) or `shadow-raised` and
 * `shadow-well` would not be recognised as conflicting utilities.
 *
 * After a change here or an update of `cn`, run `bun run cn:build` in
 * packages/ui: it writes `cn-tables.gen.ts`, the only part an app ships.
 */
const extension = {
  extend: {
    theme: {
      text: [
        "caption",
        "label",
        "data",
        "action-compact",
        "body",
        "action",
        "subhead",
        "heading-compact",
        "heading",
        "metric",
        "doc-title",
        "doc-section",
        "doc-heading",
        "doc-card",
        "doc-body",
      ],
      leading: ["body", "doc-body"],
      tracking: ["label"],
      radius: ["tag", "control", "button", "card", "overlay"],
      shadow: [
        "raised",
        "raised-sm",
        "button-action",
        "button-danger",
        "button-hover",
        "raised-hover",
        "raised-pressed",
        "raised-action",
        "raised-action-pressed",
        "raised-danger",
        "raised-danger-pressed",
        "raised-selection",
        "raised-nav",
        "active-nav-row",
        "well",
        "recessed",
        "menu",
        "floating",
        "panel",
      ],
    },
  },
};

// The CLI of `cn` reads the default export.
export default extension;
