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
import { Input } from "@gameartcraft/ui/components/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";
import { Switch } from "@gameartcraft/ui/components/switch";
import { Textarea } from "@gameartcraft/ui/components/textarea";
import { ORPCError } from "@orpc/client";
import { useFormatForDisplay, useHotkey } from "@tanstack/react-hotkeys";
import { ChevronDown, TriangleAlert } from "lucide-react";
import { useEffect, useId, useRef, useState } from "react";
import type { ReactNode, RefObject } from "react";

import {
  acceptsShortcuts,
  ariaShortcut,
  referenceShortcuts,
} from "../../../../shortcuts";
import {
  AnimationRail,
  animationJobEntry,
  animationRailJobs,
} from "../../../animations/ui/animation-rail";
import { playbackPlans } from "../../../animations/ui/clip-frame-state";
import { useMotionGuide } from "../../../animations/ui/motion-guide";
import {
  motionPreset,
  motionPresets,
  walkKeyframes,
  walkPrompt,
} from "../../../animations/ui/motion-presets";
import type { JobOpenRequest } from "../../../jobs/ui/job-view-model";
import { ReferenceSetField } from "../../../references/ui/components/reference-set-field";
import { useReferenceComposer } from "../../../references/ui/use-reference-composer";
import type { ReferenceComposer } from "../../../references/ui/use-reference-composer";
import type { ReferenceCatalog } from "../../../references/ui/use-reference-pictures";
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
import { useCandidateImage } from "../components/generation-stage-preview";
import {
  hasApprovedRevision,
  motionBlocked,
  MotionBanners,
  waitingDraft,
} from "../components/motion-banners";
import type { generationAvailability } from "../generation-availability";
import {
  reskinClipName,
  reskinOutputFrames,
  reskinSubmission,
} from "../reskin/reskin-draft";
import type { ReskinDraft } from "../reskin/reskin-draft";
import { ReskinFacts, ReskinSent } from "../reskin/reskin-fields";
import { ReskinStage } from "../reskin/reskin-stage";
import { useReskinSource } from "../reskin/use-reskin-source";
import type { ReskinSource } from "../reskin/use-reskin-source";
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
interface ComposerProps extends DraftProps {
  catalog?: ReferenceCatalog;
  formatChoice?: ReactNode;
  /** False while another tab covers the form. */
  shown?: boolean;
  canGenerate: boolean;
  availability: ReturnType<typeof generationAvailability>;
  listing: readonly GenerationJob[];
  setAside: ReadonlySet<string>;
  openJob: (jobId: string, mode?: JobOpenRequest["mode"]) => void;
  openConnection?: () => void;
  openReference?: (revisionId: string) => void;
  renderStage: (
    state: ComposerDraftState,
    accepted?: GenerationJob
  ) => ReactNode;
  usageError: boolean;
  journalUnavailable: boolean;
}

/** The name the finished clip gets, shortened to fit the Generate button. */
function motionClipName({
  motion,
  motionName,
}: Pick<Draft, "motion" | "motionName">) {
  const name = trimUnicodeWhitespace(motionName ?? "");
  if (name === "") {
    return motion === "walk" ? "Walk" : undefined;
  }
  return name.length > 20 ? `${name.slice(0, 19)}…` : name;
}

