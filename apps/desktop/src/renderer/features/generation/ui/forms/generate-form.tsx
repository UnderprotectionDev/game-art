import type {
  GenerationSettings,
  Palette,
  Project,
  StartJob,
  StyleProfile,
} from "@gameartcraft/contracts";
import {
  jobErrorSchema,
  jobErrors,
  startJobInputSchema,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Checkbox } from "@gameartcraft/ui/components/checkbox";
import { Field, FieldLabel } from "@gameartcraft/ui/components/field";
import { Input } from "@gameartcraft/ui/components/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";
import { Swatches } from "@gameartcraft/ui/components/swatches";
import { Textarea } from "@gameartcraft/ui/components/textarea";
import { ORPCError } from "@orpc/client";
import { useForm, useSelector } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../../ipc/client";
import {
  isProfileReferenceApproved,
  referenceDisplayName,
} from "../../../styles/ui/profile-reference";
import {
  GenerationSettingsFields,
  pixelArtTargetSize,
} from "../components/generation-settings-fields";

type JobsQueryUtils = CoreQueryUtils["jobs"];

const inputSchema = startJobInputSchema.omit({
  requestId: true,
  projectId: true,
});

type Draft = Omit<StartJob, "requestId" | "projectId"> & {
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
  prompt: "",
  candidateCount: 4,
  settings: defaultSettings,
  profileSettings: defaultSettings,
};

function jobInput(draft: Draft) {
  const {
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
    settings: styleProfileId === undefined ? settings : profileSettings,
    ...(styleProfileId === undefined ? {} : { styleProfileId }),
    ...(paletteId === undefined ? {} : { paletteId }),
    ...(paletteLock === true ? { paletteLock } : {}),
    ...(referenceRevisionId === undefined ? {} : { referenceRevisionId }),
  };
}

function validateDraft({ value }: { value: Draft }) {
  return inputSchema.safeParse(jobInput(value)).success
    ? undefined
    : "Enter valid generation settings.";
}

function ReferencePreview({
  unavailable,
  data,
  name,
  detail,
  fromProfile,
}: {
  unavailable: boolean;
  data: string | undefined;
  name: string;
  detail?: string;
  fromProfile: boolean;
}) {
  if (unavailable) {
    return (
      <p role="alert">
        {fromProfile
          ? "The profile reference is unavailable. Choose a valid reference in Art Direction or set Style Profile to Off."
          : "The approved Revision is unavailable. Select another reference or remove it."}
      </p>
    );
  }
  return data === undefined ? (
    <output>Loading Reference…</output>
  ) : (
    <div className="rounded-card bg-workbench-preview shadow-recessed flex items-center gap-3 p-2">
      <img
        className="size-20 shrink-0 object-contain [image-rendering:pixelated]"
        src={data}
        alt="Selected approved Revision"
      />
      <div className="min-w-0">
        <p className="text-data font-semibold wrap-break-word">{name}</p>
        <p className="text-caption text-workbench-muted-text">
          {fromProfile ? "From the Style Profile" : "Selected for this job"}
        </p>
        {detail !== undefined && (
          <p className="text-caption text-workbench-muted-text">{detail}</p>
        )}
      </div>
    </div>
  );
}

function JobReferencePicker({
  records,
  names,
  profileReference,
  disabled,
  value,
  onSelect,
  onBlur,
}: {
  records: Project["generationRecords"];
  names?: StyleProfile["referenceNames"];
  profileReference: boolean;
  disabled: boolean;
  value?: string;
  onSelect: (id: string | undefined) => void;
  onBlur: () => void;
}) {
  if (
    value === undefined &&
    (profileReference ||
      !records.some((record) => record.approvedRevision !== undefined))
  ) {
    return null;
  }
  return (
    <Field>
      <FieldLabel htmlFor="generation-reference">
        Approved Revision Reference (optional)
      </FieldLabel>
      <NativeSelect
        id="generation-reference"
        value={value ?? ""}
        onChange={(event) => {
          onSelect(event.target.value || undefined);
        }}
        onBlur={onBlur}
        disabled={disabled}
      >
        <NativeSelectOption value="">
          {profileReference ? "Use profile reference" : "No reference"}
        </NativeSelectOption>
        {records.map(
          (record) =>
            record.approvedRevision && (
              <NativeSelectOption
                key={record.resultId}
                value={record.approvedRevision.revisionId}
              >
                {referenceDisplayName(record, names)}
              </NativeSelectOption>
            )
        )}
      </NativeSelect>
      {value !== undefined && !profileReference && (
        <p className="text-caption text-workbench-muted-text">
          Generate an independent Variant for separate approval.
        </p>
      )}
    </Field>
  );
}

