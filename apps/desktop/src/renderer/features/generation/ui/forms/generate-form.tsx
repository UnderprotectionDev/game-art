import type {
  GenerationJob,
  Palette,
  Project,
  StyleProfile,
} from "@gameartcraft/contracts";
import {
  trimUnicodeWhitespace,
  jobErrorSchema,
  jobErrors,
  motionSettings,
  PROMPT_MAX_UTF16_UNITS as promptLimit,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@gameartcraft/ui/components/dropdown-menu";
import { Field, FieldLabel } from "@gameartcraft/ui/components/field";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";
import { Switch } from "@gameartcraft/ui/components/switch";
import { Textarea } from "@gameartcraft/ui/components/textarea";
import { ORPCError } from "@orpc/client";
import { ChevronDown } from "lucide-react";
import { useId, useState } from "react";
import type { ReactNode } from "react";

import type { JobOpenRequest } from "../../../jobs/ui/job-view-model";
import {
  GenerationCapabilities,
  sessionMessages,
} from "../components/generation-capabilities";
import { ReferenceField } from "../components/generation-reference";
import type { ComposerReference } from "../components/generation-reference";
import {
  CandidateCount,
  ComposerRow,
  ComposerSegments,
  dimensions,
  GenerationSettingsFields,
} from "../components/generation-settings-fields";
import type { generationAvailability } from "../generation-availability";
import {
  acceptedJob,
  changedSince,
  directionField,
  draftMotionPrompt,
  matchesSubmittedDraft,
  settingsForProfile,
  useComposerReference,
  useGenerationForm,
} from "./use-generation-form";
import type {
  ComposerDraftState,
  ComposerSelection,
  Draft,
  DraftProps,
  Form,
  Mode,
} from "./use-generation-form";

const modes = [
  { value: "text", label: "Text only" },
  { value: "reference", label: "From reference" },
  { value: "edit", label: "AI edit" },
  { value: "motion", label: "Motion" },
] as const satisfies readonly { value: Mode; label: string }[];
const motionOptions = [
  { value: "walk", label: "Walk" },
  { value: "custom", label: "Custom motion" },
] as const;
interface ComposerProps extends DraftProps {
  canGenerate: boolean;
  availability: ReturnType<typeof generationAvailability>;
  listing: readonly GenerationJob[];
  openJob: (jobId: string, mode?: JobOpenRequest["mode"]) => void;
  openConnection?: () => void;
  renderStage: (
    state: ComposerDraftState,
    accepted?: GenerationJob
  ) => ReactNode;
  usageError: boolean;
  journalUnavailable: boolean;
}

function submitLabel(
  disabled: boolean,
  accepted: boolean,
  count: number,
  mode: Mode
) {
  if (disabled) {
    return "Starting generation…";
  }
  if (accepted) {
    return "Generate again";
  }
  if (mode === "motion") {
    return "Generate clip";
  }
  if (mode === "edit") {
    return "Generate 1 edit";
  }
  const action = count === 1 ? "candidate" : "candidates";
  return `Generate ${count > 0 ? `${count} ` : ""}${action}`;
}

const shortSessionMessages = {
  disabled: "Codex is off.",
  offline: "Offline.",
  notVerified: "Codex is not ready.",
  unavailable: "Image tool unavailable.",
} as const;

function submitHint(
  availability: ComposerProps["availability"],
  usageError: boolean,
  canGenerate: boolean,
  verifying: boolean,
  journalUnavailable: boolean,
  missing: string | null,
  openConnection?: () => void
) {
  // Fixing the connection would not turn generation back on.
  if (journalUnavailable) {
    return "Generation is off: the job journal can't be read. Draft kept.";
  }
  if (availability === "checking") {
    return `${sessionMessages.checking} Draft kept.`;
  }
  if (
    availability === "disabled" ||
    availability === "offline" ||
    availability === "notVerified" ||
    availability === "unavailable"
  ) {
    if (openConnection === undefined) {
      return sessionMessages[availability];
    }
    // The stage header carries the full reason and the Recheck action.
    return `${shortSessionMessages[availability]} Draft kept.`;
  }
  if (usageError) {
    return "Could not check submission status.";
  }
  if (!canGenerate) {
    return "Submission paused. Check the usage status.";
  }
  if (verifying) {
    return "Waiting for the first job to verify the image tool.";
  }
  if (missing !== null) {
    return missing;
  }
  if (availability === "firstGeneration") {
    return sessionMessages.firstGeneration;
  }
  return "Runs in the background. Results wait in Jobs › Review.";
}

/** The first thing the draft still needs before Generate turns on. */
function missingInput(
  draft: Draft,
  prompt: string,
  referenceConflict: boolean,
  hasReference: boolean
) {
  if (referenceConflict) {
    return "Choose which reference to use.";
  }
  if (draft.mode !== "text" && !hasReference) {
    return draft.mode === "edit"
      ? "Choose a Revision to edit."
      : "Choose a reference image.";
  }
  if (prompt === "") {
    if (draft.mode === "motion") {
      return "Describe the motion to turn on Generate.";
    }
    return draft.mode === "edit"
      ? "Describe the change to turn on Generate."
      : "Write a prompt to turn on Generate.";
  }
  return null;
}

function SubmitError({ error }: { error: unknown }) {
  if (error === null) {
    return null;
  }
  const code = jobErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return (
    <p role="alert">
      {code.success
        ? jobErrors[code.data].message
        : "Could not confirm the generation request. Check Jobs or retry the same draft."}
    </p>
  );
}

function SubmitSummary({
  job,
  count,
  openJob,
  children,
}: {
  job?: GenerationJob;
  count: number;
  openJob: (jobId: string) => void;
  children: ReactNode;
}) {
  if (job) {
    return (
      <>
        <output className="composer-accepted">
          Job accepted · {job.slots.length}{" "}
          {job.slots.length === 1 ? "request" : "requests"}
        </output>
        <Button
          type="button"
          variant="ghost"
          className="composer-link"
          onClick={() => {
            openJob(job.id);
          }}
        >
          View job
        </Button>
      </>
    );
  }
  const requests = count === 1 ? "1 request" : `${count} separate requests`;
  return (
    <>
      <strong>{count === 0 ? "Enter 1–4 candidates" : requests}</strong>
      {children}
    </>
  );
}

function intentCopy(mode: Mode) {
  if (mode === "motion") {
    return "Generate a clip candidate from an approved Revision.";
  }
  if (mode === "edit") {
    return "AI can change the entire image. Review the Candidate before approving it as a new Revision of the same Asset.";
  }
  if (mode === "reference") {
    return "Generate an independent Variant for separate approval. The reference stays unchanged.";
  }
  return "Makes a new Asset candidate. Your approved Assets stay as they are.";
}

function ComposerIntent({
  form,
  draft,
  listing,
  selection,
  savedProfile,
  records,
  reference,
  disabled,
  pinnedEditRevisionId,
  onModeChange,
}: {
  form: Form;
  draft: Draft;
  listing: readonly GenerationJob[];
  selection: ComposerSelection;
  savedProfile: StyleProfile | null;
  records: Project["generationRecords"];
  reference?: ComposerReference;
  disabled: boolean;
  pinnedEditRevisionId?: string;
  onModeChange: () => void;
}) {
  const edit = draft.mode === "edit";
  const heading =
    edit && reference
      ? `Edit ${reference.name} · ${reference.revisionId.slice(0, 8)}`
      : "Generate";
  const sameIntent = listing.filter(
    (job) => (job.request.editRevisionId !== undefined) === edit
  );
  const prompts = [
    ...new Set(sameIntent.map((job) => job.request.prompt)),
  ].slice(0, 8);
  const profileReference = selection.profile?.reference?.revisionId;
  const options =
    draft.mode === "text" && profileReference !== undefined
      ? [
          { value: "text", label: "Text + profile reference" },
          modes[1],
          ...modes.slice(2),
        ]
      : modes;
  return (
    <section className="composer-section composer-intent">
      <div className="composer-section-heading">
        <h2>{heading}</h2>
        {draft.mode !== "motion" && prompts.length > 0 && (
          <DropdownMenu>
            <DropdownMenuTrigger
              render={
                <Button
                  type="button"
                  variant="ghost"
                  className="composer-link"
                  disabled={disabled}
                />
              }
            >
              Recent prompts <ChevronDown size={12} />
            </DropdownMenuTrigger>
            <DropdownMenuContent
              align="end"
              className="composer-recent-prompts"
            >
              {prompts.map((recent) => (
                <DropdownMenuItem
                  key={recent}
                  onClick={() => {
                    form.setFieldValue(edit ? "editPrompt" : "prompt", recent);
                  }}
                >
                  {recent}
                </DropdownMenuItem>
              ))}
            </DropdownMenuContent>
          </DropdownMenu>
        )}
      </div>
      <h3>Start from</h3>
      <ComposerSegments
        label="Start from"
        className="composer-modes"
        options={options}
        value={draft.mode}
        disabled={disabled}
        onChange={(value) => {
          const mode = modes.find((option) => option.value === value);
          if (mode) {
            form.setFieldValue("mode", mode.value);
            onModeChange();
          }
        }}
      />
      <p className="composer-intent-copy">{intentCopy(draft.mode)}</p>
      {(draft.mode !== "text" || Boolean(selection.profile?.reference)) && (
        <form.Field
          key={edit ? "editRevisionId" : "referenceRevisionId"}
          name={edit ? "editRevisionId" : "referenceRevisionId"}
        >
          {(field) => (
            <ReferenceField
              records={records}
              names={savedProfile?.referenceNames}
              profileRevisionId={
                edit ? undefined : selection.profile?.reference?.revisionId
              }
              disabled={disabled}
              value={
                !edit && draft.mode === "text" ? undefined : field.state.value
              }
              onSelect={(id) => {
                if (id !== undefined && draft.mode === "text") {
                  form.setFieldValue("mode", "reference");
                }
                field.handleChange(id);
              }}
              onBlur={field.handleBlur}
              reference={reference}
              required={draft.mode === "motion"}
              edit={edit}
              pinned={edit && pinnedEditRevisionId !== undefined}
            />
          )}
        </form.Field>
      )}
      {selection.referenceConflict && (
        <p role="alert">
          {edit
            ? "Turn the Style Profile Off to send only the approved Source Revision."
            : "Choose one Reference. Select the Profile option in the reference list, or turn Style Profile Off."}
        </p>
      )}
    </section>
  );
}

function ComposerPrompt({
  form,
  changePrompt,
  edit,
  motion = false,
  disabled,
}: {
  form: Form;
  changePrompt: boolean;
  edit: boolean;
  motion?: boolean;
  disabled: boolean;
}) {
  let name: "prompt" | "editPrompt" | "motionPrompt" = edit
    ? "editPrompt"
    : "prompt";
  let label = changePrompt ? "What should change?" : "Describe it";
  let placeholder = changePrompt
    ? "Describe the change you want…"
    : "Describe the asset you want…";
  if (motion) {
    name = "motionPrompt";
    label = "Describe the motion";
    placeholder = "Describe the pose changes through the loop…";
  }
  return (
    <section className="composer-section">
      <form.Field name={name}>
        {(field) => {
          const invalid =
            field.state.meta.isTouched &&
            field.state.value.length > 0 &&
            trimUnicodeWhitespace(field.state.value) === "";
          return (
            <Field className="composer-prompt-field">
              <FieldLabel htmlFor="generation-prompt">{label}</FieldLabel>
              <div className="composer-prompt" data-invalid={invalid}>
                <Textarea
                  id="generation-prompt"
                  aria-label={motion ? "Motion description" : "Prompt"}
                  aria-invalid={invalid}
                  aria-describedby={
                    invalid ? "generation-prompt-error" : undefined
                  }
                  placeholder={placeholder}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(event) => {
                    field.handleChange(event.target.value);
                  }}
                  maxLength={promptLimit}
                  disabled={disabled}
                />
                <span data-full={field.state.value.length >= promptLimit}>
                  {field.state.value.length >= promptLimit
                    ? `Limit reached · ${promptLimit} / ${promptLimit}`
                    : `${field.state.value.length} / ${promptLimit}`}
                </span>
              </div>
              {invalid && (
                <p id="generation-prompt-error" role="alert">
                  Describe what to make. A few words is enough.
                </p>
              )}
            </Field>
          );
        }}
      </form.Field>
    </section>
  );
}

