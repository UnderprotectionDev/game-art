import {
  RadioGroup,
  RadioGroupItem,
} from "@gameartcraft/ui/components/radio-group";
import { useSelector } from "@tanstack/react-store";
import type { Store } from "@tanstack/react-store";

import type { ClipMatte } from "../../store/clip-editor-store";
import type { SheetState } from "../../store/sheet-store";

const grounds = {
  checker: "Checker",
  dark: "Dark",
  light: "Light",
  grass: "Grass",
} as const satisfies Record<ClipMatte, string>;

/** Which ground the cells stand on. */
export function GroundChoice({
  store,
  choices,
}: {
  store: Store<SheetState>;
  choices: readonly ClipMatte[];
}) {
  const ground = useSelector(store, (state) => state.ground);
  return (
    <RadioGroup
      className="sheet-grounds"
      aria-label="Preview ground"
      value={ground}
      onValueChange={(next) => {
        const picked = choices.find((id) => id === next);
        if (picked !== undefined) {
          store.setState((state) => ({ ...state, ground: picked }));
        }
      }}
    >
      {choices.map((id) => (
        <RadioGroupItem
          key={id}
          value={id}
          data-matte={id}
          aria-label={grounds[id]}
          title={grounds[id]}
        />
      ))}
    </RadioGroup>
  );
}
