import { formatPath, plainPath } from "@gameartcraft/ui/lib/data-format";
import { useQuery } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { godotTargetQuery } from "./use-godot-delivery";

export function GodotTargetStatus({
  exports,
  projectId,
}: {
  exports: Pick<CoreQueryUtils["exports"], "godotTarget">;
  projectId: string;
}) {
  const { data } = useQuery(godotTargetQuery(exports, projectId));
  const root = data?.status === "ready" ? data.root : undefined;
  return (
    <output
      className="workbench-status-item"
      aria-label="Godot connection"
      title={root === undefined ? undefined : plainPath(root)}
    >
      <span
        className={root === undefined ? "status-dot" : "status-dot success"}
        aria-hidden="true"
      />
      <span>Godot</span>{" "}
      <strong>
        {root === undefined
          ? "Not connected"
          : `res:// → ${formatPath(root, 32)}`}
      </strong>
    </output>
  );
}
