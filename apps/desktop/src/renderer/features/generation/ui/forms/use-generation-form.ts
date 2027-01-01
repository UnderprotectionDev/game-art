import type {
  ClipOptions,
  GenerationJob,
  GenerationSettings,
  JobReferences,
  LibraryRecord,
  Palette,
  Project,
  StartJob,
  StyleProfile,
} from "@gameartcraft/contracts";
import {
  REFERENCE_LIMIT,
  motionClipOptions,
  motionReplacement,
  motionSettings,
  hdTargetSizeSchema,
  startJobDraftSchema,
  startJobInputSchema,
  targetSizeSchema,
  trimUnicodeWhitespace,
} from "@gameartcraft/contracts";
import { toast } from "@gameartcraft/ui/components/sonner";
import { useForm, useSelector } from "@tanstack/react-form";
import {
  hashKey,
  skipToken,
  useMutation,
  useQuery,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useEffectEvent } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import type { ClipsQueryUtils } from "../../../animations/ui/clip-editor/use-clip-document";
import { clipReference } from "../../../animations/ui/clip-reference";
import { walkPrompt as walkDescription } from "../../../animations/ui/motion-presets";
import type { MotionPreset } from "../../../animations/ui/motion-presets";
import {
  byPurpose,
  fitReferences,
  referenceMode,
} from "../../../references/ui/reference-picks";
import type { ReferenceDraft } from "../../../references/ui/reference-picks";
import {
  isProfileReferenceApproved,
  referenceDisplayName,
} from "../../../styles/ui/profile-reference";
import { characterPictures } from "../components/character-picks";
import type { ComposerReference } from "../components/generation-reference";
import {
  dimensions,
  pixelArtTargetSize,
} from "../components/generation-settings-fields";
import { reskinSubmission } from "../reskin/reskin-draft";
import type { ReskinDraft } from "../reskin/reskin-draft";

export type Mode = "text" | "reference" | "edit" | "motion";

export interface DraftProps {
  jobs: Pick<
    CoreQueryUtils["jobs"],
    "start" | "list" | "referencePreview" | "preview"
  >;
  revisionRecord?: CoreQueryUtils["library"]["record"];
  styles: Pick<CoreQueryUtils["styles"], "getStyleProfile" | "listPalettes">;
  projectId: string;
  generationRecords: Project["generationRecords"];
  editLaunch?: {
    revisionId: string;
    mode?: "reference" | "motion";
    reskin?: boolean;
  };
  /** Another form's type bar asked for an image or an animation. */
  formatLaunch?: { type: "single" | "animation" };
  clips?: ClipsQueryUtils;
  references?: Pick<CoreQueryUtils["references"], "listSets">;
  /** The current connection’s supported image count. */
  referenceLimit?: number;
  /** Opens this Reference Set with its default pictures. */
  referenceLaunch?: { referenceSetId: string };
  /** A new object each time the user asks for a new image elsewhere. */
  textLaunch?: object;
  /** A saved job whose request fills the draft again. */
  reuse?: { job: GenerationJob; reasons?: readonly string[] };
  openMotionJob?: (jobId: string) => void;
}

type DirectionDraft = Pick<
  StartJob,
  "settings" | "styleProfileId" | "paletteId" | "paletteLock"
> & {
  customTarget: boolean;
  customProfileTarget: boolean;
  profileSettings: GenerationSettings;
};
export type Draft = Omit<
  StartJob,
  "requestId" | "projectId" | "motion" | "references" | keyof DirectionDraft
> & {
  mode: Mode;
  references?: ReferenceDraft;
  direction: DirectionDraft;
  editDirection: DirectionDraft;
  editSettingsFor?: string;
  editPrompt: string;
  motion: Extract<StartJob["motion"], string>;
  walkPrompt: string;
  motionPrompt: string;
  motionName?: string;
  motionFrames?: ClipOptions["frames"];
  motionPlays?: ClipOptions["plays"];
  motionPaletteId?: string;
  motionStyleProfileId?: string;
  reskin?: ReskinDraft;
};

