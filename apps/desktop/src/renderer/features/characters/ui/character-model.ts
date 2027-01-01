import { motionClipOptions, motionReplacement } from "@gameartcraft/contracts";
import type {
  CharacterCards,
  CharacterLink,
  CharacterLinkKind,
  ClipAsset,
  ClipList,
  Facing,
  GenerationJob,
  Project,
} from "@gameartcraft/contracts";

import { clipDisplayName } from "../../animations/ui/motion-presets";
import { isRevisionEntry } from "../../candidates/ui/import-session";
import type { RevisionEntry } from "../../candidates/ui/import-session";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { assetRevisions, revisionLabel } from "../../exports/ui/export-data";
import { jobTitle, slotCandidate } from "../../jobs/ui/job-view-model";
import { assetDisplayName } from "../../library/ui/asset-name";
import { walkFirst } from "./clips/clip-direction";
import { facingRing, facingWords } from "./views/view-words";

type Records = Project["generationRecords"];

/** An approved Asset, shown by its active Revision. */
export interface CharacterAsset {
  assetId: string;
  entry: RevisionEntry;
  name: string;
  /** "R2" */
  revision: string;
  /** "A-7C1D/R2" */
  label: string;
}

export interface CharacterLinked {
  link: CharacterLink;
  /** Missing while the Asset's record can't be read. */
  asset?: CharacterAsset;
}

export interface CharacterAnimation {
  clip: ClipAsset;
  name: string;
  /** The approved Revision the clip was drawn from. */
  reference?: RevisionEntry;
  /** Set when the clip stands for every direction of its action. */
  facing?: Facing;
}

interface WaitingClip {
  resultId: string;
  jobId: string;
  name: string;
  reference?: RevisionEntry;
}

export interface CharacterModel {
  subject: CharacterAsset;
  /** Links are only known once the card was read. */
  card: "unread" | "damaged" | "read";
  links: readonly CharacterLinked[];
  clipsRead: boolean;
  animations: readonly CharacterAnimation[];
  /** Generated clips that nobody approved or set aside yet. */
  waiting: readonly WaitingClip[];
}

function nameAsset(records: Records, entry: RevisionEntry): CharacterAsset {
  const { assetId, revisionId } = entry.approvedRevision;
  const revision = revisionLabel(assetRevisions(records, assetId), revisionId);
  return {
    assetId,
    entry,
    name: assetDisplayName(entry),
    revision,
    label: `${shortId("A", assetId)}/${revision}`,
  };
}

export function findAsset(records: Records, assetId: string) {
  const entry = records
    .filter(isRevisionEntry)
    .find(
      ({ activeRevision, approvedRevision }) =>
        activeRevision === true && approvedRevision.assetId === assetId
    );
  return entry && nameAsset(records, entry);
}

/** Every generated clip. The Project lists what it held when it opened, and the
 * Jobs also know what finished since. */
function generatedClips(records: Records, jobs: readonly GenerationJob[]) {
  const clips = new Map<
    string,
    Omit<WaitingClip, "reference"> & {
      referenceRevisionId?: string;
      /** The character a direction clip belongs to. */
      characterAssetId?: string;
    }
  >();
  for (const { resultId, clip } of records) {
    if (clip) {
      clips.set(resultId, {
        resultId,
        jobId: clip.jobId,
        name: clipDisplayName(clip.title),
        referenceRevisionId: clip.referenceRevisionId,
      });
    }
  }
  for (const job of jobs) {
    const { motion, referenceRevisionId } = job.request;
    if (motion !== undefined && motionReplacement(motion) === undefined) {
      for (const slot of job.slots) {
        const resultId = slotCandidate(slot)?.resultId;
        if (resultId !== undefined) {
          clips.set(resultId, {
            resultId,
            jobId: job.id,
            name: jobTitle(job),
            referenceRevisionId,
            characterAssetId: motionClipOptions(motion)?.view?.characterAssetId,
          });
        }
      }
    }
  }
  return [...clips.values()];
}

