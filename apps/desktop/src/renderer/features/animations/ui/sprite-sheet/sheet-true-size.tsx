import type { SpriteSheet } from "@gameartcraft/contracts";

import {
  scaledSize,
  usePixelRatio,
} from "../../../image-viewer/ui/preview-scale";

const grounds = [
  [
    "checker",
    "Clear areas",
    "The checker shows where the PNG is see-through. It is not in the file.",
  ],
  [
    "dark",
    "Dark ground",
    "Look for a pale edge around the character and what it holds.",
  ],
  [
    "light",
    "Light ground",
    "Look for a dark or coloured edge around the character.",
  ],
  ["grass", "Grass green", "Check that green parts still read."],
] as const;

/** The whole PNG on four grounds, one image pixel on one screen pixel. */
export function SheetTrueSize({ sheet }: { sheet: SpriteSheet }) {
  const size = scaledSize(sheet, 1, usePixelRatio());
  return (
    <section className="sheet-true-size" aria-label="The PNG, true size">
      <header>
        <h2>The PNG, true size</h2>
        <span>
          {sheet.width} × {sheet.height} px · one image pixel is one screen
          pixel
        </span>
      </header>
      {grounds.map(([ground, title, text]) => (
        <div key={ground} className="sheet-true-row">
          {/* oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- A wide sheet scrolls with the keyboard too. */}
          <div data-true-ground={ground} tabIndex={0}>
            <img
              alt={`${sheet.file.name}, ${title.toLowerCase()}`}
              draggable={false}
              src={sheet.picture}
              style={size}
            />
          </div>
          <div>
            <h3>{title}</h3>
            <p>{text}</p>
          </div>
        </div>
      ))}
    </section>
  );
}