export function directionField(mode: Mode) {
  return mode === "edit" ? "editDirection" : "direction";
}

const defaultSettings: GenerationSettings = {
  artType: "pixelArt",
  targetSize: { ...pixelArtTargetSize },
  grid: "auto",
  transparentBackground: true,
};
const defaultDirection: DirectionDraft = {
  customTarget: false,
  customProfileTarget: false,
  settings: defaultSettings,
  profileSettings: defaultSettings,
};
const defaultValues: Draft = {
  mode: "text",
  prompt: "",
  editPrompt: "",
  motion: "walk",
  walkPrompt: walkDescription,
  motionPrompt: "",
  candidateCount: 4,
  direction: defaultDirection,
  editDirection: defaultDirection,
};

/** The filled-in Walk description says what the core's own walk direction
 * already asks for, so only changed words are sent. */
export function draftMotionPrompt(draft: Draft) {
  if (draft.motion !== "walk") {
    return draft.motionPrompt;
  }
  const prompt = trimUnicodeWhitespace(draft.walkPrompt);
  return prompt === "" || prompt === walkDescription ? "Walk" : prompt;
}

const noPicks: JobReferences = { sent: [], kept: [] };

function referenceInput({
  references,
  referenceRevisionId,
}: Pick<Draft, "references" | "referenceRevisionId">) {
  if (references) {
    const { sent, kept } = references.picks ?? noPicks;
    return { references: { sent: byPurpose(sent), kept } };
  }
  return referenceRevisionId === undefined ? {} : { referenceRevisionId };
}

/** Picked pictures need no approved Revision; the other image modes do. */
function needsRevision(draft: Draft) {
  return draft.mode !== "text" && draft.references === undefined;
}

interface CharacterSize {
  width: number;
  height: number;
}

/** A clip is made at the size of the character it starts from. */
export const revisionSize = (
  records: Project["generationRecords"],
  revisionId: string | undefined
): CharacterSize | undefined =>
  records.find(
    ({ approvedRevision }) =>
      approvedRevision !== undefined &&
      approvedRevision.revisionId === revisionId
  )?.revisionResult;

function motionJobInput(
  draft: Draft,
  limit: number,
  character?: CharacterSize
): Omit<StartJob, "projectId" | "requestId"> {
  const {
    referenceRevisionId,
    motion,
    motionPaletteId,
    motionStyleProfileId,
    motionName,
    motionFrames = 8,
    motionPlays = "loop",
    reskin,
  } = draft;

  const name = trimUnicodeWhitespace(motionName ?? "");
  const reskinInput = reskinSubmission(reskin, limit);
  const configured =
    name !== "" ||
    motionFrames !== 8 ||
    motionPlays !== "loop" ||
    reskinInput !== undefined;
  return {
    motion: configured
      ? {
          clip: {
            preset: motion,
            name: name || (motion === "walk" ? "Walk" : "Custom motion"),
            frames: motionFrames,
            plays: motionPlays,
            ...(reskinInput && { reskin: reskinInput }),
          },
        }
      : motion,
    prompt: draftMotionPrompt(draft),
    candidateCount: 1,
    settings: motionSettings(character),
    ...(referenceRevisionId === undefined ? {} : { referenceRevisionId }),
    ...(motionPaletteId === undefined ? {} : { paletteId: motionPaletteId }),
    ...(reskin && { styleProfileId: motionStyleProfileId }),
  };
}