function resolveSelection(
  input: Omit<StartJob, "requestId" | "projectId">,
  savedProfile: StyleProfile | null,
  palettes: Palette[],
  records: Project["generationRecords"]
) {
  const profile =
    input.styleProfileId === savedProfile?.id ? savedProfile : null;
  const referenceConflict =
    Boolean(profile?.reference) && input.referenceRevisionId !== undefined;
  const paletteConflict =
    Boolean(profile?.paletteId) && input.paletteId !== undefined;
  const paletteId = profile?.paletteId ?? input.paletteId;
  const palette = palettes.find((item) => item.id === paletteId);
  const revisionId =
    profile?.reference?.revisionId ?? input.referenceRevisionId;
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

type Selection = ReturnType<typeof resolveSelection>;

function ProfileSummary({
  selection,
  readFailed,
}: {
  selection: Selection;
  readFailed: boolean;
}) {
  const { profile, profileUnavailable } = selection;
  if (profileUnavailable) {
    return (
      <p role="alert">
        Selected Style Profile unavailable. Choose Off or a saved profile.
      </p>
    );
  }
  if (readFailed) {
    return (
      <p role="alert">
        Saved Style Profile unavailable. Off is still available.
      </p>
    );
  }
  if (profile === null) {
    return null;
  }
  return (
    <div className="space-y-1">
      <p className="wrap-break-word whitespace-pre-wrap">
        {profile.rules || "No written profile rules."}
      </p>
      <p>
        {profile.artType === "pixelArt" ? "Pixel art" : "HD"} ·{" "}
        {profile.paletteLock
          ? "Profile Palette Lock on"
          : "Profile Palette Lock off"}
      </p>
    </div>
  );
}

function EffectiveReference({
  selection,
  data,
  failed,
  records,
  names,
}: {
  selection: Selection;
  data: string | undefined;
  failed: boolean;
  records: Project["generationRecords"];
  names?: StyleProfile["referenceNames"];
}) {
  if (selection.referenceConflict) {
    return (
      <p role="alert">
        Choose one Reference. Select Use profile reference, or turn Style
        Profile Off to use the independent reference.
      </p>
    );
  }
  if (selection.revisionId === undefined) {
    return null;
  }
  const reference = records.find(
    (record) => record.approvedRevision?.revisionId === selection.revisionId
  );
  return (
    <section className="space-y-1" aria-label="Reference for this job">
      <h4 className="text-data font-semibold">Reference for this job</h4>
      <ReferencePreview
        unavailable={failed || !selection.referenceMatches}
        data={data}
        name={
          reference
            ? referenceDisplayName(reference, names)
            : "Approved Revision"
        }
        detail={
          reference?.revisionResult &&
          `R ${selection.revisionId.slice(0, 4)} · ${reference.revisionResult.width} × ${reference.revisionResult.height}`
        }
        fromProfile={Boolean(selection.profile?.reference)}
      />
    </section>
  );
}

function EffectivePalette({ selection }: { selection: Selection }) {
  if (selection.paletteConflict) {
    return (
      <p role="alert">
        Choose one Palette: remove the independent Palette to use the profile
        Palette, or turn the Style Profile Off.
      </p>
    );
  }
  if (selection.paletteUnavailable) {
    return <p role="alert">Selected Palette unavailable.</p>;
  }
  if (selection.palette === undefined) {
    return null;
  }
  return (
    <div className="space-y-1">
      <p>
        {(selection.profile?.paletteId ?? null) === null
          ? "Palette"
          : "Profile Palette"}
        : {selection.palette.name} ·{" "}
        {selection.paletteLock ? "Locked locally" : "Color guidance only"}
      </p>
      <Swatches
        colors={selection.palette.colors}
        label="Generation palette colors"
      />
    </div>
  );
}

function settingsForProfile(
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

export function GenerateForm({
  jobs,
  styles,
  projectId,
  canGenerate,
  generationRecords,
}: {
  jobs: JobsQueryUtils;
  styles: Pick<CoreQueryUtils["styles"], "getStyleProfile" | "listPalettes">;
  projectId: string;
  canGenerate: boolean;
  generationRecords: Project["generationRecords"];
}) {
  const queries = useQueryClient();
  const { savedProfile, readFailed, palettes } = useSavedArtDirection(
    styles,
    projectId
  );

  const start = useMutation(
    jobs.start.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await queries.invalidateQueries({
          queryKey: jobs.list.queryOptions({ input: { projectId } }).queryKey,
        });
      },
    })
  );
  const form = useForm({
    defaultValues,
    validators: { onMount: validateDraft, onChange: validateDraft },
    onSubmit: ({ value }) => {
      const input = inputSchema.parse(jobInput(value));
      const selection = resolveSelection(
        input,
        savedProfile,
        palettes,
        generationRecords
      );
      if (!selection.valid) {
        return;
      }
      const referenceRevisionId = selection.revisionId;
      // Validate the exact selection again after form validation, which may yield.
      if (referenceRevisionId !== undefined) {
        const state = queries.getQueryState(
          jobs.referencePreview.queryOptions({
            input: { projectId, revisionId: referenceRevisionId },
          }).queryKey
        );
        if (state?.status !== "success" || state.fetchStatus !== "idle") {
          return;
        }
      }
      // A retry of an unacknowledged transport request keeps its request ID.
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
      start.mutate({ ...input, projectId, requestId });
    },
  });
  const draft = useSelector(form.store, (state) => state.values);
  const selection = resolveSelection(
    jobInput(draft),
    savedProfile,
    palettes,
    generationRecords
  );
  const { profile, revisionId } = selection;
  const profilePalette = profile?.paletteId ?? null;
  const preview = useQuery(
    jobs.referencePreview.queryOptions({
      input: { projectId, revisionId: revisionId ?? "" },
      enabled:
        revisionId !== undefined &&
        !selection.referenceConflict &&
        selection.referenceMatches,
      networkMode: "always",
      retry: false,
    })
  );
  const referenceReady =
    revisionId === undefined ||
    (preview.isSuccess && preview.fetchStatus === "idle");
  const directionReady = selection.valid && referenceReady;
  const disabled = !canGenerate || start.isPending;
  const code = jobErrorSchema.safeParse(
    start.error instanceof ORPCError ? start.error.code : undefined
  );
  return (
    <form
      className="@container flex min-w-0 flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (canGenerate && !start.isPending && directionReady) {
          void form.handleSubmit();
        }
      }}
    >
      <form.Field name="prompt">
        {(field) => (
          <Field>
            <FieldLabel htmlFor="generation-prompt">Prompt</FieldLabel>
            <Textarea
              id="generation-prompt"
              placeholder="Describe the subject, pose, style or details…"
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => {
                field.handleChange(event.target.value);
              }}
              maxLength={8192}
              disabled={!canGenerate || start.isPending}
            />
          </Field>
        )}
      </form.Field>
      <form.Field name="styleProfileId">
        {(field) => (
          <Field>
            <FieldLabel htmlFor="generation-style-profile">
              Style Profile for this job
            </FieldLabel>
            <NativeSelect
              id="generation-style-profile"
              value={field.state.value ?? ""}
              onChange={(event) => {
                const id = event.target.value || undefined;
                if (id !== undefined && savedProfile?.id === id) {
                  const { settings } = form.state.values;
                  form.setFieldValue(
                    "profileSettings",
                    settingsForProfile(settings, savedProfile.artType)
                  );
                }
                field.handleChange(id);
              }}
              disabled={disabled}
            >
              <NativeSelectOption value="">Off</NativeSelectOption>
              {savedProfile && (
                <NativeSelectOption value={savedProfile.id}>
                  {savedProfile.name}
                </NativeSelectOption>
              )}
            </NativeSelect>
            <ProfileSummary selection={selection} readFailed={readFailed} />
            {!savedProfile && !readFailed && (
              <p className="text-caption text-workbench-muted-text">
                Create a reusable profile in Art Direction. Off uses only this
                job&apos;s settings.
              </p>
            )}
          </Field>
        )}
      </form.Field>
      <form.Field name="referenceRevisionId">
        {(field) => (
          <JobReferencePicker
            records={generationRecords}
            names={savedProfile?.referenceNames}
            profileReference={Boolean(profile?.reference)}
            disabled={disabled}
            value={field.state.value}
            onSelect={field.handleChange}
            onBlur={field.handleBlur}
          />
        )}
      </form.Field>
      <EffectiveReference
        selection={selection}
        failed={preview.isError}
        data={referenceReady ? preview.data : undefined}
        records={generationRecords}
        names={savedProfile?.referenceNames}
      />
      {(profilePalette === null || selection.paletteConflict) && (
        <form.Field name="paletteId">
          {(field) => (
            <Field>
              <FieldLabel htmlFor="generation-palette">
                Independent Palette (optional)
              </FieldLabel>
              <NativeSelect
                id="generation-palette"
                value={field.state.value ?? ""}
                disabled={disabled}
                onChange={(event) => {
                  const id = event.target.value || undefined;
                  if (id === undefined) {
                    form.setFieldValue("paletteLock", undefined);
                  }
                  field.handleChange(id);
                }}
              >
                <NativeSelectOption value="">
                  {profilePalette === null
                    ? "No palette"
                    : "Use profile palette"}
                </NativeSelectOption>
                {palettes.map((palette) => (
                  <NativeSelectOption key={palette.id} value={palette.id}>
                    {palette.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            </Field>
          )}
        </form.Field>
      )}
      {draft.paletteId !== undefined && (
        <form.Field name="paletteLock">
          {(field) => (
            <Field orientation="horizontal">
              <Checkbox
                id="generation-palette-lock"
                checked={field.state.value ?? false}
                disabled={disabled}
                onCheckedChange={(checked) => {
                  field.handleChange(checked);
                }}
              />
              <FieldLabel htmlFor="generation-palette-lock">
                Independent Palette Lock
              </FieldLabel>
            </Field>
          )}
        </form.Field>
      )}
      <EffectivePalette selection={selection} />
      <form.Field
        key={profile ? "profileSettings" : "settings"}
        name={profile ? "profileSettings" : "settings"}
      >
        {(field) => (
          <GenerationSettingsFields
            settings={field.state.value}
            onChange={field.handleChange}
            disabled={disabled}
            fixedArtType={Boolean(profile)}
          />
        )}
      </form.Field>
      <form.Field name="candidateCount">
        {(field) => (
          <Field>
            <FieldLabel htmlFor="candidate-count">
              Candidate count (1–4)
            </FieldLabel>
            <Input
              id="candidate-count"
              type="number"
              min={1}
              max={4}
              step={1}
              value={field.state.value}
              onBlur={field.handleBlur}
              onChange={(event) => {
                field.handleChange(event.target.valueAsNumber);
              }}
              disabled={!canGenerate || start.isPending}
            />
            <p className="text-caption text-workbench-muted-text">
              Each candidate uses a separate generation turn.
            </p>
          </Field>
        )}
      </form.Field>
      {start.isError && (
        <p role="alert">
          {code.success
            ? jobErrors[code.data].message
            : "Could not confirm the generation request. Retry."}
        </p>
      )}
      <form.Subscribe selector={(state) => state.canSubmit}>
        {(canSubmit) => (
          <Button
            type="submit"
            disabled={
              !canSubmit || !canGenerate || start.isPending || !directionReady
            }
          >
            {start.isPending ? "Starting generation…" : "Generate candidates"}
          </Button>
        )}
      </form.Subscribe>
    </form>
  );
}