function MotionFields({
  form,
  draft,
  palettes,
  disabled,
}: {
  form: Form;
  draft: Draft;
  palettes: Palette[];
  disabled: boolean;
}) {
  return (
    <>
      <section className="composer-section">
        <h3>Motion</h3>
        <form.Field name="motion">
          {(field) => (
            <ComposerSegments
              label="Motion"
              options={motionOptions}
              value={field.state.value}
              disabled={disabled}
              onChange={(value) => {
                if (value === "walk" || value === "custom") {
                  field.handleChange(value);
                }
              }}
            />
          )}
        </form.Field>
      </section>
      {draft.motion === "custom" && (
        <ComposerPrompt
          form={form}
          changePrompt
          edit={false}
          motion
          disabled={disabled}
        />
      )}
      <section className="composer-section">
        <h3>Output</h3>
        <p>64 × 64 px per pose · Transparent · One sheet</p>
        <ComposerRow label={<label htmlFor="motion-palette">Palette</label>}>
          <form.Field name="motionPaletteId">
            {(field) => (
              <NativeSelect
                id="motion-palette"
                value={field.state.value ?? ""}
                disabled={disabled}
                onChange={(event) => {
                  field.handleChange(event.target.value || undefined);
                }}
              >
                <NativeSelectOption value="">
                  Use approved Revision colors
                </NativeSelectOption>
                {field.state.value !== undefined &&
                  !palettes.some(({ id }) => id === field.state.value) && (
                    <NativeSelectOption value={field.state.value}>
                      Unavailable palette
                    </NativeSelectOption>
                  )}
                {palettes.map((palette) => (
                  <NativeSelectOption key={palette.id} value={palette.id}>
                    {palette.name}
                  </NativeSelectOption>
                ))}
              </NativeSelect>
            )}
          </form.Field>
        </ComposerRow>
      </section>
    </>
  );
}

