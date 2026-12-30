import { Button } from "@gameartcraft/ui/components/button";
import { ChevronLeftIcon } from "lucide-react";

import { useCharacter } from "./character-env";
import { characterSections, sectionCount } from "./character-model";
import type { CharacterAnimation, SectionId } from "./character-model";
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
  /** "7 of 8", once the direction views are read. */
  views?: string;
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
                {(item.id === "views" ? views : undefined) ??
                  sectionCount(model, item)}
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
          variant="secondary"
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
          Export to Godot
        </Button>
        <p>{animations.length === 0 ? noClips : "Approved clips only."}</p>
      </footer>
    </aside>
  );
}
