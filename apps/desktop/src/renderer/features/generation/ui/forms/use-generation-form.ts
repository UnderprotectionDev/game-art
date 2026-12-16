import type {
  GenerationJob,
  GenerationSettings,
  Palette,
  Project,
  StartJob,
  StyleProfile,
} from "@gameartcraft/contracts";
import {
  startJobDraftSchema,
  startJobInputSchema,
} from "@gameartcraft/contracts";
import { useForm, useSelector } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import {
  isProfileReferenceApproved,
  referenceDisplayName,
} from "../../../styles/ui/profile-reference";
import type { ComposerReference } from "../components/generation-reference";
import {
  dimensions,
  pixelArtTargetSize,
} from "../components/generation-settings-fields";

export type Mode = "text" | "reference" | "edit";

export interface DraftProps {
  jobs: Pick<CoreQueryUtils["jobs"], "start" | "list" | "referencePreview">;
  styles: Pick<CoreQueryUtils["styles"], "getStyleProfile" | "listPalettes">;
  projectId: string;
  generationRecords: Project["generationRecords"];
  editLaunch?: { revisionId: string; mode?: "reference" };
}

export const promptLimit = 8192;
export type Draft = Omit<StartJob, "requestId" | "projectId"> & {
  mode: Mode;
  customTarget: boolean;
  customProfileTarget: boolean;
  // The independent settings survive switching a profile on and off.
  profileSettings: GenerationSettings;
};
const defaultSettings: GenerationSettings = {
  artType: "pixelArt",
  targetSize: { ...pixelArtTargetSize },
  grid: "auto",
  transparentBackground: true,
};
const defaultValues: Draft = {
  mode: "text",
  customTarget: false,
  customProfileTarget: false,
  prompt: "",
  candidateCount: 4,
  settings: defaultSettings,
  profileSettings: defaultSettings,
};

function jobInput(draft: Draft) {
  const {
    mode,
    editRevisionId,
    customTarget: _customTarget,
    customProfileTarget: _customProfileTarget,
    profileSettings,
    settings,
    styleProfileId,
    paletteId,
    paletteLock,
    referenceRevisionId,
    ...fields
  } = draft;
  return {
    ...fields,
    ...(mode === "edit" ? { candidateCount: 1, editRevisionId } : {}),
    settings: styleProfileId === undefined ? settings : profileSettings,
    ...(styleProfileId === undefined ? {} : { styleProfileId }),
    ...(paletteId === undefined ? {} : { paletteId }),
    ...(paletteLock === true ? { paletteLock } : {}),
    ...(mode === "reference" && referenceRevisionId !== undefined
      ? { referenceRevisionId }
      : {}),
  };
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
  const referenceConflict =
    Boolean(profile?.reference) && explicitRevisionId !== undefined;
  const paletteConflict =
    Boolean(profile?.paletteId) && input.paletteId !== undefined;
  const paletteId = profile?.paletteId ?? input.paletteId;
  const palette = palettes.find((item) => item.id === paletteId);
  const revisionId = profile?.reference?.revisionId ?? explicitRevisionId;
  const referenceMatches =
    !profile?.reference ||
    isProfileReferenceApproved(profile.reference, records);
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
        ? palettesQuery.data
        : [],
  };
}

export interface ComposerDraftState {
  mode: Mode;
  prompt: string;
  settings: GenerationSettings;
  count: number;
  source?: ComposerReference;
  pending: boolean;
}

export function useGenerationForm({
  jobs,
  styles,
  projectId,
  generationRecords,
  editLaunch,
}: DraftProps) {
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
      onSettled: async () => {
        await queries.invalidateQueries({ queryKey: listKey });
      },
    })
  );
  const validateDraft = ({ value }: { value: Draft }) =>
    startJobDraftSchema.safeParse(jobInput(value)).success
      ? undefined
      : "Enter valid generation settings.";
  const form = useForm({
    defaultValues,
    validators: { onMount: validateDraft, onChange: validateDraft },
    onSubmit: async ({ value }) => {
      const input = jobInput(value);
      const selection = resolveSelection(
        input,
        savedProfile,
        palettes,
        generationRecords
      );
      if (
        !selection.valid ||
        (value.mode !== "text" && selection.revisionId === undefined) ||
        (value.mode === "edit" &&
          !generationRecords.some(
            (entry) =>
              entry.activeRevision === true &&
              entry.approvedRevision?.revisionId === value.editRevisionId
          ))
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
      await start
        .mutateAsync(
          startJobInputSchema.parse({ ...input, projectId, requestId })
        )
        .catch(() => null);
    },
  });
  useEffect(() => {
    if (editLaunch) {
      const mode = editLaunch.mode ?? "edit";
      form.setFieldValue(
        mode === "edit" ? "editRevisionId" : "referenceRevisionId",
        editLaunch.revisionId
      );
      form.setFieldValue("mode", mode);
    }
  }, [editLaunch, form]);
  const draft = useSelector(form.store, (state) => state.values);
  const selection = resolveSelection(
    jobInput(draft),
    savedProfile,
    palettes,
    generationRecords
  );
  return { form, start, draft, selection, savedProfile, readFailed, palettes };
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

export function useComposerReference(
  { jobs, projectId, generationRecords }: DraftProps,
  draft: Draft,
  selection: ComposerSelection,
  savedProfile: StyleProfile | null
) {
  const edit = draft.mode === "edit";
  const revisionId = edit ? draft.editRevisionId : selection.revisionId;
  const revision = generationRecords.find(
    (record) =>
      record.approvedRevision?.revisionId === revisionId &&
      revisionId !== undefined
  );
  const preview = useQuery(
    jobs.referencePreview.queryOptions({
      input: { projectId, revisionId: revisionId ?? "" },
      enabled:
        revisionId !== undefined &&
        (edit || (!selection.referenceConflict && selection.referenceMatches)),
      networkMode: "always",
      retry: false,
    })
  );
  const referenceReady = preview.isSuccess && preview.fetchStatus === "idle";
  const ready =
    selection.valid &&
    (revisionId === undefined
      ? draft.mode === "text"
      : referenceReady && (!edit || revision?.activeRevision === true));
  if (revisionId === undefined) {
    return { ready };
  }
  const reference: ComposerReference = {
    revisionId,
    ...referenceDetails(revision, savedProfile?.referenceNames),
    data: referenceReady ? preview.data : undefined,
    inactive: edit && revision?.activeRevision === false,
    unavailable:
      preview.isError ||
      (edit ? revision === undefined : !selection.referenceMatches),
  };
  return { reference, ready };
}

export function matchesSubmittedDraft(draft: Draft, job: GenerationJob) {
  const input = startJobInputSchema.safeParse({
    ...jobInput(draft),
    projectId: job.request.projectId,
    requestId: job.request.requestId,
  });
  return (
    input.success &&
    JSON.stringify(input.data) ===
      JSON.stringify(startJobInputSchema.parse(job.request))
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
    (draft.mode === "edit"
      ? matchesSubmittedDraft(draft, job)
      : job.request.editRevisionId === undefined);
  return matches ? job : undefined;
}