function jobInput(
  draft: Draft,
  limit: number = REFERENCE_LIMIT,
  character?: CharacterSize
): Omit<StartJob, "projectId" | "requestId"> {
  const {
    mode,
    editPrompt,
    editRevisionId,
    editSettingsFor: _editSettingsFor,
    direction: _direction,
    editDirection: _editDirection,
    referenceRevisionId,
    references,
    motion: _motion,
    walkPrompt: _walkPrompt,
    motionPrompt: _motionPrompt,
    motionPaletteId: _motionPaletteId,
    motionStyleProfileId: _motionStyleProfileId,
    motionName: _motionName,
    motionFrames: _motionFrames,
    motionPlays: _motionPlays,
    reskin: _reskin,
    ...fields
  } = draft;
  if (mode === "motion") {
    return motionJobInput(draft, limit, character);
  }
  const { profileSettings, settings, styleProfileId, paletteId, paletteLock } =
    draft[directionField(mode)];
  return {
    ...fields,
    ...(mode === "edit"
      ? { prompt: editPrompt, candidateCount: 1, editRevisionId }
      : {}),
    settings: styleProfileId === undefined ? settings : profileSettings,
    ...(styleProfileId === undefined ? {} : { styleProfileId }),
    ...(paletteId === undefined ? {} : { paletteId }),
    ...(paletteLock === true ? { paletteLock } : {}),
    ...(mode === "reference" ? referenceInput(draft) : {}),
  };
}

/** The picture an animation starts from while there is no choice to make. */
function onlyCharacter(records: Project["generationRecords"]) {
  const pictures = characterPictures(records);
  return pictures.length === 1
    ? pictures[0].approvedRevision.revisionId
    : undefined;
}

function keepUndo() {
  // No draft was replaced, so no Undo has to be taken back.
}

/** The draft that would send `request` again. Settings a job did not record
 * stay as they are in the draft. */
function motionDraft(
  draft: Draft,
  request: GenerationJob["request"],
  reasons?: readonly string[]
): Draft | undefined {
  const options = motionClipOptions(request.motion);
  const motion =
    options?.preset ??
    (typeof request.motion === "string" ? request.motion : undefined);
  if (!motion) {
    return undefined;
  }
  return {
    ...draft,
    mode: "motion",
    motion,
    walkPrompt:
      motion === "walk" && request.prompt !== "Walk"
        ? request.prompt
        : walkDescription,
    motionPrompt:
      motion === "custom"
        ? [
            request.prompt,
            ...((reasons?.length ?? 0) > 0
              ? [`Fix: ${reasons?.join(", ")}.`]
              : []),
          ].join("\n\n")
        : draft.motionPrompt,
    motionName: options?.name,
    motionFrames: options?.frames,
    motionPlays: options?.plays,
    motionPaletteId: request.paletteId,
    motionStyleProfileId: request.styleProfileId,
    referenceRevisionId: request.referenceRevisionId,
    reskin: options?.reskin && {
      frame: options.reskin.frame,
      send: options.reskin.send === "both" ? undefined : options.reskin.send,
    },
  };
}

export function draftFromRequest(
  draft: Draft,
  request: GenerationJob["request"],
  reasons?: readonly string[]
): Draft {
  if (motionReplacement(request.motion)) {
    return draft;
  }
  const motion = motionDraft(draft, request, reasons);
  if (motion) {
    return motion;
  }
  const edit = request.editRevisionId !== undefined;
  const previous = draft[edit ? "editDirection" : "direction"];
  const settings = request.settings ?? previous.settings;
  const direction: DirectionDraft = {
    customTarget: false,
    customProfileTarget: false,
    settings,
    profileSettings: settings,
    styleProfileId: request.styleProfileId,
    paletteId: request.paletteId,
    paletteLock: request.paletteLock,
  };
  if (edit) {
    return {
      ...draft,
      mode: "edit",
      editPrompt: request.prompt,
      editRevisionId: request.editRevisionId,
      editSettingsFor: request.editRevisionId,
      editDirection: direction,
    };
  }
  return {
    ...draft,
    mode:
      request.referenceRevisionId === undefined &&
      request.references === undefined
        ? "text"
        : "reference",
    references: request.references && { picks: request.references },
    prompt: request.prompt,
    candidateCount: request.candidateCount,
    referenceRevisionId: request.referenceRevisionId,
    direction,
  };
}