function paletteOnArtTypeChange(
  from: Draft["direction"]["settings"]["artType"],
  to: Draft["direction"]["settings"]["artType"]
) {
  return from === "pixelArt" && to === "hd"
    ? { paletteId: undefined, paletteLock: undefined }
    : {};
}

function ComposerOutput({
  form,
  draft,
  profile,
  disabled,
  editSettingsPending,
  editSettingsError,
  retryEditSettings,
}: {
  form: Form;
  draft: Draft;
  profile: StyleProfile | null;
  disabled: boolean;
  editSettingsPending: boolean;
  editSettingsError: boolean;
  retryEditSettings?: () => Promise<unknown>;
}) {
  const settingsField = profile ? "profileSettings" : "settings";
  const customField = profile ? "customProfileTarget" : "customTarget";
  const direction = directionField(draft.mode);
  const settings = draft[direction][settingsField];
  const count = draft.candidateCount;
  return (
    <section className="composer-section">
      <h3>Output</h3>
      {editSettingsPending &&
        (editSettingsError ? (
          <div>
            <p role="alert">Could not read the Source Revision settings.</p>
            {retryEditSettings && (
              <Button
                type="button"
                variant="ghost"
                onClick={() => {
                  void retryEditSettings();
                }}
              >
                Retry loading settings
              </Button>
            )}
          </div>
        ) : (
          <output>Reading Source Revision settings…</output>
        ))}
      <GenerationSettingsFields
        settings={settings}
        onChange={(value) => {
          form.setFieldValue(direction, (previous) => ({
            ...previous,
            ...paletteOnArtTypeChange(settings.artType, value.artType),
            [settingsField]: value,
          }));
        }}
        disabled={disabled}
        fixedArtType={Boolean(profile)}
        custom={draft[direction][customField]}
        onCustomChange={(value) => {
          form.setFieldValue(`${direction}.${customField}`, value);
        }}
      />
      {draft.mode !== "edit" && (
        <form.Field name="candidateCount">
          {(field) => (
            <CandidateCount
              count={count}
              onChange={field.handleChange}
              onBlur={field.handleBlur}
              disabled={disabled}
            />
          )}
        </form.Field>
      )}
    </section>
  );
}

