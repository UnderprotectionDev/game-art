import type { VfxFrame } from "../../store/effect";

/** The ring sits half over the rim's outer edge, where it shows most. */
const above = 22;
const taller = 14;

/** Points at the rim of the frame on screen. */
export function RimCallout({
  box,
  colour,
  scale,
}: {
  box: VfxFrame["rimBox"] | undefined;
  colour: string;
  scale: number;
}) {
  if (!box) {
    return null;
  }
  return (
    <span className="vfx-callout" aria-hidden="true">
      <i
        style={{
          left: box.x * scale,
          top: box.y * scale - above,
          width: box.width * scale,
          height: box.height * scale + taller,
        }}
      />
      <b
        style={{
          left: (box.x + box.width) * scale + 20,
          // Beside the ring, so it can stay inside a rim near the top.
          top: Math.max(4, box.y * scale - above - 34),
        }}
      >
        Background {colour}
      </b>
    </span>
  );
}
