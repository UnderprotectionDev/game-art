import type {
  Gallery,
  GalleryCandidate,
  LibraryRecord,
} from "@gameartcraft/contracts";

import { fileStem, sizeText } from "../../candidates/ui/candidate-size";
import type { ImportEditorSettings } from "../../candidates/ui/import-confirmation";
import type {
  EditorSelection,
  RevisionEntry,
} from "../../candidates/ui/import-session";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { assetDisplayName } from "./asset-name";
import type { CandidateItem, ImportWork, LibraryItem } from "./library-state";

const operationLabels: Record<
  NonNullable<GalleryCandidate["operation"]>,
  string
> = {
  pixelGrid: "grid",
  integerScale: "scaled",
  scaleRemoved: "scale removed",
  hdResize: "resized",
  background: "background removed",
  alphaThreshold: "alpha",
  cleanup: "erased",
  palette: "palette",
  colorVariant: "recolor",
};

const resultId = (candidate: GalleryCandidate) => candidate.result.resultId;

/** What was done to get this result, e.g. "64×64 grid". */
export function stepLabel(candidate: GalleryCandidate) {
  const size = sizeText(candidate.result);
  if (candidate.origin === "import") {
    return `${size} import`;
  }
  return `${size} ${
    candidate.operation === undefined
      ? "edit"
      : operationLabels[candidate.operation]
  }`;
}

/** Records name some operations in their own words. */
const recordedEdits = new Map([
  ["pixelGrid", operationLabels.pixelGrid],
  ["integerScale", operationLabels.integerScale],
  ["removeIntegerScale", operationLabels.scaleRemoved],
  ["hdResize", operationLabels.hdResize],
  ["removeBackground", operationLabels.background],
  ["alphaThreshold", operationLabels.alphaThreshold],
  ["manualCleanup", operationLabels.cleanup],
  ["paletteLock", operationLabels.palette],
  ["paletteRemap", operationLabels.palette],
  ["colorVariant", operationLabels.colorVariant],
]);

/** The edits an image went through, oldest first, e.g. "grid, scaled". */
export function editsText(record: LibraryRecord) {
  // Approval is a step too, but it changes no pixel. An edit this version
  // does not know is still named as one.
  const edits = record.steps
    .flatMap(({ local }) =>
      local === null || local.operation === "approveCandidate"
        ? []
        : (recordedEdits.get(local.operation) ?? "edited")
    )
    .toReversed();
  return edits.length > 2 ? `${edits.length} edits` : edits.join(", ");
}

/** The editor settings a saved Candidate opens with. */
function candidateSettings(
  candidate: GalleryCandidate
): ImportEditorSettings | undefined {
  const { width, height } = candidate.result;
  // A scaled result has its final size; the earlier target is history.
  const targetSize =
    candidate.operation === "integerScale" ? null : candidate.targetSize;
  if (targetSize) {
    return { artType: candidate.artType ?? "pixelArt", targetSize };
  }
  return candidate.artType === null
    ? undefined
    : { artType: candidate.artType, targetSize: { width, height } };
}

/** What the editor needs to open a saved Candidate. */
export function savedSelection(
  saved: GalleryCandidate,
  name: string
): EditorSelection {
  // The size can change in the editor, so its title names only the origin.
  const step = ` · ${stepLabel(saved)}`;
  return {
    candidate: saved.result,
    name: name.endsWith(step) ? name.slice(0, -step.length) : name,
    savedCandidate: saved,
    settings: candidateSettings(saved),
  };
}

/** Names what each result was made from: an Asset, an imported file or AI. */
function originNames(gallery: Gallery, jobNames: ReadonlyMap<string, string>) {
  const revisions = [...gallery.approved, ...gallery.previous];
  const assets = new Map(
    revisions.map((entry) => [entry.resultId, assetDisplayName(entry)])
  );
  const imports = new Map(
    gallery.imports.map((item) => [item.result.sourceId, item])
  );
  const saved = new Map(
    [...gallery.imports, ...gallery.candidates].map((item) => [
      resultId(item),
      item,
    ])
  );
  return (candidate: GalleryCandidate) => {
    for (
      let step: GalleryCandidate | undefined = candidate;
      step?.parentResultId !== undefined;
      step = saved.get(step.parentResultId)
    ) {
      const asset = assets.get(step.parentResultId);
      if (asset !== undefined) {
        return asset;
      }
    }
    const imported = imports.get(candidate.result.sourceId);
    if (imported === undefined) {
      const sibling = revisions.find(
        (entry) => entry.sourceId === candidate.result.sourceId
      );
      return sibling === undefined
        ? (jobNames.get(candidate.result.sourceId) ?? "AI Candidate")
        : assetDisplayName(sibling);
    }
    return imported.fileName === undefined
      ? "Imported PNG"
      : fileStem(imported.fileName);
  };
}

