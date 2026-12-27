import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";

import { dims } from "../../../editor/ui/workspace/editor-env";
import type { ClipMatte } from "../../store/clip-editor-store";
import {
  useClipEditor,
  useClipPlayback,
  useClipState,
} from "./clip-editor-env";
import { ClipCanvas } from "./clip-stage";

const mattes = [
  ["checker", "Transparent"],
  ["dark", "Dark"],
  ["light", "Light"],
  ["grass", "Grass"],
] as const satisfies readonly (readonly [ClipMatte, string])[];

/** The clip at one device pixel per picture pixel, on a chosen background. */
export function TrueSizeCard() {
  const { document, pictures, store } = useClipEditor();
  const { shown } = useClipPlayback();
  const matte = useClipState((state) => state.matte);
  const { canvas } = document.edit;
  return (
    <section className="clip-true-size" aria-label="True size">
      <header>
        <h2>True size</h2>
        <span>{dims(canvas)}</span>
        <ToggleGroup
          aria-label="Background"
          className="clip-mattes"
          value={[matte]}
          onValueChange={(next: unknown[]) => {
            const picked = mattes.find(([id]) => id === next[0]);
            if (picked !== undefined) {
              store.setState((state) => ({ ...state, matte: picked[0] }));
            }
          }}
        >
          {mattes.map(([id, label]) => (
            <ToggleGroupItem
              key={id}
              value={id}
              data-matte={id}
              aria-label={label}
              title={label}
            />
          ))}
        </ToggleGroup>
      </header>
      <div>
        <div className="clip-true-well" data-matte={matte}>
          {shown !== undefined && (
            <ClipCanvas
              layers={[{ frame: shown }]}
              canvas={canvas}
              pictures={pictures}
              scale={1}
              label={`F${shown.id} at true size`}
            />
          )}
        </div>
        <div>
          <b>1×, as in the game</b>
          <p>Plays along with the timeline, on the background you pick.</p>
        </div>
      </div>
    </section>
  );
}