/** The parts of a Style Profile that reach a request. */
const sentProfile = (profile: StyleProfile) =>
  hashKey([
    profile.artType,
    profile.rules,
    profile.paletteId,
    profile.paletteLock,
    profile.reference,
  ]);

/** The art direction that would now differ from what the job was sent with. */
export function changedSince(
  job: GenerationJob,
  selection: { profile: StyleProfile | null; palette?: Palette }
) {
  const { profile, palette } = job.artDirection ?? {};
  const changed: string[] = [];
  if (
    profile &&
    profile.id === selection.profile?.id &&
    sentProfile(profile) !== sentProfile(selection.profile)
  ) {
    changed.push(selection.profile.name);
  }
  if (
    palette &&
    palette.id === selection.palette?.id &&
    hashKey(palette.colors) !== hashKey(selection.palette.colors)
  ) {
    changed.push(selection.palette.name);
  }
  return changed;
}

function resolveSelection(
  input: Omit<StartJob, "requestId" | "projectId">,
  savedProfile: StyleProfile | null,
  palettes: Palette[],
  records: Project["generationRecords"]
) {
  const profile =
    input.styleProfileId === savedProfile?.id ? savedProfile : null;
  const explicitRevisionId = input.editRevisionId ?? input.referenceRevisionId;
  const hasSelectedPictures = [
    input.editRevisionId,
    input.references,
    motionClipOptions(input.motion)?.reskin,
  ].some(Boolean);
  const profileReference = hasSelectedPictures ? undefined : profile?.reference;
  const referenceConflict =
    Boolean(profileReference) && explicitRevisionId !== undefined;
  const paletteConflict =
    Boolean(profile?.paletteId) && input.paletteId !== undefined;
  const paletteId = profile?.paletteId ?? input.paletteId;
  const palette = palettes.find((item) => item.id === paletteId);
  const revisionId = explicitRevisionId ?? profileReference?.revisionId;
  const referenceMatches =
    !profileReference || isProfileReferenceApproved(profileReference, records);
  const profileUnavailable =
    input.styleProfileId !== undefined && profile === null;
  const paletteUnavailable = paletteId !== undefined && palette === undefined;
  const lockWithoutPalette =
    input.paletteLock === true && input.paletteId === undefined;
  const valid = ![
    referenceConflict,
    paletteConflict,
    !referenceMatches,
    profileUnavailable,
    paletteUnavailable,
    lockWithoutPalette,
  ].some(Boolean);
  return {
    profile,
    referenceConflict,
    paletteConflict,
    palette,
    revisionId,
    referenceMatches,
    profileUnavailable,
    paletteUnavailable,
    valid,
    paletteLock:
      profile && profile.paletteId !== null
        ? profile.paletteLock
        : input.paletteLock === true,
  };
}

export function settingsForProfile(
  settings: GenerationSettings,
  artType: GenerationSettings["artType"]
): GenerationSettings {
  if (settings.artType === artType) {
    return settings;
  }
  return {
    ...settings,
    artType,
    targetSize: artType === "pixelArt" ? { ...pixelArtTargetSize } : null,
    grid: artType === "pixelArt" ? "auto" : "none",
  };
}

function useSavedArtDirection(
  styles: Pick<CoreQueryUtils["styles"], "getStyleProfile" | "listPalettes">,
  projectId: string
) {
  const profileQuery = useQuery(
    styles.getStyleProfile.queryOptions({
      input: { projectId },
      networkMode: "always",
      retry: false,
    })
  );
  const palettesQuery = useQuery(
    styles.listPalettes.queryOptions({
      input: { projectId },
      networkMode: "always",
      retry: false,
    })
  );
  return {
    savedProfile:
      profileQuery.isFetchedAfterMount && profileQuery.isSuccess
        ? profileQuery.data
        : null,
    readFailed: profileQuery.isError,
    palettes:
      palettesQuery.isFetchedAfterMount && palettesQuery.isSuccess
        ? palettesQuery.data.palettes
        : [],
  };
}

