import { useSelector } from "@tanstack/react-store";
import { ToggleGroup as DockGroup } from "@ui-sdk/react/toggle";
import { Toolbar, ToolbarSeparator } from "@ui-sdk/react/toolbar";

import {
  AiEditTile,
  DockTile,
  pixelTools,
} from "../../../editor/ui/workspace/editor-frame";
import { shownRecipe } from "../../store/draft";
import { turnPage } from "../../store/editor";
import type { EffectTool } from "../../store/editor";
import { scaleName } from "../../store/effect";
import { useEffectEditor } from "./effect-editor-env";

/** Tools for one picture. An effect keeps its frames and its soft alpha. */
const unavailable: Partial<Record<(typeof pixelTools)[number][0], string>> = {
  grid: "Grid snaps one picture. The frames of an effect stay as they were drawn.",
  scale: "Use Variant to change the scale of every frame.",
  cutout: "The background is already gone from every frame.",
  palette: "A palette would turn the soft glow into solid steps.",
  eraser: "Erasing in one frame would break the motion.",
};

const isTool = (tool: unknown): tool is EffectTool =>
  tool === "inspect" || tool === "alpha" || tool === "variant";

export function EffectDock() {
  const { store, recipeForm } = useEffectEditor();
  const tool = useSelector(store, (state) => state.tool);
  const cutoff = useSelector(store, (state) => state.cutoff);
  const { edgeColour, opacity, scale } = useSelector(
    recipeForm.store,
    ({ values }) => shownRecipe(values.draft)
  );
  const edge = edgeColour === null ? undefined : `edge ${edgeColour}`;
  const variant = [
    ...(opacity < 100 ? [`${opacity}%`] : []),
    ...(scale < 100 ? [scaleName(scale)] : []),
  ].join(" ");
  const hints: Partial<Record<string, string>> = {
    alpha: cutoff ? "off" : edge,
    variant: variant === "" ? undefined : variant,
  };
  return (
    <Toolbar aria-label="Editor tools" className="editor-dock vfx-dock">
      <DockGroup
        aria-label="Local tools"
        className="editor-dock-group"
        value={[tool]}
        deselectable={false}
        onValueChange={(next) => {
          const [chosen] = next;
          if (isTool(chosen)) {
            store.setState((state) =>
              turnPage(state, { tool: chosen, cutoff: false })
            );
          }
        }}
      >
        {pixelTools.map(([id, label]) => (
          <DockTile
            key={id}
            tool={id}
            label={label}
            hint={hints[id]}
            active={tool === id}
            count={0}
            disabled={unavailable[id] !== undefined}
            reason={unavailable[id]}
          />
        ))}
        <ToolbarSeparator className="editor-dock-separator" />
        <DockTile
          tool="variant"
          label="Variant"
          hint={hints.variant}
          active={tool === "variant"}
          count={0}
        />
      </DockGroup>
      <AiEditTile
        disabled
        block={{
          title: "AI edit is off for effects",
          reason:
            "It redraws one picture. Generate a new effect to change them all.",
        }}
      />
    </Toolbar>
  );
}
