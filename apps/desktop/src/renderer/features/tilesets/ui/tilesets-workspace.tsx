import { useForm } from "@tanstack/react-form";
import { useSelector } from "@tanstack/react-store";
import { useState } from "react";

import type { ExampleView } from "./components/example-area";
import type { RailModel, TilesetDraft } from "./tileset-models";
import { NewTileset, TilesetsArea } from "./tilesets-area";

const newDraft: TilesetDraft = {
  kind: "platform",
  platform: { surface: "", inside: "", build: "hills" },
  texture: { ground: "", repeats: "every" },
  output: {
    tileSize: "64",
    customSize: "48",
    artType: "pixelArt",
    styleId: "",
    candidates: 4,
  },
};
const noStyles = [{ id: "", label: "No style" }];
const emptyRail: RailModel = { state: "ready", items: [] };
const stayHere = () => {
  // The list is empty and the new tileset is already open.
};

/** The Tilesets tab. It holds an unsent draft until generation is wired. */
export function TilesetsWorkspace() {
  const form = useForm({ defaultValues: newDraft });
  const draft = useSelector(form.store, ({ values }) => values);
  const [example, setExample] = useState<ExampleView>("example");
  return (
    <TilesetsArea
      rail={emptyRail}
      drafting
      onSelect={stayHere}
      onCreate={stayHere}
    >
      <NewTileset
        draft={draft}
        styles={noStyles}
        submit={{
          state: "blocked",
          reason:
            "Generating tilesets is not available yet. Your draft stays here while the project is open.",
        }}
        example={example}
        onExample={setExample}
        onChange={(next) => {
          form.setFieldValue("kind", next.kind);
          form.setFieldValue("platform", next.platform);
          form.setFieldValue("texture", next.texture);
          form.setFieldValue("output", next.output);
        }}
        onSubmit={stayHere}
      />
    </TilesetsArea>
  );
}