function submitLabel(
  disabled: boolean,
  accepted: boolean,
  count: number,
  { mode, motion, motionName }: Pick<Draft, "mode" | "motion" | "motionName">,
  blocked: boolean
) {
  if (disabled) {
    return "Starting generation…";
  }
  if (accepted) {
    return "Generate again";
  }
  if (mode === "motion") {
    const name = motionClipName({ motion, motionName }) ?? "clip";
    return `Generate ${name} · ${blocked ? "AI unavailable" : "1 AI request"}`;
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
  openConnection: (() => void) | undefined,
  draft: Draft
) {
  const motion =
    draft.mode === "motion" ? (motionClipName(draft) ?? "The clip") : undefined;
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
    if (motion !== undefined) {
      return "Connect Codex to draw. Nothing is sent and no request is used.";
    }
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
  if (motion !== undefined) {
    return `Runs in the background. ${motion} appears in the list on the left when it is ready.`;
  }
  return "Runs in the background. Results wait in Jobs › Review.";
}

/** The first thing the draft still needs before Generate turns on. */
function missingInput(
  draft: Draft,
  prompt: string,
  referenceConflict: boolean,
  hasReference: boolean,
  hasApproved: boolean,
  references?: ReferenceComposer
) {
  if (references) {
    return (
      references.blocked ??
      (prompt === "" ? "Write a prompt to turn on Generate." : null)
    );
  }
  if (referenceConflict) {
    return "Choose which reference to use.";
  }
  if (draft.mode === "motion" && !hasApproved) {
    return "Approve an image first. Your motion choice stays here.";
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
  references,
  openJob,
  children,
}: {
  job?: GenerationJob;
  count: number;
  references?: ReferenceComposer;
  openJob: (jobId: string) => void;
  children: ReactNode;
}) {
  if (references?.mode === "over") {
    return (
      <p className="composer-over-limit">
        <TriangleAlert size={15} aria-hidden="true" />
        {references.sent.length} images picked, {references.limit} can go
      </p>
    );
  }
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
  let requests = count === 1 ? "1 request" : `${count} separate requests`;
  if (references) {
    const images = references.sent.length;
    requests = `${count === 1 ? "1 request" : `${count} requests`}, ${images === 1 ? "1 image" : `${images} images`}`;
  }
  return (
    <>
      <strong>{count === 0 ? "Enter 1–4 candidates" : requests}</strong>
      {children}
    </>
  );
}

function intentCopy(
  mode: Mode,
  reference: ComposerReference | undefined,
  pictures: boolean
) {
  if (pictures) {
    return "The references stay unchanged.";
  }
  if (mode === "motion") {
    return reference
      ? `Pick a motion for ${reference.name}. The clip is made from the approved image and appears in this list.`
      : "Pick a motion. Generating waits until you have an approved image.";
  }
  if (mode === "edit") {
    return "AI can change the entire image. Review the Candidate before approving it as a new Revision of the same Asset.";
  }
  if (mode === "reference") {
    return "Generate an independent Variant for separate approval. The reference stays unchanged.";
  }
  return "Makes a new Asset candidate. Your approved Assets stay as they are.";
}

function ComposerReferencePicker({
  form,
  draft,
  selection,
  savedProfile,
  records,
  reference,
  disabled,
  pinnedEditRevisionId,
}: Omit<
  Parameters<typeof ComposerIntent>[0],
  "listing" | "onModeChange" | "children"
>) {
  const edit = draft.mode === "edit";
  if (
    draft.references !== undefined ||
    (draft.mode === "text" && selection.profile?.reference === undefined)
  ) {
    return null;
  }
  return (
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
          value={draft.mode === "text" ? undefined : field.state.value}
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
          showPreview={draft.mode !== "motion"}
        />
      )}
    </form.Field>
  );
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
  children,
  reskin = false,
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
  onModeChange?: () => void;
  children?: ReactNode;
  reskin?: boolean;
}) {
  const edit = draft.mode === "edit";
  let heading = edit && reference ? `Edit ${reference.name}` : "Generate";
  if (draft.mode === "motion" && !reskin) {
    heading = "New animation";
  }
  const promptField = edit ? "editPrompt" : "prompt";
  const sameIntent = listing.filter(({ request }) =>
    reskin
      ? request.motion !== undefined
      : request.motion === undefined &&
        (request.editRevisionId !== undefined) === edit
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
        {(draft.mode !== "motion" || reskin) && prompts.length > 0 && (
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
                    form.setFieldValue(
                      reskin ? "motionPrompt" : promptField,
                      recent
                    );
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
        options={reskin ? modes.slice(0, 3) : options}
        value={reskin ? "reference" : draft.mode}
        disabled={disabled}
        onChange={(value) => {
          const mode = modes.find((option) => option.value === value);
          if (mode && (!reskin || mode.value !== "reference")) {
            form.setFieldValue("reskin", undefined);
            form.setFieldValue("mode", mode.value);
            onModeChange?.();
          }
        }}
      />
      <p className="composer-intent-copy">
        {reskin
          ? "Makes a new clip. Both originals stay."
          : intentCopy(draft.mode, reference, draft.references !== undefined)}
      </p>
      {draft.mode !== "motion" && (
        <ComposerReferencePicker
          form={form}
          draft={draft}
          selection={selection}
          savedProfile={savedProfile}
          records={records}
          reference={reference}
          disabled={disabled}
          pinnedEditRevisionId={pinnedEditRevisionId}
        />
      )}
      {selection.referenceConflict && (
        <p role="alert">
          {edit
            ? "Turn the Style Profile Off to send only the approved Source Revision."
            : "Choose one Reference. Select the Profile option in the reference list, or turn Style Profile Off."}
        </p>
      )}
      {children}
    </section>
  );
}

function promptNote(value: string, motion?: Draft["motion"], preset?: string) {
  const filled = motion === "custom" || value === "" || value === walkPrompt;
  if (preset !== undefined && filled) {
    return `filled by ${preset} · edit or write your own`;
  }
  const count = `${value.length} / ${promptLimit}`;
  return motion ? `your own words · ${count}` : count;
}

function ComposerPrompt({
  form,
  changePrompt,
  edit,
  motion,
  preset,
  disabled,
  reskin = false,
  describe,
}: {
  form: Form;
  changePrompt: boolean;
  edit: boolean;
  motion?: Draft["motion"];
  /** The motion card that filled the description. */
  preset?: string;
  disabled: boolean;
  reskin?: boolean;
  /** A character whose image stays behind, so words must give its look. */
  describe?: string;
}) {
  let name: "prompt" | "editPrompt" | "motionPrompt" | "walkPrompt" = edit
    ? "editPrompt"
    : "prompt";
  let label = changePrompt ? "What should change?" : "Describe it";
  let placeholder = changePrompt
    ? "Describe the change you want…"
    : "Describe the asset you want…";
  if (motion) {
    name = "motionPrompt";
    label = preset === undefined ? "Describe the motion" : "Description";
    if (reskin) {
      label = "Describe it";
    }
    placeholder = "Describe the pose changes through the loop…";
    if (describe !== undefined) {
      label = `Describe ${describe} and the motion`;
      placeholder = `Describe how ${describe} looks and moves…`;
    }
  }
  if (motion === "walk") {
    name = "walkPrompt";
    label = "Description";
    placeholder = walkPrompt;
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
                    : promptNote(
                        field.state.value,
                        reskin ? undefined : motion,
                        preset
                      )}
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

const walkFramePhases = [
  "Left contact",
  "Left passing",
  "Right contact",
  "Right passing",
] as const;
function MotionOutputPlan({
  form,
  draft,
  disabled,
  figure,
}: {
  form: Form;
  draft: Draft;
  disabled: boolean;
  /** The image the grey figures are traced from. */
  figure?: string;
}) {
  const preset = motionPreset(draft.motion, draft.motionPrompt);
  const guide = useMotionGuide(figure, preset);
  const frames = draft.motionFrames ?? 8;
  const plays = draft.motionPlays ?? "loop";
  return (
    <section
      className="composer-section composer-motion-plan"
      aria-label="Planned playback"
    >
      <div className="composer-motion-facts">
        <form.Field name="motionName">
          {(field) => (
            <Field className="composer-motion-setting composer-motion-name">
              <FieldLabel htmlFor="motion-name">Name</FieldLabel>
              <Input
                id="motion-name"
                maxLength={80}
                disabled={disabled}
                placeholder={draft.motion === "walk" ? "Walk" : "Custom motion"}
                value={field.state.value ?? ""}
                onChange={(event) => {
                  field.handleChange(event.target.value || undefined);
                }}
              />
            </Field>
          )}
        </form.Field>
        <div className="composer-motion-setting composer-motion-frame-count">
          <span>Frames</span>
          <ComposerSegments
            label="Frames"
            options={[
              { value: "4", label: "4" },
              { value: "6", label: "6" },
              { value: "8", label: "8" },
            ]}
            value={String(frames)}
            disabled={disabled}
            onChange={(value) => {
              const count = Number(value);
              if (count === 4 || count === 6 || count === 8) {
                form.setFieldValue("motionFrames", count);
              }
            }}
          />
        </div>
        <div className="composer-motion-setting">
          <span>Plays</span>
          <ComposerSegments
            label="Plays"
            options={[
              { value: "loop", label: "Loop" },
              { value: "once", label: "Once" },
            ]}
            value={plays}
            disabled={disabled}
            onChange={(value) => {
              form.setFieldValue(
                "motionPlays",
                value === "once" ? "once" : "loop"
              );
            }}
          />
        </div>
        <div className="composer-motion-setting composer-motion-facing">
          <span>Facing</span>
          <p>From reference</p>
        </div>
      </div>
      <div className="composer-section-heading">
        <h3>What you will get</h3>
        <span>
          One sheet · 4 source poses · {frames} frames · {plays} · 10 fps ·{" "}
          {(frames / 10).toFixed(1)} s
        </span>
      </div>
      <ol data-frames={frames}>
        {playbackPlans[frames].map((pose, index, cells) => (
          <li key={index}>
            <div>
              {figure !== undefined && (
                <img
                  alt=""
                  src={guide?.[pose] ?? figure}
                  data-guide={guide !== undefined}
                />
              )}
            </div>
            <strong>
              F{index + 1}
              {draft.motion === "walk" &&
                walkKeyframes[pose] &&
                cells[index - 1] !== pose &&
                " ◆"}
            </strong>
            {draft.motion === "walk" && <span>{walkFramePhases[pose]}</span>}
          </li>
        ))}
      </ol>
      <p className="composer-motion-plan-note">
        {draft.motion === "custom"
          ? `Your description decides the poses. The grey figures only show ${preset ? "the timing" : "how many frames you get"}.`
          : "Dashed frames are drawn by the AI in one sprite sheet of 4 poses. ◆ marks keyframes."}
      </p>
    </section>
  );
}

function MotionPalette({
  form,
  palettes,
  disabled,
}: {
  form: Form;
  palettes: Palette[];
  disabled: boolean;
}) {
  return (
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
  );
}

function MotionFields({
  form,
  banners,
  listing,
  draft,
  disabled,
  reference,
  figure,
}: {
  form: Form;
  figure?: string;
  banners: ReactNode;
  listing: readonly GenerationJob[];
  draft: Draft;
  disabled: boolean;
  reference?: ComposerReference;
}) {
  // The clips this character already has, by name.
  const existing = new Set(
    animationRailJobs(listing, reference?.revisionId).map(
      (job) => animationJobEntry(job).name
    )
  );
  const inList = motionPresets.filter(({ label }) => existing.has(label));
  const chosen = motionPreset(draft.motion, draft.motionPrompt)?.label;
  let presetNote = `${motionPresets.length} presets`;
  if (chosen === undefined) {
    presetNote = "no preset picked · describe it below";
  } else if (inList.length > 0) {
    presetNote += ` · ${inList.map(({ label }) => label).join(", ")} already ${inList.length === 1 ? "exists" : "exist"}`;
  }
  return (
    <>
      {banners}
      <section className="composer-section">
        <div className="composer-section-heading">
          <h3>Motion</h3>
          <span className="composer-motion-preset-note">{presetNote} ·</span>
          <Button
            type="button"
            variant="ghost"
            size="compact"
            className="composer-motion-custom"
            aria-pressed={chosen === undefined}
            disabled={disabled}
            onClick={() => {
              form.setFieldValue("motion", "custom");
              if (
                motionPresets.some(
                  ({ prompt }) => prompt === draft.motionPrompt
                )
              ) {
                form.setFieldValue("motionPrompt", "");
                form.setFieldValue("motionName", undefined);
                form.setFieldValue("motionFrames", undefined);
                form.setFieldValue("motionPlays", undefined);
              }
            }}
          >
            Custom motion
          </Button>
        </div>
        <div className="composer-motion-presets">
          {motionPresets.map(({ label, frames, plays, prompt }) => (
            <Button
              key={label}
              type="button"
              variant="secondary"
              aria-label={label}
              aria-pressed={label === chosen}
              disabled={disabled}
              onClick={() => {
                const walk = label === "Walk";
                form.setFieldValue("motion", walk ? "walk" : "custom");
                form.setFieldValue(
                  walk ? "walkPrompt" : "motionPrompt",
                  prompt
                );
                form.setFieldValue("motionName", walk ? undefined : label);
                form.setFieldValue("motionFrames", walk ? undefined : frames);
                form.setFieldValue("motionPlays", walk ? undefined : plays);
              }}
            >
              <strong>{label}</strong>
              <span>
                {plays} · {frames} frames
              </span>
              {existing.has(label) && (
                <span className="composer-motion-existing">✓ in list</span>
              )}
            </Button>
          ))}
        </div>
      </section>
      <ComposerPrompt
        form={form}
        changePrompt
        edit={false}
        motion={draft.motion}
        preset={chosen}
        disabled={disabled}
      />
      <MotionOutputPlan
        form={form}
        draft={draft}
        disabled={disabled}
        figure={figure}
      />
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
  children,
}: {
  form: Form;
  draft: Draft;
  profile: StyleProfile | null;
  disabled: boolean;
  editSettingsPending: boolean;
  editSettingsError: boolean;
  retryEditSettings?: () => Promise<unknown>;
  children?: ReactNode;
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
          {(field) =>
            draft.references ? (
              <ComposerRow label="Candidates">
                <ComposerSegments
                  label="Candidate count"
                  options={(count === 3 ? [1, 2, 3, 4] : [1, 2, 4]).map(
                    (value) => ({
                      value: `${value}`,
                      label: `${value}`,
                    })
                  )}
                  value={`${count}`}
                  disabled={disabled}
                  onChange={(value) => {
                    field.handleChange(Number(value));
                  }}
                />
              </ComposerRow>
            ) : (
              <CandidateCount
                count={count}
                onChange={field.handleChange}
                onBlur={field.handleBlur}
                disabled={disabled}
              />
            )
          }
        </form.Field>
      )}
      {children}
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
  readFailed,
  disabled,
  children,
}: {
  form: Form;
  draft: Draft;
  selection: ComposerSelection;
  savedProfile: StyleProfile | null;
  readFailed: boolean;
  disabled: boolean;
  children?: ReactNode;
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
      {children}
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
      launch === released || launch?.mode !== undefined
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

function MotionCharacter({
  active,
  reference,
  jobs,
  openJob,
  openReference,
  newAnimation,
  disabled,
  verifying,
}: {
  active: boolean;
  reference?: ComposerReference;
  jobs: readonly GenerationJob[];
  openJob: ComposerProps["openJob"];
  openReference: ComposerProps["openReference"];
  newAnimation: () => void;
  disabled: boolean;
  verifying: boolean;
}) {
  if (!active) {
    return null;
  }
  return (
    <AnimationRail
      reference={reference}
      character={{
        openOverview:
          reference && openReference
            ? () => {
                openReference(reference.revisionId);
              }
            : undefined,
      }}
      entries={animationRailJobs(jobs, reference?.revisionId).map(
        animationJobEntry
      )}
      open={(id) => {
        openJob(id, "review");
      }}
      disabled={disabled || verifying}
      newAnimation={(event) => {
        newAnimation();
        event.currentTarget.form
          ?.querySelector<HTMLTextAreaElement>("#generation-prompt")
          ?.focus();
      }}
    />
  );
}

/** Before anything is approved the figures trace the draft that waits. */
function useMotionFigure(
  { jobs, projectId, listing, generationRecords, setAside }: ComposerProps,
  active: boolean,
  reference: ComposerReference | undefined
) {
  const waiting =
    active && !hasApprovedRevision(generationRecords)
      ? waitingDraft(listing, generationRecords, setAside)
      : null;
  const draft = useCandidateImage(
    jobs,
    projectId,
    waiting?.job.id ?? "",
    waiting?.candidate
  );
  return reference?.data ?? draft.data;
}

function stageContext(
  draft: Draft,
  reference: ComposerReference | undefined,
  palettes: readonly Palette[]
) {
  if (draft.mode === "motion") {
    return {
      source: reference,
      motion: draft.motion,
      motionPreset: motionPreset(draft.motion, draft.motionPrompt),
      motionFrames: draft.motionFrames,
      paletteName: palettes.find(({ id }) => id === draft.motionPaletteId)
        ?.name,
    };
  }
  return { source: draft.mode === "edit" ? reference : undefined };
}

/** Prompt, output and art direction of everything but a motion clip. */
function StillFields({
  form,
  draft,
  selection,
  savedProfile,
  palettes,
  readFailed,
  pictures,
  pending,
  editSettingsPending,
  editSettingsError,
  retryEditSettings,
}: Pick<
  ReturnType<typeof useGenerationForm>,
  | "form"
  | "draft"
  | "selection"
  | "savedProfile"
  | "palettes"
  | "readFailed"
  | "editSettingsPending"
  | "editSettingsError"
  | "retryEditSettings"
> & {
  /** Picked pictures fill the stage, so the form is shorter. */
  pictures: boolean;
  pending: boolean;
}) {
  const disabled = pending || editSettingsPending;
  const palette = (
    <ComposerPalette
      form={form}
      draft={draft}
      selection={selection}
      palettes={palettes}
      disabled={disabled}
    />
  );
  return (
    <>
      <ComposerPrompt
        form={form}
        changePrompt={draft.mode !== "text" && !pictures}
        edit={draft.mode === "edit"}
        disabled={pending}
      />
      <ComposerOutput
        form={form}
        draft={draft}
        profile={selection.profile}
        disabled={disabled}
        editSettingsPending={editSettingsPending}
        editSettingsError={editSettingsError}
        retryEditSettings={retryEditSettings}
      >
        {pictures && palette}
      </ComposerOutput>
      <ComposerDirection
        form={form}
        draft={draft}
        selection={selection}
        savedProfile={savedProfile}
        readFailed={readFailed}
        disabled={disabled}
      >
        {!pictures && palette}
      </ComposerDirection>
    </>
  );
}

function useReferenceSubmit(
  panel: RefObject<HTMLFormElement | null>,
  references: ReferenceComposer | undefined,
  shown: boolean,
  reskinReady: boolean
) {
  useHotkey(
    referenceShortcuts.generate,
    () => {
      panel.current?.requestSubmit();
    },
    {
      enabled: () =>
        (references?.mode === "ready" || reskinReady) &&
        acceptsShortcuts(panel.current),
      ignoreInputs: false,
    }
  );
  // What the picture left behind showed has to be put into words.
  const choosing = references?.mode === "choice";
  const asked = useRef(false);
  useEffect(() => {
    if (!choosing) {
      asked.current = false;
    } else if (shown && !asked.current) {
      asked.current = true;
      panel.current
        ?.querySelector<HTMLTextAreaElement>("#generation-prompt")
        ?.focus();
    }
  }, [choosing, panel, shown]);
}

function GenerateButton({
  form,
  references,
  pending,
  disabled,
  hintId,
  reskinReady = false,
  children,
}: {
  form: Form;
  references?: ReferenceComposer;
  pending: boolean;
  disabled: boolean;
  hintId?: string;
  reskinReady?: boolean;
  children: ReactNode;
}) {
  const enabledMode = reskinReady ? "ready" : references?.mode;
  const mode = pending ? undefined : enabledMode;
  const display = useFormatForDisplay();
  return (
    <form.Subscribe selector={(state) => state.canSubmit}>
      {(canSubmit) => (
        <Button
          type="submit"
          className="composer-generate"
          disabled={!canSubmit || disabled}
          aria-describedby={hintId}
          aria-keyshortcuts={
            mode === "ready"
              ? ariaShortcut(referenceShortcuts.generate)
              : undefined
          }
        >
          {mode === "choice" ? (
            <span className="truncate">
              Generate with {references?.sent[0]?.name} only
            </span>
          ) : (
            children
          )}
          {mode === "ready" && (
            <kbd aria-hidden="true">{display(referenceShortcuts.generate)}</kbd>
          )}
        </Button>
      )}
    </form.Subscribe>
  );
}

function ReskinSubmit({
  props,
  form,
  draft,
  source,
  limit,
  reference,
  ready,
  verifying,
  start,
  selection,
}: {
  props: ComposerProps;
  form: Form;
  draft: Draft;
  source: ReskinSource;
  limit: number;
  reference?: ComposerReference;
  ready: boolean;
  verifying: boolean;
  start: ReturnType<typeof useGenerationForm>["start"];
  selection: ComposerSelection;
}) {
  const hintId = useId();
  const name = draft.motionName ?? "clip";
  const send = reskinSubmission(draft.reskin, limit);
  let hint = source.problem;
  if (!props.canGenerate || verifying) {
    hint = submitHint(
      props.availability,
      props.usageError,
      props.canGenerate,
      verifying,
      props.journalUnavailable,
      null,
      props.openConnection,
      draft
    );
  } else if (hint === null && !trimUnicodeWhitespace(draft.motionPrompt)) {
    hint = "Describe the motion to turn on Generate.";
  }
  return (
    <div className="composer-submit">
      <SubmitError error={start.error} />
      <ChangedSince job={props.reuse?.job} selection={selection} />
      <div className="composer-section-heading">
        {hint !== null && <span id={hintId}>{hint}</span>}
        {hint === null && send && (
          <ReskinSent
            reference={reference}
            source={source}
            send={send.send}
            frame={send.frame.frame}
            images={send.send === "both" ? 2 : 1}
            profile={selection.profile}
          />
        )}
      </div>
      <GenerateButton
        form={form}
        pending={start.isPending}
        disabled={!ready}
        hintId={hint === null ? undefined : hintId}
        reskinReady={ready}
      >
        {start.isPending ? "Starting generation…" : `Generate ${name}`}
      </GenerateButton>
    </div>
  );
}

function selectReskinSource(
  form: Form,
  source: ReskinSource,
  name: string,
  assetId: string
) {
  const selected = source.options.find(({ clip }) => clip.assetId === assetId);
  if (!selected) {
    form.setFieldValue("reskin", {});
    return;
  }
  const { clip, action } = selected;
  form.setFieldValue("motionName", reskinClipName(name, action));
  form.setFieldValue("motionFrames", reskinOutputFrames(clip.active.frames));
  form.setFieldValue("reskin", {
    frame: { assetId, revisionId: clip.active.revisionId, frame: 1 },
  });
}

function ReskinComposer({
  props,
  generation,
  reskin,
}: {
  props: ComposerProps;
  generation: ReturnType<typeof useGenerationForm>;
  reskin: ReskinDraft;
}) {
  const {
    form,
    draft,
    referenceSets,
    selection,
    start,
    savedProfile,
    palettes,
  } = generation;
  const { listing, generationRecords, canGenerate, availability } = props;
  const { reference, ready: referenceReady } = useComposerReference(
    props,
    draft,
    selection,
    savedProfile,
    false
  );
  const source = useReskinSource({
    draft: reskin,
    clips: props.clips,
    projectId: props.projectId,
    records: generationRecords,
    targetRevisionId: reference?.revisionId,
  });
  const { limit } = referenceSets;
  const accepted = acceptedJob(
    draft,
    listing,
    start.data,
    start.variables?.requestId
  );
  const { verifying } = submissionStatus(
    accepted,
    draft,
    canGenerate,
    availability,
    start.isPending
  );
  const ready = [
    canGenerate,
    !verifying,
    !start.isPending,
    referenceReady,
    source.problem === null,
    reskinSubmission(reskin, limit) !== undefined,
  ].every(Boolean);
  const panel = useRef<HTMLFormElement>(null);
  useReferenceSubmit(panel, undefined, props.shown ?? true, ready);
  return (
    <div
      className="generation-composer"
      data-references="true"
      data-reskin="true"
    >
      <form
        ref={panel}
        className="composer-panel"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (ready) {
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
            reskin
          >
            {reference?.data === undefined && (
              <ComposerReferencePicker
                form={form}
                draft={draft}
                selection={selection}
                savedProfile={savedProfile}
                records={generationRecords}
                reference={reference}
                disabled={start.isPending}
              />
            )}
          </ComposerIntent>
          <ComposerPrompt
            form={form}
            edit={false}
            changePrompt={false}
            motion="custom"
            reskin
            describe={
              reskinSubmission(reskin, limit)?.send === "motion"
                ? reference?.name
                : undefined
            }
            disabled={start.isPending}
          />
          <ReskinFacts
            name={source.selected?.action}
            frames={draft.motionFrames}
            source={source.selected}
            palette={selection.palette}
            profile={
              savedProfile?.artType === "pixelArt" ? savedProfile : undefined
            }
            profileId={draft.motionStyleProfileId}
            disabled={start.isPending}
            onProfile={(id) => {
              form.setFieldValue("motionStyleProfileId", id);
              form.setFieldValue("motionPaletteId", undefined);
            }}
            paletteControl={
              draft.motionStyleProfileId === undefined &&
              palettes.length > 0 && (
                <MotionPalette
                  form={form}
                  palettes={palettes}
                  disabled={start.isPending}
                />
              )
            }
          />
        </div>
        <ReskinSubmit
          props={props}
          form={form}
          draft={draft}
          source={source}
          limit={limit}
          reference={reference}
          ready={ready}
          verifying={verifying}
          start={start}
          selection={selection}
        />
      </form>
      <ReskinStage
        draft={reskin}
        source={source}
        target={reference}
        limit={limit}
        name={draft.motionName ?? "clip"}
        frames={draft.motionFrames ?? 8}
        disabled={start.isPending}
        onSource={(assetId) => {
          selectReskinSource(form, source, reference?.name ?? "New", assetId);
        }}
        onFrame={(frame) => {
          if (reskin.frame && frame !== reskin.frame.frame) {
            form.setFieldValue("reskin", { frame: { ...reskin.frame, frame } });
          }
        }}
        onSend={(send) => {
          form.setFieldValue("reskin", { ...reskin, send });
        }}
        onClearTarget={() => {
          form.setFieldValue("referenceRevisionId", undefined);
          form.setFieldValue("reskin", {});
        }}
      />
    </div>
  );
}

/** What a request sends, whether it can go, and the button that sends it. */
function ComposerSubmit({
  form,
  draft,
  selection,
  reference,
  references,
  accepted,
  status,
  error,
  pending,
  ready,
  outputDisabled,
  canGenerate,
  availability,
  generationRecords,
  usageError,
  journalUnavailable,
  reuse,
  openJob,
  openConnection,
}: Pick<
  ComposerProps,
  | "canGenerate"
  | "availability"
  | "generationRecords"
  | "usageError"
  | "journalUnavailable"
  | "reuse"
  | "openJob"
  | "openConnection"
> & {
  form: Form;
  draft: Draft;
  selection: ComposerSelection;
  reference?: ComposerReference;
  references?: ReferenceComposer;
  accepted?: GenerationJob;
  status: ReturnType<typeof submissionStatus>;
  error: unknown;
  pending: boolean;
  ready: boolean;
  outputDisabled: boolean;
}) {
  const hintId = useId();
  const { settings, count, direction, settingsField } = draftOutput(
    draft,
    selection
  );
  const isMotion = draft.mode === "motion";
  const edit = draft.mode === "edit";
  const prompt = trimUnicodeWhitespace(draftPrompt(draft));
  const again = status.waiting || status.verifying;
  const disabled = [!canGenerate, pending, status.verifying, !ready].some(
    Boolean
  );
  const showsJob = [
    edit,
    isMotion,
    again,
    references !== undefined && status.submittedJobId !== undefined,
  ].some(Boolean);
  const missing = missingInput(
    draft,
    prompt,
    selection.referenceConflict,
    reference !== undefined,
    hasApprovedRevision(generationRecords),
    references
  );
  // The warning above, or an active button, already says it.
  const quiet =
    references !== undefined &&
    (references.mode === "over" ||
      ((pending || !disabled) && missing === null));
  return (
    <div className="composer-submit">
      <SubmitError error={error} />
      {!isMotion && !references && (
        <DraftRequest
          settings={settings}
          reference={reference?.name}
          edit={edit}
          referenceConflict={selection.referenceConflict}
        />
      )}
      <ChangedSince job={reuse?.job} selection={selection} />
      <div className="composer-section-heading">
        <SubmitSummary
          job={showsJob ? accepted : undefined}
          count={count}
          references={references}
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
              pictures={references}
              profileReference={Boolean(selection.profile?.reference)}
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
      <GenerateButton
        form={form}
        references={references}
        pending={pending}
        disabled={disabled}
        hintId={hintId}
      >
        {submitLabel(pending, again, count, draft, motionBlocked(availability))}
      </GenerateButton>
      <p id={hintId} className={quiet ? "sr-only" : undefined}>
        {submitHint(
          availability,
          usageError,
          canGenerate,
          status.verifying,
          journalUnavailable,
          missing,
          // Only the other stages repeat the full reason.
          references ? undefined : openConnection,
          draft
        )}
      </p>
    </div>
  );
}

function StandardComposer({
  props,
  generation,
}: {
  props: ComposerProps;
  generation: ReturnType<typeof useGenerationForm>;
}) {
  const {
    canGenerate,
    generationRecords,
    availability,
    listing,
    openJob,
    openConnection,
    renderStage,
    editLaunch,
  } = props;
  const {
    form,
    draft,
    referenceSets,
    selection,
    start,
    savedProfile,
    readFailed,
    palettes,
    editSettingsPending,
    editSettingsError,
    retryEditSettings,
  } = generation;
  const references = useReferenceComposer({
    draft: draft.references,
    sets: referenceSets.query,
    limit: referenceSets.limit,
    catalog: props.catalog,
    projectId: props.projectId,
    records: generationRecords,
    listing,
  });
  const { reference, ready: sourceReady } = useComposerReference(
    props,
    draft,
    selection,
    savedProfile,
    editSettingsPending
  );
  const ready = sourceReady && (references?.blocked ?? null) === null;
  const outputDisabled = start.isPending || editSettingsPending;
  const launchPin = useLaunchPin(editLaunch);
  const { settings, count } = draftOutput(draft, selection);
  const isMotion = draft.mode === "motion";
  const figure = useMotionFigure(props, isMotion, reference);
  const prompt = trimUnicodeWhitespace(draftPrompt(draft));
  const accepted = acceptedJob(
    draft,
    listing,
    start.data,
    start.variables?.requestId
  );
  const status = submissionStatus(
    accepted,
    draft,
    canGenerate,
    availability,
    start.isPending
  );
  const panel = useRef<HTMLFormElement>(null);
  useReferenceSubmit(panel, references, props.shown ?? true, false);
  const stage =
    references?.renderStage({
      count: count === 0 ? 1 : count,
      disabled: start.isPending,
      onDraft: (next) => {
        form.setFieldValue("references", next);
      },
    }) ??
    renderStage(
      {
        mode: draft.mode,
        prompt,
        settings,
        count,
        ...stageContext(draft, reference, palettes),
        figure,
        pending: start.isPending,
        submittedJobId: status.submittedJobId,
      },
      accepted
    );
  return (
    <div
      className="generation-composer"
      data-motion={isMotion}
      data-references={references !== undefined}
    >
      <form
        ref={panel}
        className="composer-panel"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (canGenerate && !start.isPending && !status.verifying && ready) {
            void form.handleSubmit();
          }
        }}
      >
        <MotionCharacter
          active={isMotion}
          reference={reference}
          jobs={listing}
          openJob={openJob}
          openReference={props.openReference}
          disabled={start.isPending}
          verifying={status.verifying}
          newAnimation={() => {
            start.reset();
            form.setFieldValue("motion", "walk");
            form.setFieldValue("walkPrompt", walkPrompt);
            form.setFieldValue("motionPrompt", "");
            form.setFieldValue("motionName", undefined);
            form.setFieldValue("motionFrames", undefined);
            form.setFieldValue("motionPlays", undefined);
          }}
        />
        <div className="composer-scroll">
          {props.formatChoice}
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
          >
            {draft.mode === "reference" && !references && props.references && (
              <ReferenceSetField
                list={referenceSets.query.data}
                failed={referenceSets.query.isError}
                disabled={start.isPending}
                onSet={(setId) => {
                  form.setFieldValue("references", { setId });
                }}
              />
            )}
          </ComposerIntent>
          {isMotion ? (
            <MotionFields
              banners={
                <MotionBanners
                  availability={availability}
                  records={generationRecords}
                  listing={listing}
                  setAside={props.setAside}
                  openConnection={openConnection}
                  openJob={openJob}
                />
              }
              form={form}
              listing={listing}
              draft={draft}
              disabled={outputDisabled}
              reference={reference}
              figure={figure}
            />
          ) : (
            <StillFields
              form={form}
              draft={draft}
              selection={selection}
              savedProfile={savedProfile}
              palettes={palettes}
              readFailed={readFailed}
              pictures={references !== undefined}
              pending={start.isPending}
              editSettingsPending={editSettingsPending}
              editSettingsError={editSettingsError}
              retryEditSettings={retryEditSettings}
            />
          )}
        </div>
        <div className="composer-inspector">
          {isMotion && (
            <div className="composer-motion-inspector-body">
              {stage}
              <div className="composer-motion-picker">
                <ComposerReferencePicker
                  form={form}
                  draft={draft}
                  selection={selection}
                  savedProfile={savedProfile}
                  records={generationRecords}
                  reference={reference}
                  disabled={start.isPending}
                />
                <MotionPalette
                  form={form}
                  palettes={palettes}
                  disabled={outputDisabled}
                />
              </div>
            </div>
          )}
          <ComposerSubmit
            {...props}
            form={form}
            draft={draft}
            selection={selection}
            reference={reference}
            references={references}
            accepted={accepted}
            status={status}
            error={start.isError && accepted === undefined ? start.error : null}
            pending={start.isPending}
            ready={ready}
            outputDisabled={outputDisabled}
          />
        </div>
      </form>
      {!isMotion && stage}
    </div>
  );
}

export function GenerateForm(props: ComposerProps) {
  const generation = useGenerationForm({
    ...props,
    openMotionJob: (jobId) => {
      props.openJob(jobId, "review");
    },
  });
  const { draft } = generation;
  return draft.mode === "motion" && draft.reskin ? (
    <ReskinComposer
      props={props}
      generation={generation}
      reskin={draft.reskin}
    />
  ) : (
    <StandardComposer props={props} generation={generation} />
  );
}
