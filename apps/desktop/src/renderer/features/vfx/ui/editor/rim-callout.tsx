import type { VfxFrame } from "../../store/effect";

const room = 6;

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
          left: box.x * scale - room,
          top: box.y * scale - room,
          width: box.width * scale + room * 2,
          height: box.height * scale + room * 2,
        }}
      />
      <b style={{ left: (box.x + box.width) * scale + room * 2 }}>
        Background {colour}
      </b>
    </span>
  );
}
