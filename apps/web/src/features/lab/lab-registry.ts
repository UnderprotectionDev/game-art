import { lazy } from "react";
import type { ComponentType } from "react";

export type LabKind = "free" | "substitute" | "gsap" | "paid" | "own";

interface LabEntry {
  slug: string;
  title: string;
  kind: LabKind;
  /** Where the code comes from (registry, CLI command, demo URL or "own"). */
  source: string;
  /** Reference frames under /lab-refs for paid recreations. */
  refs?: string[];
  /** One line on what the demo shows. */
  note?: string;
}

const entries: LabEntry[] = [
  {
    slug: "agent-relay",
    title: "AgentRelay",
    kind: "free",
    source: "bun x --bun shadcn@latest add @react-bits/AgentRelay-TS-TW",
    note: "Follows the reactbits.dev docs usage and preview: router fans out to Scout, Studio and Forge.",
  },
  {
    slug: "ai-agent-lanes",
    title: "AI Agent Lanes",
    kind: "substitute",
    source:
      "bun x --bun shadcn@latest add https://kokonutui.com/r/ai-agent-lanes.json",
    note: "Substitute for Interfaces.show Sub-agent Fanout (no code published). Follows the kokonutui.com docs preview: no props, so it plays the built-in demo run with Play and a scrubber.",
  },
  {
    slug: "auto-advance-tabs",
    title: "AutoAdvanceTabs",
    kind: "paid",
    source:
      "own (GSAP), behaviour from Tailark Quartz expandable-features; structure after uselayouts vertical-tabs",
    refs: [
      "/lab-refs/auto-advance-tabs/01-start.webp",
      "/lab-refs/auto-advance-tabs/02-mid.webp",
      "/lab-refs/auto-advance-tabs/03-end.webp",
      "/lab-refs/auto-advance-tabs/sequence.webp",
    ],
    note: "Linear progress fill, then a 0.5 s cubic-bezier(0.4,0,0.2,1) 2fr/1fr column swap. Hovering the active item pauses it; clicking another item switches at once and restarts the fill. Arrow keys move between tabs.",
  },
  {
    slug: "block-resolve",
    kind: "paid",
    note: "Image resolves from coarse blocks to sharp in 30 discrete steps (~1.65 s) with a step counter; dither variant uses an ordered Bayer pattern.",
    refs: [
      "/lab-refs/block-resolve/kokonut-imagegen-01-start.webp",
      "/lab-refs/block-resolve/kokonut-imagegen-02-mid.webp",
      "/lab-refs/block-resolve/kokonut-imagegen-03-end.webp",
      "/lab-refs/block-resolve/kokonut-imagegen-sequence.webp",
      "/lab-refs/block-resolve/kokonut-dither-01-start.webp",
      "/lab-refs/block-resolve/kokonut-dither-02-mid.webp",
      "/lab-refs/block-resolve/kokonut-dither-03-end.webp",
      "/lab-refs/block-resolve/kokonut-dither-sequence.webp",
    ],
    source:
      "own (GSAP + Canvas 2D), from Kokonut Image Generation Card + Dither Reveal Hero references",
    title: "BlockResolve",
  },
  {
    slug: "contact-sheet",
    title: "ContactSheet",
    kind: "free",
    source: "npx shadcn@latest add https://kokonutui.com/r/contact-sheet.json",
    note: "Follows the kokonutui.com docs usage (<ContactSheet /> with its built-in demo roll) on the docs' light preview surface.",
  },
  {
    slug: "crosshair",
    title: "Crosshair",
    kind: "free",
    source: "bun x --bun shadcn@latest add @react-bits/Crosshair-TS-TW",
    note: "Follows the reactbits.dev docs usage and preview: container-scoped crosshair that locks onto the heading and buttons.",
  },
  {
    slug: "directionally-aware-header",
    title: "Directionally aware header",
    kind: "gsap",
    source: "https://demos.gsap.com/demo/directionally-aware-header",
    note: "Scroll down: the header slides away. Scroll up: it returns. Shown sticky inside the demo area.",
  },
  {
    slug: "dither-button",
    title: "Dither Button",
    kind: "substitute",
    source: "bun x --bun shadcn@latest add https://tripwire.sh/r/button.json",
    note: "Substitute for Vibrant Pixel Ripple Button (prompt-only, no code). Follows the tripwire.sh/dither-kit button preview: gradient, blue, aura bloom, with the same variant, color and bloom pickers.",
  },
  {
    slug: "dither-upload",
    title: "DitherUpload",
    kind: "free",
    source: "npx shadcn@latest add @uicapsule/dither-upload",
    note: "Renders the package's own preview.tsx with its default controls, as on uicapsule.com: auto tour on, cycling demo photos, 6 s upload. Drop an image to try your own.",
  },
  {
    slug: "dithered-logo",
    title: "DitheredLogo",
    kind: "free",
    source: "bunx --bun shadcn@latest add @componentry/dithered-logo",
    note: "Rendered with the exact usage example from componentry.fun docs. Hover to repel, click for a ripple.",
  },
  {
    slug: "drag-inertia",
    title: "Drag with inertia",
    kind: "gsap",
    source:
      "gsap/Draggable + gsap/InertiaPlugin (https://gsap.com/docs/v3/Plugins/Draggable/)",
    note: "Throw the tiles: momentum carries them inside the board and they land on a whole cell. Arrow keys move the focused tile.",
  },
  {
    slug: "draggable-grid",
    title: "Draggable Grid",
    kind: "free",
    source: "OriginKit draggable-grid (user-supplied code)",
    note: "Follows the originkit.dev base preset (8 items, 15 columns, 200x200, rounded 3, gap 5, wheel off) on the docs' 794x602 stage. Drag inside the box.",
  },
  {
    slug: "draw-branches",
    title: "Draw branches",
    kind: "gsap",
    source:
      "gsap/DrawSVGPlugin (https://gsap.com/docs/v3/Plugins/DrawSVGPlugin/)",
    note: "A root node splits into orthogonal branches drawn in steps; leaf nodes pop in after their branch.",
  },
  {
    slug: "flip-grid",
    title: "Flip grid",
    kind: "gsap",
    source: "gsap/Flip (https://gsap.com/docs/v3/Plugins/Flip/)",
    note: "Switch layout or filter: Flip animates each tile from its old box to the new one; filtered tiles scale out and in.",
  },
  {
    slug: "integer-zoom",
    title: "Integer zoom",
    kind: "own",
    source: "own (Canvas 2D)",
    note: "1× to 16× in whole steps only, nearest-neighbour pixels, pixel grid from the threshold scale.",
  },
  {
    slug: "job-lanes",
    kind: "paid",
    note: "One node fans out into lanes that start 150 ms apart, finish at different times, one errors and retries, then results join (~5 s, Agent Flow time scale).",
    refs: [
      "/lab-refs/job-lanes/fleet-01-start.webp",
      "/lab-refs/job-lanes/fleet-02-mid.webp",
      "/lab-refs/job-lanes/fleet-03-end.webp",
      "/lab-refs/job-lanes/fleet-sequence.webp",
      "/lab-refs/job-lanes/kokonut-agentflow-01-start.webp",
      "/lab-refs/job-lanes/kokonut-agentflow-02-mid.webp",
      "/lab-refs/job-lanes/kokonut-agentflow-03-end.webp",
      "/lab-refs/job-lanes/kokonut-agentflow-sequence.webp",
    ],
    source: "own (GSAP), from Fleet template + Kokonut Agent Flow references",
    title: "JobLanes",
  },
  {
    slug: "lateral-pin-indicator",
    title: "Lateral pin indicator",
    kind: "gsap",
    source: "https://demos.gsap.com/demo/lateral-pin-indicator",
    note: "Pinned section: the side line fills with scroll, each step lights its label and swaps the slide.",
  },
  {
    slug: "lattice-loader",
    title: "LatticeLoader",
    kind: "free",
    source: "bun x --bun shadcn@latest add @react-bits/LatticeLoader-TS-TW",
    note: "Follows the reactbits.dev docs usage and default preview (working, orbit pattern, 3x3).",
  },
  {
    slug: "loader",
    title: "Loader",
    kind: "own",
    source: "own (GSAP + Canvas 2D)",
    note: "Boot log, logo gathered from dots and a counter that follows real progress; Skip calls onDone.",
  },
  {
    slug: "magnetic-button",
    title: "Magnetic button",
    kind: "gsap",
    source: "https://demos.gsap.com/demo/magnetic-button-overwrite-modes",
    note: "Pointer pulls the button and its label; the four demo columns compare overwrite modes with and without a wiggle loop.",
  },
  {
    slug: "motion-stop-button",
    title: "Motion stop button",
    kind: "own",
    source: "own (GSAP + Canvas 2D)",
    note: "Toggles the global stop: the GSAP bar and the canvas loop below halt and show their finished state.",
  },
  {
    slug: "notched-button",
    kind: "paid",
    note: "Pixel-notched corners (8×8, two 4 px steps), two-layer edge on outline, 150 ms cubic-bezier(0.4,0,0.2,1) hover, no press motion.",
    refs: [
      "/lab-refs/notched-button/01-start.webp",
      "/lab-refs/notched-button/02-mid.webp",
      "/lab-refs/notched-button/03-end.webp",
      "/lab-refs/notched-button/sequence.webp",
    ],
    source: "own (Tailwind + clip-path), from 8-bit template reference",
    title: "NotchedButton",
  },
  {
    slug: "pixel-disintegrate",
    title: "PixelDisintegrate",
    kind: "paid",
    source:
      "own (GSAP + Canvas 2D), behaviour from Aceternity Disintegrating Gallery",
    refs: [
      "/lab-refs/pixel-disintegrate/01-start.webp",
      "/lab-refs/pixel-disintegrate/02-mid.webp",
      "/lab-refs/pixel-disintegrate/03-end.webp",
      "/lab-refs/pixel-disintegrate/sequence.webp",
    ],
    note: "Tiles near the chosen edge break off and fall, then reassemble with a ~0.4 s ease-out. Hover the left sprite, or toggle the right one.",
  },
  {
    slug: "pixel-fall",
    title: "Pixel fall",
    kind: "gsap",
    source:
      "gsap/Physics2DPlugin (https://gsap.com/docs/v3/Plugins/Physics2DPlugin/)",
    note: "The image is split into cells that launch and fall under gravity; reset reassembles them in steps.",
  },
  {
    slug: "pixel-fire",
    kind: "paid",
    note: "Cell-based fire on Canvas 2D (reference is WebGL2): ~9.5 px cells, continuous time, ~23 visual updates/s, pauses off-screen.",
    refs: [
      "/lab-refs/pixel-fire/01-start.webp",
      "/lab-refs/pixel-fire/02-mid.webp",
      "/lab-refs/pixel-fire/03-end.webp",
      "/lab-refs/pixel-fire/sequence.webp",
    ],
    source: "own (Canvas 2D), from 8-bit template reference",
    title: "PixelFire",
  },
  {
    slug: "pixel-trail",
    title: "PixelTrail",
    kind: "free",
    source: "bun x --bun shadcn@latest add @react-bits/PixelTrail-TS-TW",
    note: "Follows the reactbits.dev docs usage and default preview (Classic preset). Move the pointer over the box.",
  },
  {
    slug: "pixelated-canvas",
    title: "PixelatedCanvas",
    kind: "substitute",
    source:
      "bun x --bun shadcn@latest add https://ui.aceternity.com/registry/pixelated-canvas.json",
    note: "Substitute for PaceUI generative-grid (needs a paid API key) and Interfaces.show Diffusion Denoiser (no code published). Follows the aceternity pixelated-canvas-demo verbatim on the docs' light preview card.",
  },
  {
    slug: "press-button",
    title: "PressButton",
    kind: "free",
    source: "https://grootstudio.dev/components/press-button",
    note: "Follows the grootstudio.dev preview code verbatim (Custom Pink, Default, Custom Indigo) on the site's dark theme tokens.",
  },
  {
    slug: "refine-frame",
    title: "RefineFrame",
    kind: "free",
    source: "bun x --bun shadcn@latest add @react-bits/RefineFrame-TS-TW",
    note: "Follows the reactbits.dev docs usage and default preview (Complete, 4:3, 416px, docs image).",
  },
  {
    slug: "rewrite-diff",
    title: "RewriteDiff",
    kind: "free",
    source: "bun x --bun shadcn@latest add @react-bits/RewriteDiff-TS-TW",
    note: "Follows the reactbits.dev docs usage and preview: inline suggested-edit card with accept, reject and undo.",
  },
  {
    slug: "scramble-label",
    title: "Scramble label",
    kind: "gsap",
    source:
      "gsap/ScrambleTextPlugin (https://gsap.com/docs/v3/Plugins/ScrambleTextPlugin/)",
    note: "Label entrance: characters reveal left to right through a block-glyph scramble. Hover or focus the second label to replay.",
  },
  {
    slug: "scroll-multiply",
    title: "ScrollMultiply",
    kind: "paid",
    source: "own (GSAP ScrollTrigger), behaviour from Imageworks template",
    refs: [
      "/lab-refs/scroll-multiply/01-start.webp",
      "/lab-refs/scroll-multiply/02-mid.webp",
      "/lab-refs/scroll-multiply/03-end.webp",
      "/lab-refs/scroll-multiply/sequence.webp",
    ],
    note: "Scroll down: one card fades in, multiplies into a 4×3 grid (ease-out), holds, then card 6 grows while the rest fade. Pinned for 3.2 viewports, scrubbed.",
  },
  {
    slug: "scrubbed-bento-gallery",
    title: "Scrubbed bento gallery",
    kind: "gsap",
    source: "https://demos.gsap.com/demo/scrubbed-bento-gallery",
    note: "Pinned bento grid; scrolling scrubs a Flip into the final grid where the centre tile fills the frame.",
  },
  {
    slug: "shader-on-scroll",
    title: "Shader on scroll (dither)",
    kind: "gsap",
    source:
      "https://demos.gsap.com/demo/shader-on-scroll (idea; own Canvas 2D)",
    note: "Each frame crosses between two images through a stepped Bayer 4×4 dither as it scrolls; fast scrolling pixelates and splits channels.",
  },
  {
    slug: "snake-404",
    title: "Snake 404",
    kind: "free",
    source: "OriginKit snake-404 (user-supplied code)",
    note: "Follows the originkit.dev base preset: <Snake404 /> with its default props on the docs' 794x602 black stage. Arrow keys play page-wide.",
  },
  {
    slug: "split-flap-text",
    title: "SplitFlapText",
    kind: "free",
    source: "bun x --bun shadcn@latest add @react-bits/SplitFlapText-TS-TW",
    note: "Follows the reactbits.dev docs usage and default preview (Board preset, Launch phrase set).",
  },
  {
    slug: "split-headline",
    title: "Split headline",
    kind: "gsap",
    source: "gsap/SplitText (https://gsap.com/docs/v3/Plugins/SplitText/)",
    note: "Masked headline entrance by chars, words or lines on a stepped ease; re-splits on resize.",
  },
  {
    slug: "stacked-outline-text",
    title: "StackedOutlineText",
    kind: "free",
    source: "bunx --bun shadcn@latest add @uselayouts/stacked-outline-text",
    note: 'Follows the uselayouts.com docs usage (<StackedOutlineText text="LMNO" />) on the docs\' full-height black stage. Drag the type; arrow keys nudge it.',
  },
  {
    slug: "sticky-footer",
    title: "Sticky Footer",
    kind: "free",
    source: "https://fancycomponents.dev/docs/components/blocks/sticky-footer",
    note: "Doc example as-is, in the docs' 660x530 rounded preview box. Scroll inside it to reveal the footer.",
  },
  {
    slug: "swatch-fill",
    title: "SwatchFill",
    kind: "paid",
    source: "own (GSAP + Canvas 2D), behaviour from Kokonut Collection Feature",
    refs: [
      "/lab-refs/swatch-fill/01-start.webp",
      "/lab-refs/swatch-fill/02-mid.webp",
      "/lab-refs/swatch-fill/03-end.webp",
      "/lab-refs/swatch-fill/sequence.webp",
    ],
    note: "Fill lerps in 200 ms cubic-bezier(0,0,0.2,1); shadow and outline layers stay fixed; the ring slides in ~100 ms; the caption swaps instantly.",
  },
  {
    slug: "threshold-slider",
    title: "Threshold slider",
    kind: "own",
    source: "own (Canvas 2D)",
    note: "Luminance cutoff to 1-bit, or alpha cutoff to hard transparency, redrawn live as the range moves.",
  },
  {
    slug: "vertical-tabs",
    title: "VerticalTabs",
    kind: "free",
    source: "bunx --bun shadcn@latest add @uselayouts/vertical-tabs",
    note: "Follows the uselayouts.com docs usage (<VerticalTabs />, no props) on the docs' dark full-height stage with the site's dark theme tokens.",
  },
];

const ORDER: LabKind[] = ["free", "substitute", "gsap", "paid", "own"];

const demos = import.meta.glob<{ default: ComponentType }>("./demos/*.lab.tsx");

export const labEntries = entries
  .map((entry) => {
    const load = demos[`./demos/${entry.slug}.lab.tsx`];
    if (load === undefined) {
      throw new Error(`Missing Lab demo for ${entry.slug}`);
    }
    return { ...entry, Demo: lazy(load) };
  })
  .toSorted(
    (a, b) =>
      ORDER.indexOf(a.kind) - ORDER.indexOf(b.kind) ||
      a.title.localeCompare(b.title)
  );

export function findLabEntry(slug: string) {
  return labEntries.find((entry) => entry.slug === slug);
}
