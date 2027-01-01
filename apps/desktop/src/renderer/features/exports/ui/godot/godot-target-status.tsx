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
  const root = data?.status === "unset" ? undefined : data?.root;
  let label = "Not connected";
  let dot = "status-dot";
  if (data?.status === "ready") {
    label = `res:// → ${formatPath(data.root, 32)}`;
    dot = "status-dot success";
  } else if (data?.status === "unavailable") {
    label = "Unavailable";
    dot = "status-dot warning";
  }
  return (
    <output
      className="workbench-status-item"
      aria-label="Godot connection"
      title={
        root === undefined
          ? "Choose the Godot project when you deliver an approved asset"
          : plainPath(root)
      }
    >
      <span className={dot} aria-hidden="true" />
      <span>Godot</span> <strong>{label}</strong>
    </output>
  );
}
