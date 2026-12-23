import type {
  Candidate,
  GenerationSettings,
  GridPreview,
} from "@gameartcraft/contracts";
import { useEffect, useState } from "react";

import { decodeCanvasPixels } from "../../../editor/canvas/pick-color";
import { alphaStats } from "../../../editor/canvas/pixel-stats";
import {
  aspectRatio,
  dimensions,
} from "../../../generation/ui/components/generation-settings-fields";

function useSourceTransparency(src: string | undefined, hasAlpha: boolean) {
  const [decoded, setDecoded] = useState<{
    src: string;
    transparent: boolean;
  }>();
  useEffect((): (() => void) | undefined => {
    if (src === undefined || !hasAlpha) {
      return undefined;
    }
    let active = true;
    void decodeCanvasPixels(src)
      .then((pixels) => {
        if (active && pixels !== undefined) {
          const { partial, transparent } = alphaStats(pixels);
          setDecoded({ src, transparent: partial + transparent > 0 });
        }
        return null;
      })
      .catch(() => null);
    return () => {
      active = false;
    };
  }, [src, hasAlpha]);
  if (!hasAlpha) {
    return false;
  }
  return decoded?.src === src ? decoded?.transparent : undefined;
}

export function usePreviewFacts(
  candidate: Candidate,
  settings: GenerationSettings | null,
  sourceSrc: string | undefined,
  preview: GridPreview | undefined
) {
  const sourceTransparency = useSourceTransparency(
    sourceSrc,
    candidate.hasAlpha
  );
  const shownTransparency =
    preview?.hasTransparency ??
    (sourceSrc === undefined ? undefined : sourceTransparency);
  const hd = settings?.artType === "hd";
  const sized = (size: { width: number; height: number }) =>
    hd
      ? `${dimensions(size)} (${aspectRatio(size.width, size.height)})`
      : dimensions(size);
  const facts = [`Source ${sized(candidate)}`];
  const target = preview?.settings.targetSize ?? settings?.targetSize;
  if (target) {
    facts.unshift(
      `${preview === undefined ? "Target" : "Prepared"} ${sized(target)}`
    );
  }
  if (shownTransparency !== undefined) {
    facts.push(shownTransparency ? "Transparent" : "Opaque");
  }
  return facts.join(" · ");
}