export interface ComposerDraftState {
  mode: Mode;
  prompt: string;
  settings: GenerationSettings;
  count: number;
  source?: ComposerReference;
  paletteName?: string;
  motion?: Draft["motion"];
  motionPreset?: MotionPreset;
  motionFrames?: Draft["motionFrames"];
  /** The image the motion guide is traced from. */
  figure?: string;
  pending: boolean;
  submittedJobId?: string;
  /** The submitted request has results that wait for a decision. */
  toReview?: boolean;
}

function revisionOutput(
  record: LibraryRecord,
  result: NonNullable<Project["generationRecords"][number]["revisionResult"]>
): GenerationSettings {
  const size = { width: result.width, height: result.height };
  if (record.hdDelivery !== undefined) {
    return {
      artType: "hd",
      targetSize: hdTargetSizeSchema.safeParse(size).data ?? null,
      grid: "none",
      transparentBackground: result.hasAlpha,
    };
  }
  // Large pixel-art deliveries can have a smaller saved logical grid.
  const logicalSize = record.steps.find(
    (step) => step.local?.operation === "pixelGrid"
  );
  return {
    ...defaultSettings,
    targetSize:
      targetSizeSchema.safeParse(size).data ??
      targetSizeSchema.safeParse(logicalSize?.targetSize).data ??
      defaultSettings.targetSize,
    transparentBackground: result.hasAlpha,
  };
}

/** The saved sets, and how many pictures one request can send. */
function useDraftReferences({
  references,
  projectId,
  referenceLimit,
  generationRecords,
}: DraftProps) {
  const query = useQuery(
    references
      ? references.listSets.queryOptions({
          input: { projectId },
          networkMode: "always",
          retry: false,
        })
      : { queryKey: ["reference-sets", "unavailable"], queryFn: skipToken }
  );
  const limit = Math.min(REFERENCE_LIMIT, referenceLimit ?? REFERENCE_LIMIT);
  const sets = query.data?.sets ?? [];
  const approved = new Set([
    ...sets.flatMap(({ items }) =>
      items.flatMap((item) =>
        item.revision && item.available ? [item.resultId] : []
      )
    ),
    ...generationRecords.flatMap(({ approvedRevision, revisionResult }) =>
      approvedRevision && revisionResult ? [revisionResult.resultId] : []
    ),
  ]);
  return {
    query,
    limit,
    /** Only a reference draft uses pictures; other modes keep them aside. */
    fit: (draft: Draft): Draft => ({
      ...draft,
      references:
        draft.mode === "reference" && draft.references
          ? fitReferences(draft.references, sets, limit, approved)
          : undefined,
    }),
    sendable: ({ references: pictures }: Draft) => {
      if (pictures === undefined) {
        return true;
      }
      const { picks = noPicks } = pictures;
      return picks.sent.length > 0 && referenceMode(picks, limit) !== "over";
    },
  };
}

