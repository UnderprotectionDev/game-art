import { projectErrorSchema, projectErrors } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Card, CardContent } from "@gameartcraft/ui/components/card";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery } from "@tanstack/react-query";

import { OpenProject } from "./components/open-project";
import { CreateProjectForm } from "./forms/create-project-form";
import type { ProjectsQueryUtils } from "./use-set-current-project";
import { useSetCurrentProject } from "./use-set-current-project";

interface Props {
  projects: ProjectsQueryUtils;
  chooseFolder: () => Promise<string | null>;
}

export function ProjectCreation(props: Props) {
  const current = useQuery(
    props.projects.current.queryOptions({ retry: false, networkMode: "always" })
  );
  const setCurrent = useSetCurrentProject(props.projects);
  const close = useMutation(
    props.projects.close.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await setCurrent(null);
      },
      // A failed drain may already have closed the core session. Read the
      // authoritative state instead of leaving a stale write-ownership claim.
      onError: async () => {
        await current.refetch();
      },
    })
  );
  const currentError = projectErrorSchema.safeParse(
    current.error instanceof ORPCError ? current.error.code : undefined
  );
  const closeError = projectErrorSchema.safeParse(
    close.error instanceof ORPCError ? close.error.code : undefined
  );
  return (
    <Card
      className={current.data ? "[--card-spacing:--spacing(3)]" : undefined}
    >
      <CardContent className="flex flex-col gap-3">
        {!current.data && (
          <h2 className="text-subhead font-semibold">Project</h2>
        )}
        {current.isPending && <output>Checking project…</output>}
        {current.isError && (
          <p role="alert">
            {currentError.success
              ? projectErrors[currentError.data].message
              : "Project state unavailable."}{" "}
            <Button
              onClick={() => {
                void current.refetch();
              }}
            >
              Retry
            </Button>
            <Button
              variant="secondary"
              disabled={close.isPending}
              onClick={() => {
                close.mutate();
              }}
            >
              Close Project
            </Button>
          </p>
        )}
        {close.isError && (
          <p role="alert">
            {closeError.success
              ? projectErrors[closeError.data].message
              : "Could not confirm project close. Retry."}{" "}
            <Button
              variant="ghost"
              onClick={() => {
                close.reset();
              }}
            >
              Dismiss
            </Button>
          </p>
        )}
        {current.isSuccess &&
          (current.data ? (
            <OpenProject
              project={current.data}
              closing={close.isPending}
              onClose={() => {
                close.mutate();
              }}
            />
          ) : (
            <CreateProjectForm {...props} />
          ))}
      </CardContent>
    </Card>
  );
}
