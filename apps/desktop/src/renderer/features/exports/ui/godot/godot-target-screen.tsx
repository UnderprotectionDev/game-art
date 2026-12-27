import type { Project } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";

import type { CoreQueryUtils } from "../../../../ipc/client";

/** Placeholder until the target screens of Paper's 13.1 are merged. */
export function GodotTargetScreen({
  onLeave,
}: {
  exports: CoreQueryUtils["exports"];
  project: Project;
  trail: readonly [string, ...string[]];
  onLeave: () => void;
  onReady: () => void;
  chooseGodotRoot: () => Promise<string | null>;
  saved?: boolean;
}) {
  return (
    <section aria-label="Godot project">
      <h1>Choose the Godot project</h1>
      <Button variant="secondary" onClick={onLeave}>
        Cancel
      </Button>
    </section>
  );
}
