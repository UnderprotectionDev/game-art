import type { ReactNode } from "react";

import { ExampleArea } from "./components/example-area";
import type { ExampleView } from "./components/example-area";
import { TilesetRail } from "./components/tileset-rail";
import { TilesetForm } from "./forms/tileset-form";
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
  problem,
  styles,
  onReadStyles,
  submit,
  error,
  example,
  onExample,
  onChange,
  onSubmit,
}: {
  draft: TilesetDraft;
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
}) {
  return (
    <div className="tilesets-new">
      <TilesetForm
        draft={draft}
        problem={problem}
        styles={styles}
        onReadStyles={onReadStyles}
        submit={submit}
        error={error}
        onChange={onChange}
        onSubmit={onSubmit}
      />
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
    </div>
  );
}
