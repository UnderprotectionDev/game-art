import type { Meta, StoryObj } from "@storybook/react-vite";
import { expect } from "storybook/test";

import { Button } from "../components/button";
import { Kbd } from "../components/kbd";

/* Paper: Components · Display + feedback › Card · Typography. */
const meta = {
  title: "Foundations/Typography",
} satisfies Meta;

export default meta;

export const TypeScale: StoryObj<typeof meta> = {
  render: () => (
    <section className="max-w-xl space-y-5">
      <header className="space-y-2">
        <h1 className="font-heading text-heading leading-10 font-semibold">
          Game Art Craft
        </h1>
        <h2 className="font-heading text-heading-compact leading-7 font-medium">
          Recent assets
        </h2>
        <p className="text-body leading-body">
          Kılıçlı şövalye, çığ ışığı, şeffaf arka plan. Preserve the silhouette.
        </p>
      </header>
      <dl className="text-data space-y-2 leading-5">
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

const roles = [
  {
    label: "screen · 34/40",
    className: "font-heading text-heading leading-10 font-semibold",
    sample: "Ormancı Platformer",
  },
  {
    label: "section · 20/28",
    className: "font-heading text-heading-compact leading-7 font-medium",
    sample: "Revisions",
  },
  {
    label: "component · 16/20",
    className: "text-subhead leading-5 font-semibold",
    sample: "Fox Tinkerer",
  },
  {
    label: "body · 15/24",
    className: "text-body leading-body",
    sample: "Check the palette before export",
  },
  {
    label: "helper · 13/18",
    className: "text-label leading-[18px] text-workbench-muted-text",
    sample: "Character · v4",
  },
  {
    label: "value · mono 14",
    className: "font-mono text-data leading-5",
    sample: "64 × 64 · PNG",
  },
];

/* Paper Card · Typography › Roles and Body columns. */
export const Roles: StoryObj<typeof meta> = {
  render: () => (
    <div className="text-workbench-text flex gap-12">
      <section className="flex w-[600px] shrink-0 flex-col gap-5">
        <h3 className="text-label tracking-label text-workbench-faint-text leading-[18px] font-semibold uppercase">
          Roles
        </h3>
        {roles.map((role) => (
          <div key={role.label} className="flex items-baseline gap-6">
            <div className="text-label text-workbench-faint-text w-[150px] shrink-0 font-mono leading-[18px] whitespace-pre">
              {role.label}
            </div>
            <div className={role.className}>{role.sample}</div>
          </div>
        ))}
      </section>
      <section className="flex min-w-0 grow flex-col gap-5">
        <h3 className="text-label tracking-label text-workbench-faint-text leading-[18px] font-semibold uppercase">
          Body
        </h3>
        <div className="flex flex-col gap-1">
          <div className="text-label text-workbench-faint-text font-mono leading-[18px]">
            body · 15/24
          </div>
          <p className="text-body leading-body">
            A Candidate becomes a Revision only after you approve it. Approve
            the Knight idle Candidate, then export R2 as{" "}
            <span className="text-data font-mono">knight-idle.png</span> at{" "}
            <span className="text-data font-mono">32 × 32</span>.{" "}
            <a
              href="#export-guide"
              className="text-workbench-link underline decoration-1"
            >
              Read the export guide
            </a>
          </p>
        </div>
        <div className="flex flex-col gap-1">
          <div className="text-label text-workbench-faint-text font-mono leading-[18px]">
            helper · 13/18 · #C9C9C9
          </div>
          <div className="text-label text-workbench-muted-text leading-[18px]">
            Last edited 12 minutes ago · v4
          </div>
        </div>
        <div className="flex flex-col gap-1">
          <div className="text-label text-workbench-faint-text font-mono leading-[18px]">
            values · Atkinson Hyperlegible Mono 14
          </div>
          <div className="text-body leading-body flex items-center gap-[6px] whitespace-nowrap">
            Sprite sheets export to
            <span className="rounded-tag border-pixel-edge bg-workbench-preview text-data shadow-recessed flex h-6 items-center border px-[6px] font-mono leading-5">
              exports/night-market/
            </span>
            by default.
          </div>
        </div>
      </section>
    </div>
  ),
};