export function useGenerationForm(props: DraftProps) {
  const {
    jobs,
    revisionRecord,
    styles,
    projectId,
    generationRecords,
    editLaunch,
    formatLaunch,
    referenceLaunch,
    reuse,
    openMotionJob,
  } = props;
  const queries = useQueryClient();
  const { savedProfile, readFailed, palettes } = useSavedArtDirection(
    styles,
    projectId
  );
  const listKey = jobs.list.queryOptions({ input: { projectId } }).queryKey;
  const start = useMutation(
    jobs.start.mutationOptions({
      networkMode: "always",
      retry: false,
      onSuccess: (job) => {
        if (job.request.motion !== undefined) {
          queries.setQueryData<GenerationJob[]>(listKey, (current = []) =>
            current.some(({ id }) => id === job.id)
              ? current
              : [...current, job]
          );
          openMotionJob?.(job.id);
        }
      },
      onSettled: async () => {
        await queries.invalidateQueries({ queryKey: listKey });
      },
    })
  );
  const referenceSets = useDraftReferences(props);
  const validateDraft = ({ value }: { value: Draft }) =>
    startJobDraftSchema.safeParse(
      jobInput(
        // The set's default pictures are checked when they are known.
        value.references?.picks ? value : { ...value, references: undefined },
        referenceSets.limit
      )
    ).success
      ? undefined
      : "Enter valid generation settings.";
  const form = useForm({
    defaultValues,
    validators: { onMount: validateDraft, onChange: validateDraft },
    onSubmit: async ({ value: saved }) => {
      const value = referenceSets.fit(saved);
      if (
        !referenceSets.sendable(value) ||
        (value.mode === "motion" &&
          value.reskin &&
          !reskinSubmission(value.reskin, referenceSets.limit))
      ) {
        return;
      }
      const input = jobInput(
        value,
        referenceSets.limit,
        revisionSize(generationRecords, value.referenceRevisionId)
      );
      const selection = resolveSelection(
        input,
        savedProfile,
        palettes,
        generationRecords
      );
      if (
        !selection.valid ||
        (needsRevision(value) && selection.revisionId === undefined) ||
        (value.mode === "edit" &&
          (value.editSettingsFor !== value.editRevisionId ||
            !generationRecords.some(
              (entry) =>
                entry.activeRevision === true &&
                entry.approvedRevision?.revisionId === value.editRevisionId
            )))
      ) {
        return;
      }
      if (selection.revisionId !== undefined) {
        const state = queries.getQueryState(
          jobs.referencePreview.queryOptions({
            input: { projectId, revisionId: selection.revisionId },
          }).queryKey
        );
        if (state?.status !== "success" || state.fetchStatus !== "idle") {
          return;
        }
      }
      // An unacknowledged submission keeps its request identity on retry.
      const previous = start.variables;
      const requestId =
        start.isError &&
        previous &&
        JSON.stringify(startJobInputSchema.parse(previous)) ===
          JSON.stringify(
            startJobInputSchema.parse({
              ...input,
              projectId,
              requestId: previous.requestId,
            })
          )
          ? previous.requestId
          : crypto.randomUUID();
      if (value.references) {
        form.setFieldValue("references", value.references);
      }
      await start
        .mutateAsync(
          startJobInputSchema.parse({ ...input, projectId, requestId })
        )
        .catch(() => null);
    },
  });
  const resetStart = start.reset;
  useEffect(() => {
    if (editLaunch) {
      const mode = editLaunch.mode ?? "edit";
      if (
        mode === "edit" &&
        form.getFieldValue("editRevisionId") !== editLaunch.revisionId
      ) {
        form.setFieldValue("editPrompt", "");
      }
      if (mode === "motion") {
        resetStart();
        form.setFieldValue(
          "motion",
          editLaunch.reskin === true ? "custom" : "walk"
        );
        form.setFieldValue("walkPrompt", walkDescription);
        form.setFieldValue("motionPrompt", "");
        form.setFieldValue("motionName", undefined);
        form.setFieldValue("motionFrames", undefined);
        form.setFieldValue("motionPlays", undefined);
        form.setFieldValue("motionStyleProfileId", undefined);
        if (editLaunch.reskin === true) {
          form.setFieldValue("motionPaletteId", undefined);
        }
        form.setFieldValue(
          "reskin",
          editLaunch.reskin === true ? {} : undefined
        );
      }
      if (mode === "reference") {
        form.setFieldValue("references", undefined);
      }
      form.setFieldValue(
        mode === "edit" ? "editRevisionId" : "referenceRevisionId",
        editLaunch.revisionId
      );
      form.setFieldValue("mode", mode);
    }
  }, [editLaunch, form, resetStart]);
  const chooseFormat = (type: "single" | "animation") => {
    form.setFieldValue("reskin", undefined);
    if (type === "single") {
      form.setFieldValue("mode", "text");
      return;
    }
    const only = onlyCharacter(generationRecords);
    if (
      form.getFieldValue("referenceRevisionId") === undefined &&
      only !== undefined
    ) {
      form.setFieldValue("referenceRevisionId", only);
    }
    form.setFieldValue("mode", "motion");
  };
  const launchFormat = useEffectEvent(
    ({ type }: NonNullable<typeof formatLaunch>) => {
      if (
        (form.getFieldValue("mode") === "motion") !==
        (type === "animation")
      ) {
        chooseFormat(type);
      }
    }
  );
  useEffect(() => {
    if (formatLaunch) {
      launchFormat(formatLaunch);
    }
  }, [formatLaunch]);
  useEffect(() => {
    if (referenceLaunch) {
      form.setFieldValue("references", {
        setId: referenceLaunch.referenceSetId,
      });
      form.setFieldValue("mode", "reference");
    }
  }, [form, referenceLaunch]);
  const fillFrom = useEffectEvent(
    ({ job, reasons }: NonNullable<DraftProps["reuse"]>) => {
      const previous = form.state.values;
      const next = draftFromRequest(previous, job.request, reasons);
      const setDraft = (value: Draft) => {
        form.reset(value, { keepDefaultValues: true });
        void form.validate("change");
      };
      setDraft(next);
      const applied = hashKey([next]);
      if ([applied, hashKey([defaultValues])].includes(hashKey([previous]))) {
        return keepUndo;
      }
      const notice = toast("Draft replaced", {
        description: "Nothing was sent.",
        duration: 8000,
        action: {
          label: "Undo",
          onClick: () => {
            // The button stays clickable while a retired notice fades out.
            if (hashKey([form.state.values]) === applied) {
              setDraft(previous);
            }
          },
        },
      });
      // Undo belongs to this replacement only, never to a newer draft.
      const { unsubscribe } = form.store.subscribe(({ values }) => {
        if (hashKey([values]) !== applied) {
          retire();
        }
      });
      const retire = () => {
        unsubscribe();
        toast.dismiss(notice);
      };
      return retire;
    }
  );
  useEffect(() => (reuse ? fillFrom(reuse) : undefined), [reuse]);
  const draft = referenceSets.fit(
    useSelector(form.store, (state) => state.values)
  );
  const editRevisionId =
    draft.mode === "edit" ? draft.editRevisionId : undefined;
  const editResult =
    editRevisionId === undefined
      ? undefined
      : generationRecords.find(
          (entry) => entry.approvedRevision?.revisionId === editRevisionId
        )?.revisionResult;
  const record = useQuery(
    editResult && revisionRecord
      ? revisionRecord.queryOptions({
          input: { projectId, resultId: editResult.resultId },
          networkMode: "always",
          retry: false,
        })
      : { queryKey: ["edit-revision-record"], queryFn: skipToken }
  );
  useEffect(() => {
    if (editResult && record.data && draft.editSettingsFor !== editRevisionId) {
      form.setFieldValue("editDirection", {
        ...defaultDirection,
        settings: revisionOutput(record.data, editResult),
      });
      form.setFieldValue("editSettingsFor", editRevisionId);
    }
  }, [draft.editSettingsFor, editResult, editRevisionId, form, record.data]);
  const editSettingsPending =
    editResult !== undefined && draft.editSettingsFor !== editRevisionId;
  const selection = resolveSelection(
    jobInput(draft, referenceSets.limit),
    savedProfile,
    palettes,
    generationRecords
  );
  return {
    form,
    chooseFormat,
    start,
    draft,
    referenceSets,
    selection,
    savedProfile,
    readFailed,
    palettes,
    editSettingsPending,
    editSettingsError:
      editSettingsPending && (record.isError || revisionRecord === undefined),
    retryEditSettings:
      revisionRecord === undefined ? undefined : record.refetch,
  };
}