function ComposerPalette({
  form,
  draft,
  selection,
  palettes,
  disabled,
}: {
  form: Form;
  draft: Draft;
  selection: ComposerSelection;
  palettes: Palette[];
  disabled: boolean;
}) {
  const profilePalette = selection.profile?.paletteId ?? null;
  const direction = directionField(draft.mode);
  const values = draft[direction];
  const settings = selection.profile ? values.profileSettings : values.settings;
  const missingOption =
    values.paletteId !== undefined &&
    !palettes.some(({ id }) => id === values.paletteId);
  return (
    <>
      {(palettes.length > 0 || values.paletteId !== undefined) &&
        (profilePalette === null || selection.paletteConflict) && (
          <ComposerRow
            label={<label htmlFor="generation-palette">Palette</label>}
          >
            <NativeSelect
              id="generation-palette"
              aria-label="Independent Palette (optional)"
              value={values.paletteId ?? ""}
              disabled={disabled}
              onChange={(event) => {
                const id = event.target.value || undefined;
                if (id === undefined) {
                  form.setFieldValue(`${direction}.paletteLock`, undefined);
                }
                form.setFieldValue(`${direction}.paletteId`, id);
              }}
            >
              <NativeSelectOption value="">
                {profilePalette === null ? "No palette" : "Use profile palette"}
              </NativeSelectOption>
              {missingOption && (
                <NativeSelectOption value={values.paletteId}>
                  Unavailable palette
                </NativeSelectOption>
              )}
              {palettes.map((palette) => (
                <NativeSelectOption key={palette.id} value={palette.id}>
                  {palette.name}
                </NativeSelectOption>
              ))}
            </NativeSelect>
          </ComposerRow>
        )}
      <ComposerRow
        label={<label htmlFor="generation-palette-lock">Palette Lock</label>}
      >
        <div className="composer-palette">
          {selection.palette && (
            <span aria-hidden="true" className="composer-swatches">
              {selection.palette.colors.map((color) => (
                <i key={color} style={{ backgroundColor: color }} />
              ))}
            </span>
          )}
          <span>
            {selection.palette?.name ??
              (settings.artType === "hd" ? "Off for HD" : "Off")}
          </span>
          <Switch
            id="generation-palette-lock"
            aria-label={
              profilePalette === null
                ? "Independent Palette Lock"
                : "Profile Palette Lock"
            }
            checked={selection.paletteLock}
            disabled={
              disabled ||
              profilePalette !== null ||
              selection.palette === undefined
            }
            onCheckedChange={(checked) => {
              form.setFieldValue(`${direction}.paletteLock`, checked);
            }}
          />
        </div>
      </ComposerRow>
    </>
  );
}

