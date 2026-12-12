import { createStore } from "@tanstack/store";
import { useState } from "react";

export interface LibraryState {
  selectedId?: string;
  filter?: string;
  search: string;
  /** Bumped by a submitted search so an open editor can give way to results. */
  searchSubmissions: number;
  zoom: number | "fit";
  layout: "shelves" | "crates" | "list";
}

function createLibraryStore() {
  const initial: LibraryState = {
    search: "",
    searchSubmissions: 0,
    zoom: 3,
    layout: "shelves",
  };
  return createStore(initial, ({ setState }) => ({
    submitSearch: () => {
      setState((state) => ({
        ...state,
        searchSubmissions: state.searchSubmissions + 1,
      }));
    },
    searchAll: (search: string) => {
      setState((state) => ({
        ...state,
        search,
        selectedId: undefined,
        filter: "all",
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
