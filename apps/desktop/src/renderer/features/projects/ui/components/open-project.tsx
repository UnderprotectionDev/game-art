import type { Project } from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import { Button } from "@gameartcraft/ui/components/button";

interface Props {
  project: Project;
  onClose: () => void;
  closing: boolean;
}

export function OpenProject({ project, onClose, closing }: Props) {
  const count = project.generationRecords.length;
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="text-subhead font-semibold wrap-break-word">
            {project.name}
          </p>
          <output>
            <Badge variant="success">Project open</Badge>
          </output>
        </div>
        <p
          className="text-caption text-workbench-muted-text truncate font-mono"
          title={project.folder}
        >
          {project.folder}
        </p>
        <div className="text-caption text-workbench-muted-text flex flex-wrap gap-x-3 gap-y-0.5">
          <span>
            {count} saved {count === 1 ? "result" : "results"} recovered
          </span>
          <span>This app holds write ownership of this project folder.</span>
        </div>
      </div>
      <Button variant="secondary" disabled={closing} onClick={onClose}>
        {closing ? "Closing project…" : "Close Project"}
      </Button>
    </div>
  );
}