function usedInAssets(entries: readonly RevisionEntry[]) {
  const names = new Map(
    entries
      .toReversed()
      .map((entry) => [entry.approvedRevision.assetId, assetDisplayName(entry)])
  );
  return names.size === 0
    ? undefined
    : { name: [...names.values()].at(-1) ?? "", others: names.size - 1 };
}

/**
 * An approval settles the attempts beside it, so only a result that continues
 * from the approved image counts as newer than the Asset.
 */
function newestWork(
  gallery: Gallery,
  imported: GalleryCandidate,
  titleOf: (saved: GalleryCandidate) => string,
  setAside: ReadonlySet<string>
): ImportWork | undefined {
  const { resultId: importId, sourceId } = imported.result;
  const entries = [...gallery.approved, ...gallery.previous].filter(
    (entry) => entry.sourceId === sourceId
  );
  // Results are listed newest first.
  const results = gallery.candidates.filter(
    (item) =>
      item.origin === "local" &&
      item.result.sourceId === sourceId &&
      resultId(item) !== importId &&
      !setAside.has(resultId(item))
  );
  const parents = new Map(
    results.map((item) => [resultId(item), item.parentResultId])
  );
  const approvedIds = new Set(
    entries.flatMap((entry) => [
      entry.resultId,
      entry.approvedCandidateResultId,
    ])
  );
  // An import approved as it is stays the input of every other attempt.
  approvedIds.delete(importId);
  const continuesApproval = (item: GalleryCandidate) => {
    let parent = item.parentResultId;
    while (parent !== undefined && !approvedIds.has(parent)) {
      parent = parents.get(parent);
    }
    return parent !== undefined;
  };
  const entry = entries.at(0);
  const saved =
    entry === undefined ? results.at(0) : results.find(continuesApproval);
  if (saved !== undefined) {
    return { kind: "result", saved, name: titleOf(saved) };
  }
  return entry && { kind: "asset", entry, name: assetDisplayName(entry) };
}

/** "Open C-1234 · 64×64", or the Asset's name. */
export function openWorkLabel(work: ImportWork) {
  return work.kind === "asset"
    ? `Open ${work.name}`
    : `Open ${shortId("C", resultId(work.saved))} · ${sizeText(work.saved.result)}`;
}

const none: ReadonlySet<string> = new Set();
const unnamed: ReadonlyMap<string, string> = new Map();

/**
 * Library items for unapproved results and imports. A local edit hides the
 * steps it was made from; those stay reachable as its `earlier` steps. An AI
 * Candidate is a separate result and always keeps its own card.
 */
