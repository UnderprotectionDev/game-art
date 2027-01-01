import { Button } from "@gameartcraft/ui/components/button";
import { ChevronLeftIcon } from "lucide-react";

import { useCharacter } from "./character-env";
import { characterSections, sectionCount } from "./character-model";
import type { CharacterAnimation, SectionId } from "./character-model";
import type { ApprovedViews } from "./character-overview";
import { CharacterPicture } from "./character-picture";

export function CharacterRail({
  section,
  onSection,
  views,
  staged,
  onReskin,
  onExport,
  onBack,
}: {
  section: SectionId;
  onSection: (section: SectionId) => void;
  /** Missing until the direction views are read. */
  views?: ApprovedViews;
  /** The clip on the stage. */
  staged?: CharacterAnimation;
  onReskin?: () => void;
  onExport: (animation: CharacterAnimation) => void;
  onBack: () => void;
}) {
  const { model } = useCharacter();
  const { subject, animations } = model;
  const exported =
    staged ?? (animations.length === 1 ? animations.at(0) : undefined);
  // A clip that waits for approval comes first. The views and the directions
  // of an action have a next step of their own beside them.
  const ownStep =
    section === "views" ||
    (section === "animations" && staged === undefined) ||
    staged?.facing !== undefined;
  const delivers =
    animations.length > 0 && model.waiting.length === 0 && !ownStep;
  const noClips = model.clipsRead ? "No approved clips yet." : "";
  return (
    <aside className="character-rail" aria-label="Character">
      <div>
        <Button
          className="character-back"
          variant="ghost"
          size={null}
          onClick={onBack}
        >
          <ChevronLeftIcon aria-hidden="true" />
          <span>All assets</span>
          <kbd aria-hidden="true">Esc</kbd>
        </Button>
        <div className="character-identity">
          <span className="character-checker">
            <CharacterPicture
              entry={subject.entry}
              box={{ width: 48, height: 48 }}
            />
          </span>
          <div>
            <h1 title={subject.name}>{subject.name}</h1>
            <small>{subject.label}</small>
          </div>
        </div>
        <nav aria-label="Character sections">
          {characterSections.map((item) => (
            <Button
              key={item.id}
              className="character-nav"
              variant="ghost"
              size={null}
              aria-current={item.id === section ? "page" : undefined}
              onClick={() => {
                onSection(item.id);
              }}
            >
              <span>{item.label}</span>{" "}
              <small>
                {item.id === "views" && views
                  ? `${views.approved} of ${views.of}`
                  : sectionCount(model, item)}
              </small>
            </Button>
          ))}
        </nav>
      </div>
      <footer>
        {onReskin && (
          <Button
            className="character-button"
            variant="secondary"
            size="compact"
            onClick={onReskin}
          >
            Reskin animation
          </Button>
        )}
        <Button
          className="character-button"
          variant={delivers ? "default" : "secondary"}
          size="compact"
          disabled={animations.length === 0}
          onClick={() => {
            if (exported) {
              onExport(exported);
            } else {
              // Its stage shows which of the clips goes to Godot.
              onSection("animations");
            }
          }}
        >
          Deliver to Godot…
        </Button>
        <p>{animations.length === 0 ? noClips : "Approved clips only."}</p>
      </footer>
    </aside>
  );
}