/** One clip for each action that has directions: the one facing the viewer, or
 * the next around the compass. */
function directedAnimations(clips: readonly ClipAsset[]) {
  const actions = new Map<string, { clip: ClipAsset; facing: Facing }>();
  for (const facing of ["s", ...facingRing] as const) {
    for (const clip of clips) {
      const { direction } = clip;
      if (direction?.view.facing === facing && !actions.has(direction.action)) {
        actions.set(direction.action, { clip, facing });
      }
    }
  }
  return [...actions]
    .toSorted(([a], [b]) => walkFirst(a, b))
    .map(([name, action]) => ({ name, ...action }));
}

export function characterModel({
  records,
  assetId,
  cards,
  clips,
  jobs = [],
  setAside,
}: {
  records: Records;
  assetId: string;
  cards?: CharacterCards;
  clips?: ClipList;
  jobs?: readonly GenerationJob[];
  setAside?: ReadonlySet<string>;
}): CharacterModel | undefined {
  const subject = findAsset(records, assetId);
  if (subject === undefined) {
    return undefined;
  }
  const damaged = cards?.damaged.includes(assetId) === true;
  const saved = damaged
    ? undefined
    : cards?.cards.find((card) => card.assetId === assetId);
  const links = (saved?.links ?? []).map((link) => ({
    link,
    asset: findAsset(records, link.assetId),
  }));
  const drawnFrom = new Set(saved?.animationSourceAssetIds ?? [assetId]);
  const revisions = records.filter(isRevisionEntry);
  const references = new Map(
    revisions
      .filter(({ approvedRevision }) => drawnFrom.has(approvedRevision.assetId))
      .map((entry) => [entry.approvedRevision.revisionId, entry])
  );
  const all = clips?.clips ?? [];
  const ofCharacter = ({ direction }: ClipAsset) =>
    direction?.view.characterAssetId === assetId;
  const directed = all.filter((clip) => ofCharacter(clip) && !clip.separate);
  const approved = new Set(all.map(({ origin }) => origin.resultId));
  let card: CharacterModel["card"] = "read";
  if (damaged) {
    card = "damaged";
  } else if (cards === undefined) {
    card = "unread";
  }
  return {
    subject,
    card,
    links,
    clipsRead: clips !== undefined,
    animations: [
      ...directedAnimations(directed),
      ...all
        .filter(
          (clip) =>
            !directed.includes(clip) &&
            (ofCharacter(clip) ||
              // A direction clip of another character stays with that one.
              (clip.direction === undefined &&
                references.has(clip.origin.referenceRevisionId ?? "")))
        )
        .map((clip) => ({ clip, name: clipDisplayName(clip.name) })),
    ]
      .map((animation) => ({
        ...animation,
        reference: revisions.find(
          ({ approvedRevision }) =>
            approvedRevision.revisionId ===
            animation.clip.origin.referenceRevisionId
        ),
      }))
      // The card opens on a movement, not on standing still.
      .toSorted(
        (a, b) => Number(a.name === "Idle") - Number(b.name === "Idle")
      ),
    // Until the list is read, nothing tells an approved clip from a new one.
    waiting:
      clips === undefined
        ? []
        : generatedClips(records, jobs).flatMap(
            ({ referenceRevisionId = "", characterAssetId, ...clip }) =>
              (characterAssetId === undefined
                ? references.has(referenceRevisionId)
                : characterAssetId === assetId) &&
              !approved.has(clip.resultId) &&
              setAside?.has(clip.resultId) !== true
                ? [
                    {
                      ...clip,
                      reference: revisions.find(
                        ({ approvedRevision }) =>
                          approvedRevision.revisionId === referenceRevisionId
                      ),
                    },
                  ]
                : []
          ),
  };
}

