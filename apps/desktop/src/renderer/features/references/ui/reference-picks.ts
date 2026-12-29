import { REFERENCE_LIMIT } from "@gameartcraft/contracts";
import type {
  JobReferences,
  PickedReference,
  ReferencePurpose,
  ReferenceSet,
} from "@gameartcraft/contracts";

import { purposeOrder } from "./components/purpose";

/** What the Generate form remembers. Without `picks` the set's default goes. */
export interface ReferenceDraft {
  setId?: string;
  picks?: JobReferences;
}

export function byPurpose<T extends PickedReference>(items: readonly T[]) {
  return items.toSorted(
    (a, b) => purposeOrder.indexOf(a.purpose) - purposeOrder.indexOf(b.purpose)
  );
}

/** The first picture of each purpose, then the others. */
export function shelfOrder<T extends PickedReference>(items: readonly T[]) {
  const sorted = byPurpose(items);
  const leads = purposeOrder.flatMap(
    (purpose) => sorted.find((item) => item.purpose === purpose) ?? []
  );
  return {
    leads,
    items: [...leads, ...sorted.filter((item) => !leads.includes(item))],
  };
}

function defaultPicks(
  set: ReferenceSet,
  preferApproved: boolean
): JobReferences {
  const preferred = preferApproved
    ? set.items.find(
        (item) =>
          item.purpose === "character" &&
          item.available &&
          item.revision !== null
      )
    : undefined;
  const items = preferred
    ? [preferred, ...set.items.filter((item) => item !== preferred)]
    : set.items;

  return {
    sent: shelfOrder(items)
      .leads.slice(0, REFERENCE_LIMIT)
      .map(({ resultId, purpose, sha256 }) => ({
        resultId,
        purpose,
        expectedSha256: sha256,
      })),
    kept: [],
  };
}

/** The pictures on the stage. When Codex takes one image, one goes and the
 * others wait beside it until the user decides. */
export function fitReferences(
  draft: ReferenceDraft,
  sets: readonly ReferenceSet[],
  limit: number,
  approved: ReadonlySet<string>
): ReferenceDraft {
  const set = sets.find(({ id }) => id === draft.setId);
  const picks = draft.picks ?? (set && defaultPicks(set, limit === 1));
  if (picks === undefined || limit > 1 || picks.sent.length <= 1) {
    return { ...draft, picks };
  }
  const ordered = byPurpose(picks.sent);
  const first =
    ordered.find(
      (item) => item.purpose === "character" && approved.has(item.resultId)
    ) ?? ordered[0];
  const others = ordered.filter((item) => item !== first);
  return {
    ...draft,
    picks: {
      sent: first === undefined ? [] : [first],
      kept: [...others, ...picks.kept],
    },
  };
}

export function referenceMode({ sent, kept }: JobReferences, limit: number) {
  if (sent.length > limit) {
    return "over";
  }
  return limit === 1 && sent.length + kept.length > 1 ? "choice" : "ready";
}

/** Sends only these pictures. Every other picked one stays, by choice. */
export function sendOnly(
  { sent, kept }: JobReferences,
  resultIds: readonly string[]
): JobReferences {
  const picked = [...sent, ...kept];
  return {
    sent: picked.filter(({ resultId }) => resultIds.includes(resultId)),
    kept: picked.filter(({ resultId }) => !resultIds.includes(resultId)),
  };
}

/** Over capacity the picture is left out; within it, it is simply not picked. */
export function takeOut(
  picks: JobReferences,
  resultId: string,
  limit: number
): JobReferences {
  const sent = picks.sent.filter((item) => item.resultId !== resultId);
  const out = picks.sent.filter((item) => item.resultId === resultId);
  return {
    sent,
    kept: picks.sent.length > limit ? [...picks.kept, ...out] : picks.kept,
  };
}

export function addPicture(
  { sent, kept }: JobReferences,
  { resultId, purpose, expectedSha256 }: PickedReference
): JobReferences {
  return {
    sent: [...sent, { resultId, purpose, expectedSha256 }],
    kept: kept.filter((item) => item.resultId !== resultId),
  };
}

export function swapPicture(
  picks: JobReferences,
  outId: string,
  { resultId, purpose, expectedSha256 }: PickedReference
): JobReferences {
  const swap = (items: PickedReference[]) =>
    items
      .filter((item) => item.resultId !== resultId)
      .map((item) =>
        item.resultId === outId ? { resultId, purpose, expectedSha256 } : item
      );
  return { sent: swap(picks.sent), kept: swap(picks.kept) };
}

export function changePurpose(
  picks: JobReferences,
  resultId: string,
  purpose: ReferencePurpose
): JobReferences {
  const change = (items: PickedReference[]) =>
    items.map((item) =>
      item.resultId === resultId ? { ...item, purpose } : item
    );
  return { sent: change(picks.sent), kept: change(picks.kept) };
}

/** "Knight, thrust" beside "Knight" is just "thrust". */
export function pairLabel(
  names: readonly string[],
  allNames: readonly string[]
) {
  const label = names
    .map((name) => {
      const base = allNames.find((other) => name.startsWith(`${other}, `));
      return base === undefined ? name : name.slice(base.length + 2);
    })
    .join(" + ");
  return label.charAt(0).toLocaleUpperCase() + label.slice(1);
}
