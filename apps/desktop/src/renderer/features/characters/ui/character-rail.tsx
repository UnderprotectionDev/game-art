import { Button } from "@gameartcraft/ui/components/button";
import { ChevronLeftIcon } from "lucide-react";

import { useCharacter } from "./character-env";
import { characterSections, sectionCount } from "./character-model";
import type { SectionId } from "./character-model";
import { CharacterPicture } from "./character-picture";

export function CharacterRail({
  section,
  onSection,
  onExport,
  onBack,
}: {
  section: SectionId;
  onSection: (section: SectionId) => void;
  /** Missing while there is no approved clip to deliver. */
  onExport?: () => void;
  onBack: () => void;
}) {
  const { model } = useCharacter();
  const { subject } = model;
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
              <small>{sectionCount(model, item)}</small>
            </Button>
          ))}
        </nav>
      </div>
      <footer>
        <Button
          className="character-button"
          variant="secondary"
          size="compact"
          disabled={onExport === undefined}
          onClick={onExport}
        >
          Export to Godot
        </Button>
        <p>{onExport === undefined ? noClips : "Approved clips only."}</p>
      </footer>
    </aside>
  );
}
