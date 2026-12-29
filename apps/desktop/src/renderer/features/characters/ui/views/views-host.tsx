import { Kbd } from "@gameartcraft/ui/components/kbd";
import { ChevronLeftIcon } from "lucide-react";
import { useLayoutEffect, useRef } from "react";
import type { ComponentProps } from "react";

import { useEscapeBack } from "../../../../shared/escape-back";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import { facingsOf } from "./view-words";
import type { ViewsCharacter } from "./views-character";
import { useCharacterViews } from "./views-data";
import { ViewPicture } from "./views-picture";
import { ViewsSection } from "./views-section";

/** The page starts at its name. Closing it gives the focus back to what
 * opened it, unless the focus already moved on. */
function useHeadingFocus() {
  const heading = useRef<HTMLHeadingElement>(null);
  useLayoutEffect(() => {
    const opener = document.activeElement;
    const name = heading.current;
    name?.focus({ preventScroll: true });
    return () => {
      const lost =
        document.activeElement === null ||
        document.activeElement === document.body ||
        document.activeElement === name;
      if (lost && opener instanceof HTMLElement) {
        // The opener shows again only after this page is gone.
        requestAnimationFrame(() => {
          opener.focus();
        });
      }
    };
  }, []);
  return heading;
}

/** Holds the Views until the character card has a place for them. */
export function ViewsHost({
  character,
  hidden = false,
  onBack,
  ...section
}: {
  character: ViewsCharacter;
  hidden?: boolean;
  onBack: () => void;
} & Omit<ComponentProps<typeof ViewsSection>, "assetId" | "active">) {
  const { core, projectId } = section;
  const { assetId, revisionId, name, revision, width } = character;
  const views = useCharacterViews({ core, projectId }, assetId, false);
  useEscapeBack(".views-host", onBack);
  const heading = useHeadingFocus();
  const count = views.state === "ready" ? views.startingCount : 4;
  const approved =
    views.state === "ready"
      ? facingsOf(count).filter(
          (facing) => views.tiles.get(facing)?.state === "approved"
        ).length
      : undefined;
  return (
    <div className="views-host" hidden={hidden}>
      <nav className="views-rail" aria-label="Character">
        <button type="button" onClick={onBack}>
          <ChevronLeftIcon size={14} aria-hidden="true" />
          All assets
          <Kbd>Esc</Kbd>
        </button>
        <div className="views-character">
          <div>
            <ViewPicture
              place={{ core, projectId }}
              source={{ revisionId }}
              alt=""
              box={48}
              pixels={width}
            />
          </div>
          <div>
            <h1 tabIndex={-1} title={name} ref={heading}>
              {name}
            </h1>
            <span>
              {shortId("A", assetId)}/{revision}
            </span>
          </div>
        </div>
        <p className="views-rail-row" aria-current="page">
          Views
          {approved !== undefined && (
            <span>
              {approved} of {count}
            </span>
          )}
        </p>
      </nav>
      <ViewsSection {...section} assetId={assetId} active={!hidden} />
    </div>
  );
}