function ComposerDirection({
  form,
  draft,
  selection,
  savedProfile,
  palettes,
  readFailed,
  disabled,
}: {
  form: Form;
  draft: Draft;
  selection: ComposerSelection;
  savedProfile: StyleProfile | null;
  palettes: Palette[];
  readFailed: boolean;
  disabled: boolean;
}) {
  const { profile } = selection;
  const direction = directionField(draft.mode);
  const values = draft[direction];
  const settings = profile ? values.profileSettings : values.settings;
  return (
    <section className="composer-section composer-direction">
      <h3>Art direction</h3>
      <ComposerRow
        label={<label htmlFor="generation-style-profile">Style Profile</label>}
      >
        <NativeSelect
          id="generation-style-profile"
          aria-label="Style Profile for this job"
          value={values.styleProfileId ?? ""}
          onChange={(event) => {
            const id = event.target.value || undefined;
            const nextProfile = id === savedProfile?.id ? savedProfile : null;
            form.setFieldValue(direction, (previous) => ({
              ...previous,
              ...paletteOnArtTypeChange(
                settings.artType,
                nextProfile?.artType ?? values.settings.artType
              ),
              ...(nextProfile && {
                profileSettings: settingsForProfile(
                  values.settings,
                  nextProfile.artType
                ),
                customProfileTarget:
                  values.settings.artType === nextProfile.artType &&
                  values.customTarget,
              }),
              styleProfileId: id,
            }));
          }}
          disabled={disabled}
        >
          <NativeSelectOption value="">
            {savedProfile && savedProfile.artType !== settings.artType
              ? `Off · ${savedProfile.name} uses ${savedProfile.artType === "pixelArt" ? "pixel art" : "HD"}`
              : "Off"}
          </NativeSelectOption>
          {savedProfile && (
            <NativeSelectOption value={savedProfile.id}>
              {savedProfile.name}
            </NativeSelectOption>
          )}
        </NativeSelect>
      </ComposerRow>
      {profile && profile.rules !== "" && (
        <p className="composer-profile-rules" title={profile?.rules}>
          {profile.rules}
        </p>
      )}
      {selection.profileUnavailable && (
        <p role="alert">
          Selected Style Profile unavailable. Choose Off or a saved profile.
        </p>
      )}
      {readFailed && (
        <p role="alert">
          Saved Style Profile unavailable. Off is still available.
        </p>
      )}
      <ComposerPalette
        form={form}
        draft={draft}
        selection={selection}
        palettes={palettes}
        disabled={disabled}
      />
      {selection.paletteConflict && (
        <p role="alert">
          Choose one Palette: remove the independent Palette to use the profile
          Palette, or turn the Style Profile Off.
        </p>
      )}
      {selection.paletteUnavailable && (
        <p role="alert">
          Selected Palette unavailable. Choose another palette or clear the
          selection.
        </p>
      )}
    </section>
  );
}

