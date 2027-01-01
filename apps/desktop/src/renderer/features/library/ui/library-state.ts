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
  /** Reviewed and not wanted; listed in its own view until brought back. */
  aside: boolean;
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
      /** Kept by every Revision of a direction view, also after an edit. */
      view?: RevisionEntry["view"];
    };

/** Which Import PNG button opened the import screen. */
export type ImportTrigger = "toolbar" | "empty" | "reference-set";

/** The control that takes focus when the Library is shown again. */
export type ReturnFocus = ImportTrigger | "selection";

export interface LibraryShelfKey {
  groupId: string;
  tag?: string | null;
  /** The UI kit, or the tilesets, an untagged shelf keeps together. */
  set?: string | null;
}

export type LibrarySort = "newest" | "name" | "size";

export interface LibraryState {
  shelf?: LibraryShelfKey;
  selectedId?: string;
  /** The selected animation or effect. Selecting an image clears it. */
  clipId?: string;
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
  /** Enter in the search hands the keyboard to the results once they show. */
  focusResults?: boolean;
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
      setState((state) => ({
        ...state,
        search,
        shelf: undefined,
        focusResults: false,
      }));
    },
    /** From another workspace the filter in use is out of sight, so the search
     * covers every Asset. */
    submitSearch: (keepFilters: boolean) => {
      setState((state) => ({
        ...state,
        browseVersion: state.browseVersion + 1,
        detail: undefined,
        focusResults: state.search.trim() !== "",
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

const setFilter = "reference-set:";

/** The Library filter that shows one Reference Set. */
export function referenceSetFilter(setId: string) {
  return `${setFilter}${setId}`;
}

export function openReferenceSetId(filter: string | undefined) {
  return filter?.startsWith(setFilter) === true
    ? filter.slice(setFilter.length)
    : undefined;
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

/** Leaves a detail, editor or export page for the gallery it was opened from. */
export function showGallery(library: LibraryStore) {
  const { selectedId } = library.state;
  library.setState((state) => ({
    ...state,
    detail: undefined,
    browseVersion: state.browseVersion + 1,
  }));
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
