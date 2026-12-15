import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect, within } from "storybook/test";

import { Checkbox } from "../components/checkbox";
import { RadioGroup, RadioGroupItem } from "../components/radio-group";
import { Switch } from "../components/switch";
import { Toggle } from "../components/toggle";

const edge = "rgb(10, 10, 10)";
const shadowLayer =
  /(?<color>rgba?\([^)]*\))\s+(?<x>-?[\d.]+)px\s+(?<y>-?[\d.]+)px\s+(?<blur>-?[\d.]+)px\s+(?<spread>-?[\d.]+)px(?<inset>\s+inset)?/gu;
const transparent = /rgba\(.*,\s*0\)$/u;

function shadowLayers(boxShadow: string) {
  return [...boxShadow.matchAll(shadowLayer)].map(({ groups = {} }) => ({
    color: groups.color,
    x: Number(groups.x),
    y: Number(groups.y),
    blur: Number(groups.blur),
    spread: Number(groups.spread),
    inset: Boolean(groups.inset),
  }));
}

async function expectPixelFrame(style: CSSStyleDeclaration) {
  await Promise.all(
    (["Top", "Right", "Bottom", "Left"] as const).flatMap((side) => [
      expect(style[`border${side}Width`]).toBe("1px"),
      expect(style[`border${side}Color`]).toBe(edge),
    ])
  );
}

const meta = { title: "Foundations/Materials" } satisfies Meta;
export default meta;

// Raised faces carry a non-black lower bevel; recessed and menu surfaces sink
// or float instead.
const raised = new Set([
  "Raised",
  "Quiet",
  "Active nav row",
  "Nav chip",
  "Editor selection",
]);

const materials = [
  ["Raised", "rounded-button bg-workbench-control shadow-raised"],
  ["Quiet", "rounded-button bg-workbench-panel shadow-raised"],
  ["Recessed", "rounded-card bg-workbench-preview shadow-recessed"],
  [
    "Active nav row",
    "rounded-button bg-workbench-nav-row-active shadow-active-nav-row",
  ],
  [
    "Nav chip",
    "rounded-button bg-workbench-nav text-workbench-nav-ink shadow-raised-nav",
  ],
  [
    "Editor selection",
    "rounded-button bg-workbench-selection text-workbench-on-selection shadow-raised-selection",
  ],
  ["Menu", "rounded-overlay bg-workbench-preview shadow-menu"],
] as const;

export const Materials: StoryObj<typeof meta> = {
  render: () => (
    <ul aria-label="Materials" className="flex flex-wrap gap-4">
      {materials.map(([label, surface]) => (
        <li
          key={label}
          className={`border-pixel-edge flex h-11 w-[148px] items-center justify-center border font-semibold ${surface}`}
        >
          {label}
        </li>
      ))}
    </ul>
  ),
  play: async ({ canvasElement }) => {
    await Promise.all(
      within(canvasElement)
        .getAllByRole("listitem")
        .map(async (sample) => {
          const style = getComputedStyle(sample);
          await expectPixelFrame(style);
          await expect(style.boxShadow).not.toBe("none");
          const layers = shadowLayers(style.boxShadow);
          // The 1px border is the only frame: no inset ring may double it.
          await expect(
            layers.some(
              (layer) =>
                layer.inset &&
                layer.x === 0 &&
                layer.y === 0 &&
                layer.blur === 0 &&
                layer.spread > 0
            )
          ).toBe(false);
          if (raised.has(sample.textContent ?? "")) {
            const bevel = layers.find(
              (layer) => layer.inset && layer.y === -2 && layer.x === 0
            );
            await expect(bevel).toBeDefined();
            await expect(bevel?.color).not.toBe(edge);
          }
        })
    );
  },
};

export const DisabledSelected: StoryObj<typeof meta> = {
  render: () => (
    <div className="flex items-center gap-4">
      <Checkbox aria-label="Disabled checked" defaultChecked disabled />
      <Checkbox aria-label="Disabled indeterminate" indeterminate disabled />
      <RadioGroup aria-label="Disabled radio" defaultValue="a" disabled>
        <RadioGroupItem aria-label="Disabled selected radio" value="a" />
      </RadioGroup>
      <Switch aria-label="Disabled on" defaultChecked disabled />
      <Toggle aria-label="Disabled pressed" defaultPressed disabled>
        B
      </Toggle>
    </div>
  ),
  play: async ({ canvasElement }) => {
    const canvas = within(canvasElement);
    const controls = [
      canvas.getByRole("checkbox", { name: "Disabled checked" }),
      canvas.getByRole("checkbox", { name: "Disabled indeterminate" }),
      canvas.getByRole("radio", { name: "Disabled selected radio" }),
      canvas.getByRole("switch", { name: "Disabled on" }),
      canvas.getByRole("button", { name: "Disabled pressed" }),
    ];
    // Disabled selected controls keep their frame but lose the bevel.
    await Promise.all(
      controls.map(async (control) => {
        const style = getComputedStyle(control);
        await expect(style.borderTopWidth).toBe("1px");
        await expect(
          shadowLayers(style.boxShadow).filter(
            (layer) => !transparent.test(layer.color ?? "")
          )
        ).toEqual([]);
      })
    );
  },
};