export function linksOf(model: CharacterModel, ...kinds: CharacterLinkKind[]) {
  return kinds.flatMap((kind) =>
    model.links.filter(({ link }) => link.kind === kind)
  );
}

/** "Walk, east" for a clip drawn from the view that is noted as "East". */
export function clipLabel(
  model: CharacterModel,
  { name, reference, facing }: CharacterAnimation
) {
  if (facing !== undefined) {
    return `${name}, ${facingWords[facing].name.toLowerCase()}`;
  }
  const drawnFrom = reference?.approvedRevision.assetId;
  const note = linksOf(model, "view").find(
    ({ link }) => link.assetId === drawnFrom
  )?.link.note;
  return note === undefined
    ? name
    : `${name}, ${note.charAt(0).toLocaleLowerCase("en")}${note.slice(1)}`;
}

/** Approved images that can join this character. */
export function linkableAssets(
  records: Records,
  subjectId: string,
  search: string,
  linked: ReadonlyMap<string, CharacterLinkKind>
) {
  const wanted = search.trim().toLocaleLowerCase();
  const matches = records
    .filter(isRevisionEntry)
    .filter(
      (entry) =>
        entry.activeRevision === true &&
        entry.tileset !== true &&
        entry.clip === undefined &&
        entry.approvedRevision.assetId !== subjectId &&
        `${assetDisplayName(entry)} ${shortId("A", entry.approvedRevision.assetId)}`
          .toLocaleLowerCase()
          .includes(wanted)
    )
    // Already linked Assets must not crowd every selectable result out of the first page.
    .toSorted(
      (a, b) =>
        Number(linked.has(a.approvedRevision.assetId)) -
          Number(linked.has(b.approvedRevision.assetId)) ||
        assetDisplayName(a).localeCompare(assetDisplayName(b))
    );
  return {
    total: matches.length,
    shown: matches.slice(0, 60).map((entry) => nameAsset(records, entry)),
  };
}

export const linkKinds: Record<
  CharacterLinkKind,
  { label: string; note: string; example: string }
> = {
  view: { label: "View", note: "Note", example: "From behind" },
  pose: { label: "Pose", note: "Note", example: "Sword raised" },
  portrait: { label: "Portrait", note: "Used for", example: "Dialogue box" },
  equipment: { label: "Equipment", note: "Held in", example: "Right hand" },
};

interface CharacterSection {
  id: "overview" | "views" | "animations" | "portraits" | "equipment";
  label: string;
  /** The links this section lists. */
  kind?: CharacterLinkKind;
  empty?: { title: string; text: string };
}
export type SectionId = CharacterSection["id"];

export const characterSections: readonly CharacterSection[] = [
  { id: "overview", label: "Overview" },
  {
    id: "views",
    label: "Views",
    kind: "view",
    empty: {
      title: "No other views yet",
      text: "Link an approved image that shows another side.",
    },
  },
  { id: "animations", label: "Animations" },
  {
    id: "portraits",
    label: "Portraits",
    kind: "portrait",
    empty: {
      title: "None yet",
      text: "Link an approved image for dialogue boxes.",
    },
  },
  {
    id: "equipment",
    label: "Equipment",
    kind: "equipment",
    empty: {
      title: "None yet",
      text: "Link a sword or a shield you already have.",
    },
  },
];

/** Undefined while the number isn't known. */
export function sectionCount(
  model: CharacterModel,
  { id, kind }: CharacterSection
) {
  const animations = model.clipsRead ? model.animations.length : undefined;
  if (id === "animations") {
    return animations;
  }
  if (kind !== undefined) {
    // The character's own picture is its first view.
    const own = kind === "view" ? 1 : 0;
    return model.card === "read"
      ? own + linksOf(model, kind).length
      : undefined;
  }
  // Views have their own count. A new character has just its picture.
  return model.card === "read" && animations !== undefined
    ? Math.max(
        1,
        linksOf(model, "pose", "portrait", "equipment").length + animations
      )
    : undefined;
}