export function candidateItems(
  gallery: Gallery | undefined,
  {
    shownId,
    setAside = none,
    jobNames = unnamed,
  }: {
    /** Stays a visible card even when a newer result was made from it. */
    shownId?: string;
    /** Results reviewed and not wanted. */
    setAside?: ReadonlySet<string>;
    /** The name each AI result would be approved with, by its Source. */
    jobNames?: ReadonlyMap<string, string>;
  } = {}
): {
  /** Newest result of each edit chain, set aside or not. */
  heads: CandidateItem[];
  imports: CandidateItem[];
  /** Folded and visible Candidates. */
  all: CandidateItem[];
} {
  if (gallery === undefined) {
    return { heads: [], imports: [], all: [] };
  }
  const nameOf = originNames(gallery, jobNames);
  const waiting = new Map(
    gallery.candidates.map((item) => [resultId(item), item])
  );
  const children = Map.groupBy(
    gallery.candidates.filter((item) => item.parentResultId !== undefined),
    (item) => item.parentResultId
  );
  const revisionsBySource = Map.groupBy(
    [...gallery.approved, ...gallery.previous],
    (entry) => entry.sourceId
  );
  const folds = (item: GalleryCandidate) =>
    item.origin !== "ai" && children.has(resultId(item));

  const titleOf = (saved: GalleryCandidate) => {
    const shortened = resultId(saved).slice(0, 8);
    if (saved.origin === "import") {
      return saved.fileName === undefined
        ? `Imported PNG ${shortened}`
        : fileStem(saved.fileName);
    }
    return saved.origin === "local"
      ? `${nameOf(saved)} · ${stepLabel(saved)}`
      : (jobNames.get(saved.result.sourceId) ?? `AI Candidate ${shortened}`);
  };
  const items = new Map<string, CandidateItem>();
  const itemOf = (saved: GalleryCandidate): CandidateItem => {
    const id = resultId(saved);
    const known = items.get(id);
    if (known !== undefined) {
      return known;
    }
    const parent =
      saved.parentResultId === undefined
        ? undefined
        : waiting.get(saved.parentResultId);
    const step = parent && folds(parent) ? itemOf(parent) : undefined;
    const item: CandidateItem = {
      kind: saved.origin === "import" ? "import" : "saved",
      saved,
      candidate: saved.result,
      name: titleOf(saved),
      earlier: step === undefined ? [] : [step, ...step.earlier],
      waiting: waiting.has(id),
      aside: waiting.has(id) && setAside.has(id),
      continued: children.has(id),
      usedIn:
        saved.origin === "import"
          ? usedInAssets(revisionsBySource.get(saved.result.sourceId) ?? [])
          : undefined,
      work:
        saved.origin === "import"
          ? newestWork(gallery, saved, titleOf, setAside)
          : undefined,
    };
    items.set(id, item);
    return item;
  };
  const all = gallery.candidates.map(itemOf);
  return {
    heads: all.filter(
      (item) => !folds(item.saved) || item.candidate.resultId === shownId
    ),
    imports: gallery.imports.map(itemOf),
    all,
  };
}

/**
 * The result and its earlier steps that nothing else uses, newest first.
 * Undefined when the result itself has to stay.
 */
export function removableResults(
  item: LibraryItem,
  all: readonly CandidateItem[]
): string[] | undefined {
  if (item.kind === "revision") {
    return undefined;
  }
  if (item.saved.origin === "ai" || !item.waiting || item.continued) {
    return undefined;
  }
  const removed = new Set([item.candidate.resultId]);
  for (const step of item.earlier) {
    const stillUsed = all.some(
      ({ saved, candidate }) =>
        saved.parentResultId === step.candidate.resultId &&
        !removed.has(candidate.resultId)
    );
    if (stillUsed) {
      break;
    }
    removed.add(step.candidate.resultId);
  }
  return [...removed];
}

/** What was made from this item: the visible Candidates of an import, or the
 * next steps of a Candidate. Newest first. */
export function resultsOf(
  { kind, candidate }: LibraryItem,
  heads: readonly CandidateItem[],
  all: readonly CandidateItem[]
) {
  if (kind === "saved") {
    return all.filter(
      ({ saved }) => saved.parentResultId === candidate.resultId
    );
  }
  return kind === "import"
    ? heads.filter(
        (head) =>
          head.saved.origin === "local" &&
          head.candidate.sourceId === candidate.sourceId
      )
    : [];
}

export function usedInText({
  usedIn,
  work,
}: Pick<CandidateItem, "usedIn" | "work">) {
  if (usedIn === undefined) {
    return work?.kind === "result"
      ? `Newest: ${stepLabel(work.saved)}`
      : "Not used yet";
  }
  const { name, others } = usedIn;
  return others === 0
    ? `Used in ${name}`
    : `Used in ${name} and ${others} more`;
}

/** The size step an unapproved result still needs, readable without its record. */
export function awaitsPreparation({ kind, saved, candidate }: CandidateItem) {
  const { targetSize } = saved;
  return kind === "import" &&
    targetSize !== null &&
    (targetSize.width !== candidate.width ||
      targetSize.height !== candidate.height)
    ? targetSize
    : undefined;
}
