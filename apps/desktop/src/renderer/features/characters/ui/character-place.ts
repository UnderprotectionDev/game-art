import type { Project } from "@gameartcraft/contracts";
import { useSelector } from "@tanstack/react-store";
import { useState } from "react";

import { isRevisionEntry } from "../../candidates/ui/import-session";
import type { RevisionEntry } from "../../candidates/ui/import-session";
import { focusCard } from "../../library/ui/library-state";
import type {
  LibraryState,
  LibraryStore,
} from "../../library/ui/library-state";
import type { SectionId } from "./character-model";

/** The Character Card the Library tab shows in place of the gallery. */
interface CharacterPlace {
  assetId: string;
  /** Where the card opens; the overview when left out. */
  section?: SectionId;
  /** Opening it again starts the card anew. */
  visit: number;
  /** Browsing the Library again closes the card. */
  browseVersion: number;
  /** A linked Asset's own page covers the card until it closes. */
  away: boolean;
  /** The gallery the card was opened from. */
  gallery: Pick<LibraryState, "filter" | "search" | "tag" | "shelf">;
}

/** The card an approved image belongs to: a direction view is on its
 * character's card, and every other image has its own. */
export function cardOf(
  records: Project["generationRecords"],
  entry: RevisionEntry
): [entry: RevisionEntry, section?: SectionId] {
  const character = records
    .filter(isRevisionEntry)
    .find(
      ({ activeRevision, approvedRevision }) =>
        activeRevision === true &&
        approvedRevision.assetId === entry.view?.characterAssetId
    );
  return character ? [character, "views"] : [entry];
}

/** Where the card stands after the Library moved on. */
function movedPlace(
  place: CharacterPlace | undefined,
  library: Pick<LibraryState, "browseVersion" | "filter" | "shelf"> & {
    paged: boolean;
  }
) {
  const current =
    place?.browseVersion === library.browseVersion ? place : undefined;
  if (current?.away !== true || library.paged) {
    return current;
  }
  // The page closed towards another list, such as a shelf or the Candidates.
  return library.shelf === undefined && library.filter === "all"
    ? { ...current, away: false }
    : undefined;
}

export function useCharacterPlace(library: LibraryStore) {
  const [savedPlace, setSavedPlace] = useState<CharacterPlace>();
  const browseVersion = useSelector(library, (state) => state.browseVersion);
  const filter = useSelector(library, (state) => state.filter);
  const shelf = useSelector(library, (state) => state.shelf);
  const paged = useSelector(library, (state) => state.detail !== undefined);
  const place = movedPlace(savedPlace, { browseVersion, filter, shelf, paged });
  if (place !== savedPlace) {
    setSavedPlace(place);
  }
  return {
    place,
    open: (
      { approvedRevision, revisionResult }: RevisionEntry,
      section?: SectionId
    ) => {
      const gallery = library.state;
      library.setState((state) => ({
        ...state,
        selectedId: revisionResult.resultId,
        detail: undefined,
      }));
      setSavedPlace({
        assetId: approvedRevision.assetId,
        section,
        visit: (place?.visit ?? 0) + 1,
        browseVersion: gallery.browseVersion,
        away: false,
        gallery: {
          filter: gallery.filter,
          search: gallery.search,
          tag: gallery.tag,
          shelf: gallery.shelf,
        },
      });
    },
    /** Shows a linked Asset's own page over the card. */
    openAsset: ({ revisionResult }: RevisionEntry) => {
      library.setState((state) => ({
        ...state,
        filter: "all",
        search: "",
        tag: undefined,
        shelf: undefined,
        detail: { resultId: revisionResult.resultId },
      }));
      setSavedPlace(place && { ...place, away: true });
    },
    /** Returns to the gallery with its filters and the character selected. */
    leave: () => {
      library.setState((state) => ({
        ...state,
        ...place?.gallery,
        detail: undefined,
      }));
      setSavedPlace(undefined);
      focusCard(library.state.selectedId);
    },
  };
}