export type Form = ReturnType<typeof useGenerationForm>["form"];
export type ComposerSelection = ReturnType<typeof resolveSelection>;

function referenceDetails(
  revision: Project["generationRecords"][number] | undefined,
  names: StyleProfile["referenceNames"] | undefined
) {
  const size = revision?.revisionResult;
  return {
    size,
    name: revision
      ? referenceDisplayName(revision, names)
      : "Approved Revision",
    detail: size && dimensions(size),
  };
}

/** Clip surfaces name the exact Revision, as clip review does. */
function motionReferenceDetail(
  draft: Draft,
  records: Project["generationRecords"],
  revisionId: string
) {
  const clip =
    draft.mode === "motion" ? clipReference(records, revisionId) : null;
  return clip
    ? {
        detail: `${clip.revision} · ${clip.size}`,
        name: clip.name,
      }
    : {};
}

export function useComposerReference(
  { jobs, projectId, generationRecords }: DraftProps,
  draft: Draft,
  selection: ComposerSelection,
  savedProfile: StyleProfile | null,
  editSettingsPending: boolean
) {
  const edit = draft.mode === "edit";
  const revisionId = edit ? draft.editRevisionId : selection.revisionId;
  const revision = generationRecords.find(
    (record) =>
      record.approvedRevision?.revisionId === revisionId &&
      revisionId !== undefined
  );
  const usesExplicitReference = edit || selection.referenceConflict;
  const preview = useQuery(
    jobs.referencePreview.queryOptions({
      input: { projectId, revisionId: revisionId ?? "" },
      enabled:
        revisionId !== undefined &&
        (usesExplicitReference || selection.referenceMatches),
      networkMode: "always",
      retry: false,
    })
  );
  const referenceReady = preview.isSuccess && preview.fetchStatus === "idle";
  const ready =
    !editSettingsPending &&
    selection.valid &&
    (revisionId === undefined
      ? !needsRevision(draft)
      : referenceReady && (!edit || revision?.activeRevision === true));
  if (revisionId === undefined) {
    return { ready };
  }
  const reference: ComposerReference = {
    revisionId,
    ...referenceDetails(revision, savedProfile?.referenceNames),
    ...motionReferenceDetail(draft, generationRecords, revisionId),
    data: referenceReady ? preview.data : undefined,
    inactive: edit && revision?.activeRevision === false,
    unavailable:
      preview.isError ||
      (usesExplicitReference
        ? revision === undefined
        : !selection.referenceMatches),
  };
  return { reference, ready };
}

export function matchesSubmittedDraft(draft: Draft, job: GenerationJob) {
  const sent = motionClipOptions(job.request.motion)?.reskin?.send;
  const input = startJobInputSchema.safeParse({
    ...jobInput(
      draft,
      sent === "character" || sent === "motion" ? 1 : REFERENCE_LIMIT,
      job.request.settings?.targetSize ?? undefined
    ),
    projectId: job.request.projectId,
    requestId: job.request.requestId,
  });
  const submitted = startJobInputSchema.safeParse(job.request);
  return (
    input.success &&
    submitted.success &&
    JSON.stringify(input.data) === JSON.stringify(submitted.data)
  );
}

export function acceptedJob(
  draft: Draft,
  listing: readonly GenerationJob[],
  response?: GenerationJob,
  requestId?: string
) {
  const job =
    listing.find((entry) => entry.request.requestId === requestId) ?? response;
  const matches =
    job !== undefined &&
    (draft.mode === "edit" || draft.mode === "motion"
      ? matchesSubmittedDraft(draft, job)
      : job.request.editRevisionId === undefined &&
        job.request.motion === undefined);
  return matches ? job : undefined;
}
