import type { Candidate, Gallery } from "@gameartcraft/contracts";
import { createStore } from "@tanstack/store";
import { useState } from "react";

import type { RevisionEntry } from "../../candidates/ui/import-session";

export type LibraryItem =
  | { kind: "import"; candidate: Candidate; name: string }
  | {
      kind: "saved";
      saved: Gallery["candidates"][number];
      candidate: Candidate;
      name: string;
    }
  | {
      kind: "revision";
      entry: RevisionEntry;
      candidate: Candidate;
      name: string;
      tags?: string[] | null;
    };

export interface LibraryState {
  selectedId?: string;
  pinned?: LibraryItem;
  filter?: string;
  search: string;
  tag?: string;
  /** Bumped by navigation to a Library result so an open editor can yield. */
  browseVersion: number;
  zoom: number | "fit";
  layout: "shelves" | "crates" | "list";
}

export function createLibraryStore() {
  const initial: LibraryState = {
    search: "",
    browseVersion: 0,
    zoom: 3,
    layout: "shelves",
  };
  return createStore(initial, ({ setState }) => ({
    submitSearch: () => {
      setState((state) => ({
        ...state,
        browseVersion: state.browseVersion + 1,
      }));
    },
    searchAll: (search: string) => {
      setState((state) => ({
        ...state,
        search,
        selectedId: undefined,
        filter: "all",
        tag: undefined,
      }));
    },
  }));
}

export type LibraryStore = ReturnType<typeof createLibraryStore>;

export function useProjectLibraryStore(projectId: string | undefined) {
  const [scope, setScope] = useState(() => ({
    projectId,
    library: createLibraryStore(),
  }));
  if (scope.projectId === projectId) {
    return scope.library;
  }
  const next = { projectId, library: createLibraryStore() };
  setScope(next);
  return next.library;
}
