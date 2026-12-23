import { play } from "./choices";
import { useShared } from "./state";

/** Frame art that takes the kit's finish; what it holds keeps its colours. */
export function Chrome({ part }: { part: string }) {
  const skin = useShared(play, (state) => state.skin);
  return (
    <i
      aria-hidden="true"
      className={`chrome chrome-${part}`}
      style={{
        ["--art" as string]: `url(/art/world/hud/${skin}/${part}.webp)`,
      }}
    />
  );
}
