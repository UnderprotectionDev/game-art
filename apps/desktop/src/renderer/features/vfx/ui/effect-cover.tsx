import type { VfxEffect, VfxEffectInput } from "@gameartcraft/contracts";
import { useQuery } from "@tanstack/react-query";
import type { ReactElement } from "react";

import { effectOptions } from "./effect-queries";
import type { VfxQueryUtils } from "./effect-queries";

/** The middle frame: an effect is often still faint in its first one. */
function coverPicture({ frames, pictures }: VfxEffect) {
  const frame = frames[Math.floor(frames.length / 2)];
  return frame === undefined ? undefined : pictures[frame.picture];
}

/** One cleaned frame of an effect, where the whole sheet on its flat colour
 * would be too small to read. `children` stand in when no frame can be cut. */
export function EffectCover({
  vfx,
  children,
  ...input
}: VfxEffectInput & { vfx: VfxQueryUtils; children: ReactElement }) {
  const cover = useQuery({
    ...effectOptions(vfx, input),
    select: coverPicture,
  });
  if (cover.data !== undefined) {
    return <img src={cover.data} alt="" />;
  }
  return cover.isPending ? null : children;
}
