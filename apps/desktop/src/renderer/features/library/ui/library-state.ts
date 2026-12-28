import type { Candidate, GalleryCandidate } from "@gameartcraft/contracts";
import { createStore } from "@tanstack/store";
import { useState } from "react";

import type { RevisionEntry } from "../../candidates/ui/import-session";

/** The newest work made from an import: an unapproved result or an Asset. */
export type ImportWork =
  | { kind: "result"; saved: GalleryCandidate; name: string }
  | { kind: "asset"; entry: RevisionEntry; name: string };

export interface CandidateItem {
  kind: "import" | "saved";
  saved: GalleryCandidate;
  candidate: Candidate;
  name: string;
  /** Folded steps this result was made from, newest first. */
  earlier: CandidateItem[];
  /** Still waiting for approval. An approval takes it off this list. */
  waiting: boolean;
  /** Another waiting result was made from this one. */
  continued: boolean;
  /** Imports only: the newest Asset made from it, and how many others. */
  usedIn?: { name: string; others: number };
  /** Imports only: what opening it again should lead to. */
  work?: ImportWork;
}

export type LibraryItem =
  | CandidateItem
  | {
      kind: "revision";
      entry: RevisionEntry;
      candidate: Candidate;
      name: string;
      tags?: string[] | null;
      ordinal?: number;
    };

/** Which Import PNG button opened the import screen. */
export type ImportTrigger = "toolbar" | "empty";

/** The control that takes focus when the Library is shown again. */
export type ReturnFocus = ImportTrigger | "selection";

export interface LibraryShelfKey {
  groupId: string;
  tag?: string | null;
}

export interface LibraryState {
  shelf?: LibraryShelfKey;
  selectedId?: string;
  detail?: { resultId: string; tab?: "record" };
  pinned?: LibraryItem;
  /** The result the editor last showed. It keeps its own card even when a
   * newer, undone step was made from it. */
  shownId?: string;
  filter?: string;
  search: string;
  tag?: string;
  /** Bumped by navigation to a Library result so an open editor can yield. */
  browseVersion: number;
  zoom: number | "fit";
  layout: "shelves" | "list";
}

export function createLibraryStore() {
  const initial: LibraryState = {
    search: "",
    browseVersion: 0,
    zoom: "fit",
    layout: "shelves",
  };
  return createStore(initial, ({ setState }) => ({
    submitSearch: () => {
      setState((state) => ({
        ...state,
        browseVersion: state.browseVersion + 1,
        detail: undefined,
      }));
    },
    searchAll: (search: string) => {
      setState((state) => ({
        ...state,
        search,
        selectedId: undefined,
        filter: "all",
        tag: undefined,
        shelf: undefined,
      }));
    },
  }));
}

export type LibraryStore = ReturnType<typeof createLibraryStore>;

/** Focuses a gallery card once its view has rendered. */
export function focusCard(resultId: string | undefined) {
  requestAnimationFrame(() => {
    const row = document.querySelector<HTMLButtonElement>(
      `#library-result-${resultId ?? ""}`
    );
    row?.focus({ preventScroll: true });
    row?.scrollIntoView({ block: "nearest", inline: "nearest" });
  });
}

/** Returns from a detail to the gallery, keeping filters and the selected card. */
export function closeLibraryDetail(library: LibraryStore) {
  const { selectedId } = library.state;
  library.setState((state) => ({ ...state, detail: undefined }));
  focusCard(selectedId);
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
