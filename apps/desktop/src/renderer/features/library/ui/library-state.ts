import type { Candidate, Gallery } from "@gameartcraft/contracts";
import { createStore } from "@tanstack/store";
import { useState } from "react";

import type { RevisionEntry } from "../../candidates/ui/import-session";

export type LibraryItem =
  | {
      kind: "import";
      candidate: Candidate;
      name: string;
      reviewable?: boolean;
      aside?: boolean;
      approved?: boolean;
    }
  | {
      kind: "saved";
      saved: Gallery["candidates"][number];
      candidate: Candidate;
      name: string;
      /** Not approved, so it can be set aside or brought back. */
      reviewable?: boolean;
      aside?: boolean;
    }
  | {
      kind: "revision";
      entry: RevisionEntry;
      candidate: Candidate;
      name: string;
      tags?: string[] | null;
      ordinal?: number;
    };

export interface LibraryShelfKey {
  groupId: string;
  tag?: string | null;
}

export type LibrarySort = "newest" | "name" | "size";

export interface LibraryState {
  shelf?: LibraryShelfKey;
  selectedId?: string;
  detail?: { resultId: string; tab?: "record" };
  pinned?: LibraryItem;
  filter?: string;
  search: string;
  tag?: string;
  /** Bumped by navigation to a Library result so an open editor can yield. */
  browseVersion: number;
  /** Bumped by the shortcut and the menu item for Import PNG. */
  importRequest: number;
  /** The file that request came with, when it was dropped on the window. */
  droppedPng?: File;
  zoom: number | "fit";
  layout: "shelves" | "list";
  sort: LibrarySort;
}

export function createLibraryStore() {
  const initial: LibraryState = {
    search: "",
    browseVersion: 0,
    importRequest: 0,
    zoom: "fit",
    layout: "shelves",
    sort: "newest",
  };
  return createStore(initial, ({ setState }) => ({
    /** Typing narrows the current view; its filter and tag stay. */
    search: (search: string) => {
      setState((state) => ({ ...state, search, shelf: undefined }));
    },
    /** From another workspace the filter in use is out of sight, so the search
     * covers every Asset. */
    submitSearch: (keepFilters: boolean) => {
      setState((state) => ({
        ...state,
        browseVersion: state.browseVersion + 1,
        detail: undefined,
        ...(!keepFilters && { filter: undefined, tag: undefined }),
      }));
    },
    requestImport: (droppedPng?: File) => {
      setState((state) => ({
        ...state,
        browseVersion: state.browseVersion + 1,
        importRequest: state.importRequest + 1,
        droppedPng,
      }));
    },
  }));
}

export type LibraryStore = ReturnType<typeof createLibraryStore>;

function focusSelectedCard(library: LibraryStore) {
  const { selectedId } = library.state;
  requestAnimationFrame(() => {
    const row = document.querySelector<HTMLButtonElement>(
      `#library-result-${selectedId ?? ""}`
    );
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
}

/** Returns from a detail to the gallery, keeping filters and the selected card. */
export function closeLibraryDetail(library: LibraryStore) {
  library.setState((state) => ({ ...state, detail: undefined }));
  focusSelectedCard(library);
}

/** Leaves a detail, editor or export page for the gallery it was opened from. */
export function showGallery(library: LibraryStore) {
  library.setState((state) => ({
    ...state,
    detail: undefined,
    browseVersion: state.browseVersion + 1,
  }));
  focusSelectedCard(library);
}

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
