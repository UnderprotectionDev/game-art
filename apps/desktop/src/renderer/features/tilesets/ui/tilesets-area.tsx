import type { ReactNode } from "react";

import { ExampleArea } from "./components/example-area";
import type { ExampleView } from "./components/example-area";
import { TilesetRail } from "./components/tileset-rail";
import { TilesetForm } from "./forms/tileset-form";
import { NewTerrainArea } from "./terrain/new-terrain-area";
import type { NewTerrain } from "./terrain/use-new-terrain";
import type {
  RailModel,
  StyleOption,
  SubmitState,
  TilesetDraft,
} from "./tileset-models";

/** The list of tilesets beside whatever is open. */
export function TilesetsArea({
  rail,
  drafting,
  onSelect,
  onCreate,
  children,
}: {
  rail: RailModel;
  drafting: boolean;
  onSelect: (id: string) => void;
  onCreate: () => void;
  children: ReactNode;
}) {
  return (
    <div className="tilesets-area">
      <TilesetRail
        model={rail}
        drafting={drafting}
        onSelect={onSelect}
        onCreate={onCreate}
      />
      {children}
    </div>
  );
}

/** The new tileset form next to what it will make. */
export function NewTileset({
  draft,
  terrain,
  problem,
  styles,
  onReadStyles,
  submit,
  error,
  example,
  onExample,
  onChange,
  onSubmit,
  onReview,
}: {
  draft: TilesetDraft;
  terrain: NewTerrain;
  /** The first thing the draft still needs. */
  problem?: string;
  styles: readonly StyleOption[];
  /** Set when the saved style could not be read. */
  onReadStyles?: () => void;
  submit: SubmitState;
  error?: string;
  example: ExampleView;
  onExample: (view: ExampleView) => void;
  onChange: (draft: TilesetDraft) => void;
  onSubmit: () => void;
  /** Goes to the checks of a saved tileset. */
  onReview: (tilesetId: string) => void;
}) {
  return (
    <div className="tilesets-new">
      <TilesetForm
        draft={draft}
        terrain={terrain.model}
        problem={problem}
        styles={styles}
        onReadStyles={onReadStyles}
        submit={submit}
        error={error}
        onChange={onChange}
        onSubmit={onSubmit}
      />
      {draft.kind === "terrain" ? (
        <NewTerrainArea
          {...terrain}
          view={example}
          onView={onExample}
          onKind={(kind) => {
            onChange({ ...draft, kind });
          }}
          onPick={(picked) => {
            onChange({ ...draft, terrain: picked });
          }}
          onReview={onReview}
        />
      ) : (
        <ExampleArea
          draft={draft}
          view={example}
          onView={onExample}
          onAddThin={() => {
            onChange({
              ...draft,
              platform: { ...draft.platform, build: "thin" },
            });
          }}
        />
      )}
    </div>
  );
}
