import type { Project } from "@gameartcraft/contracts";
import { useQueryClient } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";

export type ProjectsQueryUtils = CoreQueryUtils["projects"];

export function useSetCurrentProject(projects: ProjectsQueryUtils) {
  const queryClient = useQueryClient();
  const { queryKey } = projects.current.queryOptions();
  return async (project: Project | null) => {
    await queryClient.cancelQueries({ queryKey });
    queryClient.setQueryData(queryKey, project);
  };
}
