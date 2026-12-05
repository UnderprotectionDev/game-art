import { Button } from "@gameartcraft/ui/components/button";
import { Card, CardContent } from "@gameartcraft/ui/components/card";
import { useQuery } from "@tanstack/react-query";

import { OpenProject } from "./components/open-project";
import { CreateProjectForm } from "./forms/create-project-form";
import type { ProjectsQueryUtils } from "./use-set-current-project";

interface Props {
  projects: ProjectsQueryUtils;
  chooseFolder: () => Promise<string | null>;
}

export function ProjectCreation(props: Props) {
  const current = useQuery(
    props.projects.current.queryOptions({ retry: false, networkMode: "always" })
  );
  return (
    <Card className="mb-3">
      <CardContent className="flex flex-col gap-3">
        <h2 className="text-subhead font-semibold">Project</h2>
        {current.isPending && <output>Checking project…</output>}
        {current.isError && (
          <p role="alert">
            Project state unavailable.{" "}
            <Button
              onClick={() => {
                void current.refetch();
              }}
            >
              Retry
            </Button>
          </p>
        )}
        {current.isSuccess &&
          (current.data ? (
            <OpenProject project={current.data} projects={props.projects} />
          ) : (
            <CreateProjectForm {...props} />
          ))}
      </CardContent>
    </Card>
  );
}