function requestedCount(count: number) {
  return Number.isInteger(count) && count >= 1 && count <= 4 ? count : 0;
}

// A Library launch pins its source until the user picks another mode.
function useLaunchPin(launch: ComposerProps["editLaunch"]) {
  const [released, setReleased] = useState<typeof launch>();
  return {
    revisionId:
      launch === released || launch?.mode === "reference"
        ? undefined
        : launch?.revisionId,
    handleRelease: () => {
      setReleased(launch);
    },
  };
}

/** Reuse sends the saved art direction as it is now, not as it was. */
function ChangedSince({
  job,
  selection,
}: {
  job?: GenerationJob;
  selection: ComposerSelection;
}) {
  const changed = job ? changedSince(job, selection) : [];
  return (
    changed.length > 0 && (
      <output className="composer-changed">
        {changed.join(" and ")} changed since that job. The current version will
        be sent.
      </output>
    )
  );
}

function DraftRequest({
  settings,
  reference,
  referenceConflict,
  edit,
}: {
  settings: Draft["direction"]["settings"];
  reference?: string;
  referenceConflict: boolean;
  edit: boolean;
}) {
  const purpose = edit ? "New Revision" : "New Asset candidate";
  const artType = settings.artType === "hd" ? "HD" : "Pixel art";
  const image = referenceConflict
    ? "Choose a reference"
    : (reference ?? "No reference");
  return (
    <p className="composer-draft-request" aria-label="Draft request">
      {purpose} · {artType} · {dimensions(settings.targetSize)} local ·{" "}
      {settings.transparentBackground
        ? "Transparent background requested"
        : "Any background"}{" "}
      · {image}
    </p>
  );
}

function submissionStatus(
  accepted: GenerationJob | undefined,
  draft: Draft,
  canGenerate: boolean,
  availability: ComposerProps["availability"],
  pending: boolean
) {
  const awaitingFirst =
    accepted?.verifiedCount === 0 && accepted.canCancel && canGenerate;
  const verifying = awaitingFirst && availability === "firstGeneration";
  const submittedJobId =
    accepted !== undefined && matchesSubmittedDraft(draft, accepted)
      ? accepted.id
      : undefined;
  return {
    verifying,
    waiting:
      awaitingFirst && !verifying && !pending && submittedJobId !== undefined,
    submittedJobId,
  };
}

function draftPrompt(draft: Draft) {
  if (draft.mode === "motion") {
    return draftMotionPrompt(draft);
  }
  return draft.mode === "edit" ? draft.editPrompt : draft.prompt;
}

function draftOutput(draft: Draft, selection: ComposerSelection) {
  const settingsField = selection.profile ? "profileSettings" : "settings";
  const direction = directionField(draft.mode);
  if (draft.mode === "motion") {
    return {
      settings: motionSettings,
      count: 1,
      direction,
      settingsField,
    } as const;
  }
  return {
    settings: draft[direction][settingsField],
    count: draft.mode === "edit" ? 1 : requestedCount(draft.candidateCount),
    direction,
    settingsField,
  } as const;
}

