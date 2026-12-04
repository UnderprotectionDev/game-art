import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Button } from "../components/button";
import { Kbd } from "../components/kbd";

const meta = {
  title: "Foundations/Typography",
} satisfies Meta;

export default meta;

export const TypeScale: StoryObj<typeof meta> = {
  render: () => (
    <section className="max-w-xl space-y-5">
      <header className="space-y-2">
        <h1 className="font-heading text-[34px] leading-10 font-semibold">
          Game Art Craft
        </h1>
        <h2 className="font-heading text-xl leading-7 font-medium">
          Recent assets
        </h2>
        <p className="text-[15px] leading-6">
          Kılıçlı şövalye, çığ ışığı, şeffaf arka plan. Preserve the silhouette.
        </p>
      </header>
      <dl className="space-y-2 text-sm">
        <div className="flex justify-between gap-4">
          <dt>Target size</dt>
          <dd className="font-mono">32 × 32 px</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt>Grid offset</dt>
          <dd className="font-mono">X −1.5 / Y 0</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt>Asset identifier</dt>
          <dd className="font-mono">C-101 · 0O1Il · İı</dd>
        </div>
      </dl>
      <div className="flex items-center gap-3">
        <Button className="font-semibold">Review candidate</Button>
        <Kbd>⌘K</Kbd>
      </div>
    </section>
  ),
  play: async ({ canvas }) => {
    const title = canvas.getByRole("heading", { level: 1 });
    const data = canvas.getByText("32 × 32 px");
    const doc = title.ownerDocument;

    const headingFaces = await doc.fonts.load(
      '600 34px "Mitr"',
      "Game Art Craft · Çığ"
    );
    const bodyFaces = await doc.fonts.load(
      '400 15px "Mitr"',
      "Şeffaf arka plan"
    );
    const monoFaces = await doc.fonts.load(
      '400 14px "Atkinson Hyperlegible Mono"',
      "32 × 32 px · 0O1Il"
    );
    await expect(headingFaces.length).toBeGreaterThan(0);
    await expect(bodyFaces.length).toBeGreaterThan(0);
    await expect(monoFaces.length).toBeGreaterThan(0);
    await expect(getComputedStyle(title).fontFamily).toContain("Mitr");
    await expect(getComputedStyle(data).fontFamily).toContain(
      "Atkinson Hyperlegible Mono"
    );
  },
};
