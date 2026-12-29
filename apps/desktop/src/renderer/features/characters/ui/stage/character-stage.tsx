import type { ClipAsset } from "@gameartcraft/contracts";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useRef, useState } from "react";
import type { ReactNode } from "react";

import type { ClipsQueryUtils } from "../../../animations/ui/clip-editor/use-clip-document";
import { ClipStage } from "./clip-stage";
import { ImageStage } from "./image-stage";
import type { ImageSubject } from "./image-stage";

import "./character-stage.css";

export type StageSubject = ImageSubject | { kind: "clip"; asset: ClipAsset };

const backdrops = [
  ["scene", "Scene"],
  ["ground", "Ground"],
  ["checker", "Checker"],
] as const;
type Backdrop = (typeof backdrops)[number][0];

function BackdropChoice({
  value,
  onChange,
}: {
  value: Backdrop;
  onChange: (backdrop: Backdrop) => void;
}) {
  return (
    <ToggleGroup
      className="character-stage-choice"
      aria-label="Background"
      value={[value]}
      onValueChange={([next]: string[]) => {
        const picked = backdrops.find(([id]) => id === next);
        if (picked !== undefined) {
          onChange(picked[0]);
        }
      }}
    >
      {backdrops.map(([id, name]) => (
        <ToggleGroupItem key={id} value={id}>
          {name}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

export function CharacterStage({
  clips,
  projectId,
  label,
  subject,
  aside,
}: {
  clips: ClipsQueryUtils;
  projectId: string;
  /** "Walk" or "Goblin, one approved image" */
  label: string;
  subject: StageSubject;
  /** Spec 32/33: the compass pad, bottom left. */
  aside?: ReactNode;
}) {
  const surface = useRef<HTMLElement>(null);
  const [backdrop, setBackdrop] = useState<Backdrop>("scene");
  return (
    <section
      className="character-stage"
      aria-label="Character stage"
      // An image has no choice of background, so it always stands in the scene.
      data-backdrop={subject.kind === "clip" ? backdrop : "scene"}
      ref={surface}
    >
      {subject.kind === "clip" ? (
        <ClipStage
          key={subject.asset.assetId}
          clips={clips}
          projectId={projectId}
          asset={subject.asset}
          label={label}
          aside={aside}
          surface={surface}
          tools={<BackdropChoice value={backdrop} onChange={setBackdrop} />}
        />
      ) : (
        <ImageStage
          key={subject.png}
          subject={subject}
          label={label}
          aside={aside}
        />
      )}
    </section>
  );
}