export function GenerateForm(props: ComposerProps) {
  const {
    canGenerate,
    generationRecords,
    availability,
    listing,
    openJob,
    openConnection,
    renderStage,
    usageError,
    journalUnavailable,
    editLaunch,
  } = props;
  const {
    form,
    draft,
    selection,
    start,
    savedProfile,
    readFailed,
    palettes,
    editSettingsPending,
    editSettingsError,
    retryEditSettings,
  } = useGenerationForm({
    ...props,
    openMotionJob: (jobId) => {
      openJob(jobId, "review");
    },
  });
  const { reference, ready } = useComposerReference(
    props,
    draft,
    selection,
    savedProfile,
    editSettingsPending
  );
  const outputDisabled = start.isPending || editSettingsPending;
  const launchPin = useLaunchPin(editLaunch);
  const { settings, count, direction, settingsField } = draftOutput(
    draft,
    selection
  );
  const isMotion = draft.mode === "motion";
  const edit = draft.mode === "edit";
  const prompt = trimUnicodeWhitespace(draftPrompt(draft));
  const accepted = acceptedJob(
    draft,
    listing,
    start.data,
    start.variables?.requestId
  );
  const { verifying, waiting, submittedJobId } = submissionStatus(
    accepted,
    draft,
    canGenerate,
    availability,
    start.isPending
  );
  const submitError =
    start.isError && accepted === undefined ? start.error : null;
  const hintId = useId();
  return (
    <div className="generation-composer">
      <form
        className="composer-panel"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (canGenerate && !start.isPending && !verifying && ready) {
            void form.handleSubmit();
          }
        }}
      >
        <div className="composer-scroll">
          <ComposerIntent
            form={form}
            draft={draft}
            listing={listing}
            reference={reference}
            selection={selection}
            savedProfile={savedProfile}
            records={generationRecords}
            disabled={start.isPending}
            pinnedEditRevisionId={
              launchPin.revisionId === draft.editRevisionId
                ? launchPin.revisionId
                : undefined
            }
            onModeChange={() => {
              launchPin.handleRelease();
            }}
          />
          {isMotion ? (
            <MotionFields
              form={form}
              draft={draft}
              palettes={palettes}
              disabled={outputDisabled}
            />
          ) : (
            <>
              <ComposerPrompt
                form={form}
                changePrompt={draft.mode !== "text"}
                edit={edit}
                disabled={start.isPending}
              />
              <ComposerOutput
                form={form}
                draft={draft}
                profile={selection.profile}
                disabled={outputDisabled}
                editSettingsPending={editSettingsPending}
                editSettingsError={editSettingsError}
                retryEditSettings={retryEditSettings}
              />
              <ComposerDirection
                form={form}
                draft={draft}
                selection={selection}
                savedProfile={savedProfile}
                palettes={palettes}
                readFailed={readFailed}
                disabled={outputDisabled}
              />
            </>
          )}
        </div>
        <div className="composer-submit">
          <SubmitError error={submitError} />
          {!isMotion && (
            <DraftRequest
              settings={settings}
              reference={reference?.name}
              edit={edit}
              referenceConflict={selection.referenceConflict}
            />
          )}
          <ChangedSince job={props.reuse?.job} selection={selection} />
          <div className="composer-section-heading">
            <SubmitSummary
              job={
                edit || isMotion || waiting || verifying ? accepted : undefined
              }
              count={count}
              openJob={openJob}
            >
              {!isMotion && (
                <GenerationCapabilities
                  availability={availability}
                  settings={settings}
                  count={count}
                  promptLength={prompt.length}
                  profile={selection.profile?.name}
                  reference={reference?.name}
                  referenceConflict={selection.referenceConflict}
                  edit={edit}
                  palette={selection.palette?.name}
                  paletteLock={selection.paletteLock}
                  disabled={outputDisabled}
                  onGridChange={(grid) => {
                    form.setFieldValue(`${direction}.${settingsField}`, {
                      ...settings,
                      grid,
                    });
                  }}
                />
              )}
            </SubmitSummary>
          </div>
          <form.Subscribe selector={(state) => state.canSubmit}>
            {(canSubmit) => (
              <Button
                type="submit"
                className="composer-generate"
                disabled={
                  !canSubmit ||
                  !canGenerate ||
                  start.isPending ||
                  verifying ||
                  !ready
                }
                aria-describedby={hintId}
              >
                {submitLabel(
                  start.isPending,
                  waiting || verifying,
                  count,
                  draft.mode
                )}
              </Button>
            )}
          </form.Subscribe>
          <p id={hintId}>
            {submitHint(
              availability,
              usageError,
              canGenerate,
              verifying,
              journalUnavailable,
              missingInput(
                draft,
                prompt,
                selection.referenceConflict,
                reference !== undefined
              ),
              openConnection
            )}
          </p>
        </div>
      </form>
      {renderStage(
        {
          mode: draft.mode,
          prompt,
          settings,
          count,
          source: edit ? reference : undefined,
          pending: start.isPending,
          submittedJobId,
        },
        accepted
      )}
    </div>
  );
}
