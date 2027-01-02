import type { RecentProject } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { formatPath, plainPath } from "@gameartcraft/ui/lib/data-format";
import {
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { FolderXIcon, XIcon } from "lucide-react";

/** Folders this computer opened before. Electron main owns the list. */
export interface RecentProjects {
  list: () => Promise<RecentProject[]>;
  forget: (folder: string) => Promise<RecentProject[]>;
  select: (folder: string) => Promise<string | null>;
}

const queryKey = ["recent-projects"];

/** `openFolder` refreshes the list whenever a project opens or closes. */
export function useRecentProjects(
  recents: RecentProjects | undefined,
  openFolder: string | undefined
) {
  const queries = useQueryClient();
  const { data = [] } = useQuery({
    queryKey: [...queryKey, openFolder ?? null],
    queryFn: recents === undefined ? skipToken : recents.list,
    networkMode: "always",
    retry: false,
    staleTime: 0,
    // A folder can come back: a disk is plugged in, or one look at it failed.
    refetchInterval: ({ state }) =>
      state.data?.some(({ available }) => !available) === true ? 2000 : false,
  });
  const forget = useMutation({
    networkMode: "always",
    mutationFn: async (folder: string) => await recents?.forget(folder),
    onSettled: async () => {
      await queries.invalidateQueries({ queryKey });
    },
  });
  return {
    refresh: () => {
      void queries.invalidateQueries({ queryKey });
    },
    projects: data.filter(({ folder }) => folder !== openFolder),
    handleForget: (folder: string) => {
      forget.mutate(folder);
    },
  };
}

export function RecentProjectList({
  projects,
  disabled,
  onOpen,
  onForget,
}: {
  projects: RecentProject[];
  disabled: boolean;
  onOpen: (folder: string) => void;
  onForget: (folder: string) => void;
}) {
  if (projects.length === 0) {
    return null;
  }
  return (
    <section className="recent-projects" aria-labelledby="recent-projects">
      <h2 id="recent-projects">Recent projects</h2>
      <ul>
        {projects.map(({ name, folder, available }) => (
          <li key={folder}>
            <Button
              variant="ghost"
              size={null}
              className="recent-project"
              disabled={disabled || !available}
              onClick={() => {
                onOpen(folder);
              }}
            >
              {available ? (
                <span className="project-pixel-icon" aria-hidden="true" />
              ) : (
                <FolderXIcon aria-hidden="true" />
              )}
              <span>
                <strong title={name}>
                  <span className="truncate">{name}</span>
                  {!available && <span> · Folder not found</span>}
                </strong>
                <small title={plainPath(folder)}>
                  {formatPath(folder, 40)}
                </small>
              </span>
            </Button>
            <Button
              variant="ghost"
              size="icon-sm"
              className="recent-project-forget"
              aria-label={`Remove ${name} from recent projects`}
              aria-description={folder}
              title="Remove from this list. The folder stays."
              disabled={disabled}
              onClick={() => {
                onForget(folder);
              }}
            >
              <XIcon />
            </Button>
          </li>
        ))}
      </ul>
    </section>
  );
}
