import type { Project } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useMutation } from "@tanstack/react-query";

import type { ProjectsQueryUtils } from "../use-set-current-project";
import { useSetCurrentProject } from "../use-set-current-project";

interface Props {
  projects: ProjectsQueryUtils;
  project: Project;
}

export function OpenProject({ projects, project }: Props) {
  const setCurrent = useSetCurrentProject(projects);
  const close = useMutation(
    projects.close.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await setCurrent(null);
      },
    })
  );
  const count = project.generationRecords.length;
  return (
    <div className="flex flex-col gap-2">
      <output>Project open</output>
      <p>{project.name}</p>
      <p className="text-caption text-workbench-muted-text font-mono break-all">
        {project.folder}
      </p>
      <p>This app holds write ownership of this project folder.</p>
      <p>
        {count} saved {count === 1 ? "result" : "results"} recovered
      </p>
      {close.isError && <p role="alert">Could not close the project. Retry.</p>}
      <Button
        variant="secondary"
        disabled={close.isPending}
        onClick={() => {
          close.mutate();
        }}
      >
        {close.isPending ? "Closing project…" : "Close Project"}
      </Button>
    </div>
  );
}
