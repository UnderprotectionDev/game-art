import type { ClipTarget } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { PlusIcon } from "lucide-react";
import type { ReactNode } from "react";

import { approvedLabel } from "../../animations/ui/approved-clip";
import { useCharacter } from "./character-env";
import type { CharacterAnimation } from "./character-model";
import { CharacterPicture } from "./character-picture";

export interface ClipOpeners {
  openClip: (target: ClipTarget) => void;
  openSheet: (target: ClipTarget) => void;
}

function AnimationRow({
  animation: { clip, name, reference },
  shown,
  onShow,
  openClip,
  openSheet,
}: ClipOpeners & {
  animation: CharacterAnimation;
  shown: boolean;
  onShow: () => void;
}) {
  const label = approvedLabel(clip);
  const target = { kind: "asset", assetId: clip.assetId } as const;
  const { frames, lengthMs } = clip.active;
  return (
    <li>
      <Button
        className="character-animation"
        variant="ghost"
        size={null}
        aria-pressed={shown}
        aria-label={`Show ${name}, ${label}`}
        onClick={onShow}
      >
        <span className="character-well">
          <CharacterPicture entry={reference} box={{ width: 42, height: 48 }} />
        </span>
        <span>
          <b title={name}>{name}</b>
          <small>
            {frames} {frames === 1 ? "frame" : "frames"} · {lengthMs} ms
          </small>
          <small>{label}</small>
        </span>
      </Button>
      <div>
        <Button
          size="sm"
          variant="secondary"
          aria-label={`Edit clip ${name}, ${label}`}
          onClick={() => {
            openClip(target);
          }}
        >
          Edit clip
        </Button>
        <Button
          size="sm"
          variant="secondary"
          aria-label={`Sprite sheet of ${name}, ${label}`}
          onClick={() => {
            openSheet(target);
          }}
        >
          Sprite sheet
        </Button>
      </div>
    </li>
  );
}

/** The approved clips of the character, beside the one that plays. */
export function CharacterAnimations({
  shownId,
  onShow,
  onNewAnimation,
  notices,
  ...openers
}: ClipOpeners & {
  shownId?: string;
  onShow: (assetId: string) => void;
  onNewAnimation: () => void;
  notices: ReactNode;
}) {
  const { model } = useCharacter();
  return (
    <aside className="character-aside" aria-label="Animations">
      <div>
        {notices}
        <h2>Animations</h2>
        {model.clipsRead && model.animations.length === 0 && (
          <p>No approved clips yet. Make one from this character.</p>
        )}
        <ul className="character-animation-list">
          {model.animations.map((animation) => (
            <AnimationRow
              key={animation.clip.assetId}
              animation={animation}
              shown={animation.clip.assetId === shownId}
              onShow={() => {
                onShow(animation.clip.assetId);
              }}
              {...openers}
            />
          ))}
        </ul>
      </div>
      <footer>
        <Button
          className="character-button"
          variant="secondary"
          size="compact"
          onClick={onNewAnimation}
        >
          <PlusIcon aria-hidden="true" />
          New animation
        </Button>
      </footer>
    </aside>
  );
}
