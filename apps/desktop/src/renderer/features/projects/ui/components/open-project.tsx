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
    <div className="flex flex-col gap-2">
      <output>
        <Badge variant="success">Project open</Badge>
      </output>
      <p className="text-subhead font-semibold wrap-break-word">
        {project.name}
      </p>
      <p className="text-caption text-workbench-muted-text font-mono break-all">
        {project.folder}
      </p>
      <p className="text-caption text-workbench-muted-text">
        This app holds write ownership of this project folder.
      </p>
      <p className="text-label">
        {count} saved {count === 1 ? "result" : "results"} recovered
      </p>
      <Button variant="secondary" disabled={closing} onClick={onClose}>
        {closing ? "Closing project…" : "Close Project"}
      </Button>
    </div>
  );
}
