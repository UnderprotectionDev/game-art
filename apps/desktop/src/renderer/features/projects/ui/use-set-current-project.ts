import type { Project } from "@gameartcraft/contracts";
import { useQueryClient } from "@tanstack/react-query";
import { z } from "zod";

import type { CoreQueryUtils } from "../../../ipc/client";

export type ProjectsQueryUtils = CoreQueryUtils["projects"];

const projectQueryOptions = z.object({
  input: z.object({ projectId: z.string() }),
});

export function useSetCurrentProject(projects: ProjectsQueryUtils) {
  const queryClient = useQueryClient();
  const { queryKey } = projects.current.queryOptions();
  return async (project: Project | null) => {
    await queryClient.cancelQueries({ queryKey });
    const previous = queryClient.getQueryData<Project | null>(queryKey);
    if (previous && (project === null || previous.folder !== project.folder)) {
      const [currentPath] = queryKey;
      const retiredQueries = {
        predicate: ({
          queryKey: [path, options],
        }: {
          queryKey: readonly unknown[];
        }) =>
          Array.isArray(path) &&
          Array.isArray(currentPath) &&
          path[0] === currentPath[0] &&
          path[1] === currentPath[1] &&
          projectQueryOptions.safeParse(options).data?.input.projectId ===
            previous.id,
      };
      await queryClient.cancelQueries(retiredQueries);
      queryClient.removeQueries(retiredQueries);
    }
    queryClient.setQueryData(queryKey, project);
  };
}
