import type {
  Palette,
  Project,
  SaveStyleProfileInput,
  StyleProfile,
} from "@gameartcraft/contracts";
import {
  saveStyleProfileInputSchema,
  styleProfileErrorSchema,
  styleProfileErrors,
  styleProfileRulesLimit,
  referenceNameLimit,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@gameartcraft/ui/components/dialog";
import { Input } from "@gameartcraft/ui/components/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
} from "@gameartcraft/ui/components/select";
import { Switch } from "@gameartcraft/ui/components/switch";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { ORPCError } from "@orpc/client";
import { useForm, useSelector } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ImageIcon } from "lucide-react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { ariaShortcut, saveShortcut } from "../../../shortcuts";
import { jobListOptions } from "../../jobs/ui/job-queries";
import { PaletteBand, SaveStatus } from "./art-direction-parts";
import {
  isProfileReferenceApproved,
  referenceDisplayName,
} from "./profile-reference";
import { StyleRulesField } from "./style-rules-field";

type Styles = Pick<
  CoreQueryUtils["styles"],
  "getStyleProfile" | "saveStyleProfile" | "listPalettes"
>;
type ReferenceJobs = Pick<CoreQueryUtils["jobs"], "referencePreview">;
type Jobs = Pick<CoreQueryUtils["jobs"], "referencePreview" | "list">;
type Records = Project["generationRecords"];
type ProfileValues = Omit<SaveStyleProfileInput, "projectId">;

const defaultValues: ProfileValues = {
  name: "",
  rules: "",
  artType: "pixelArt",
  paletteId: null,
  paletteLock: false,
  referenceRevisionId: null,
  referenceNames: {},
};

function profileValues(profile: StyleProfile | null): ProfileValues {
  if (!profile) {
    return defaultValues;
  }
  return {
    editingId: profile.id,
    name: profile.name,
    rules: profile.rules,
    artType: profile.artType,
    paletteId: profile.paletteId,
    paletteLock: profile.paletteLock,
    referenceRevisionId: profile.reference?.revisionId ?? null,
    referenceNames: profile.referenceNames ?? {},
  };
}

export function useProfileDraft(
  styles: Styles,
  projectId: string,
  savedProfile: StyleProfile | null,
  onSaved: () => void
) {
  const queries = useQueryClient();
  const save = useMutation(
    styles.saveStyleProfile.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await queries.invalidateQueries({
          queryKey: styles.getStyleProfile.queryOptions({
            input: { projectId },
          }).queryKey,
        });
      },
    })
  );
  const rulesTooLong = (rules: string) =>
    rules.length > styleProfileRulesLimit && rules !== savedProfile?.rules;
  const validate = ({ value }: { value: ProfileValues }) => {
    if (rulesTooLong(value.rules)) {
      return styleProfileErrors.RULES_TOO_LONG.message;
    }
    const result = saveStyleProfileInputSchema.safeParse({
      ...value,
      projectId,
    });
    return result.success ? undefined : result.error.issues[0]?.message;
  };
  const baseline = profileValues(savedProfile);
  const form = useForm({
    defaultValues: baseline,
    validators: { onMount: validate, onChange: validate },
    onSubmit: async ({ value, formApi }) => {
      try {
        const profile = await save.mutateAsync({ ...value, projectId });
        formApi.reset(profileValues(profile));
        onSaved();
      } catch {
        // Retain the draft on a storage failure.
      }
    },
  });
  const values = useSelector(form.store, (state) => state.values);
  const canSubmit = useSelector(form.store, (state) => state.canSubmit);
  const isDefaultValue = useSelector(
    form.store,
    (state) => state.isDefaultValue
  );
  const code = styleProfileErrorSchema.safeParse(
    save.error instanceof ORPCError ? save.error.code : undefined
  );
  let error = null;
  if (save.isError) {
    error = code.success
      ? styleProfileErrors[code.data].message
      : "Could not save the Style Profile. Retry.";
  }
  return {
    form,
    values,
    saved: savedProfile !== null && isDefaultValue,
    savedPaletteId: savedProfile?.paletteId,
    canSubmit: canSubmit && validate({ value: values }) === undefined,
    rulesTooLong: rulesTooLong(values.rules),
    save,
    error,
    reset: () => {
      save.reset();
      form.reset(baseline);
    },
  };
}
export type ProfileDraft = ReturnType<typeof useProfileDraft>;

export function useReferencePreview(
  jobs: ReferenceJobs,
  projectId: string,
  revisionId: string | null
) {
  return useQuery(
    jobs.referencePreview.queryOptions({
      input: { projectId, revisionId: revisionId ?? "" },
      enabled: revisionId !== null,
      networkMode: "always",
      retry: false,
    })
  );
}

function ReferenceTile({
  jobs,
  projectId,
  entry,
  name,
  selected,
  onSelect,
}: {
  jobs: ReferenceJobs;
  projectId: string;
  entry: Records[number];
  name: string;
  selected: boolean;
  onSelect?: () => void;
}) {
  const preview = useReferencePreview(
    jobs,
    projectId,
    entry.approvedRevision?.revisionId ?? null
  );
  return (
    <button
      type="button"
      className="ad-reference-tile"
      aria-label={`Use ${name} as reference`}
      aria-pressed={selected}
      disabled={!onSelect || !preview.isFetchedAfterMount || !preview.isSuccess}
      title={name}
      onClick={onSelect}
    >
      {preview.isFetchedAfterMount && preview.isSuccess ? (
        <img src={preview.data} alt="" />
      ) : (
        <ImageIcon size={28} aria-hidden="true" />
      )}
      <span className="ad-reference-name">{name}</span>
    </button>
  );
}

function referenceLabel(
  reference: Records[number] | undefined,
  revisionId: string | null,
  names: StyleProfile["referenceNames"],
  fallback = "No reference"
) {
  if (reference) {
    return referenceDisplayName(reference, names);
  }
  return revisionId === null ? fallback : "Reference unavailable";
}

function ReferenceCanvas({
  reference,
  revisionId,
  preview,
}: {
  reference?: Records[number];
  revisionId: string | null;
  preview: ReturnType<typeof useReferencePreview>;
}) {
  const dimensions = reference?.revisionResult;
  let content;
  if (revisionId === null) {
    content = (
      <div className="ad-reference-empty">
        <ImageIcon size={40} />
        <p>No reference selected</p>
        <span>Choose an approved Revision (optional).</span>
      </div>
    );
  } else if (!reference || preview.isError) {
    content = <p role="alert">Style Profile reference unavailable.</p>;
  } else if (preview.isFetchedAfterMount && preview.isSuccess) {
    content = (
      <div className="ad-reference-checker">
        <img src={preview.data} alt="Style Profile reference preview" />
      </div>
    );
  } else {
    content = <output>Loading Style Profile reference…</output>;
  }
  return (
    <div className="ad-reference-canvas">
      <span className="ad-reference-tag">Style reference</span>
      {dimensions && (
        <span className="ad-reference-size">
          {dimensions.width} × {dimensions.height}
          {dimensions.width === 32 && dimensions.height === 32 && (
            <span className="ad-reference-zoom"> · 11×</span>
          )}
        </span>
      )}
      {content}
    </div>
  );
}

function ReferenceNameDialog({
  revisionId,
  defaultName,
  draft,
}: {
  revisionId: string;
  defaultName: string;
  draft: ProfileDraft;
}) {
  return (
    <Dialog>
      <DialogTrigger
        render={
          <Button
            variant="ghost"
            size="compact"
            disabled={draft.save.isPending}
          />
        }
      >
        Rename…
      </DialogTrigger>
      <DialogContent>
        <DialogTitle>Name this reference</DialogTitle>
        <DialogDescription>
          Done updates the draft. Choose Save profile to keep the name. Clear
          the field to use the original label.
        </DialogDescription>
        <label className="grid gap-1">
          Reference name
          <Input
            value={draft.values.referenceNames?.[revisionId] ?? ""}
            placeholder={defaultName}
            maxLength={referenceNameLimit}
            onChange={(event) => {
              const name = event.target.value;
              draft.save.reset();
              draft.form.setFieldValue("referenceNames", (current) => {
                if (name.trim() !== "") {
                  return { ...current, [revisionId]: name };
                }
                return Object.fromEntries(
                  Object.entries(current ?? {}).filter(
                    ([id]) => id !== revisionId
                  )
                );
              });
            }}
          />
        </label>
        <DialogClose render={<Button variant="secondary" />}>Done</DialogClose>
      </DialogContent>
    </Dialog>
  );
}

function References({
  jobs,
  projectId,
  records,
  revisionId,
  draft,
  profileName,
  madeWith,
}: {
  jobs: ReferenceJobs;
  projectId: string;
  records: Records;
  revisionId: string | null;
  draft: ProfileDraft;
  profileName: string;
  madeWith?: ReadonlySet<string>;
}) {
  const approved = records.filter(
    (record) => record.approvedRevision !== undefined
  );
  const reference = approved.find(
    (record) => record.approvedRevision?.revisionId === revisionId
  );
  const preview = useReferencePreview(
    jobs,
    projectId,
    reference?.approvedRevision?.revisionId ?? null
  );
  const choose = (id: string | null) => {
    draft.save.reset();
    draft.form.setFieldValue("referenceRevisionId", id);
  };
  const disabled = draft.save.isPending;
  const revision = reference?.approvedRevision;
  const names = draft.values.referenceNames;
  const generated = approved.filter(
    (record) => madeWith?.has(record.sourceId) === true
  );
  const strip = generated.length > 0 ? generated : approved;
  return (
    <div className="ad-stage-column">
      <div className="ad-reference-stage">
        <ReferenceCanvas
          reference={reference}
          revisionId={revisionId}
          preview={preview}
        />
        <div className="ad-reference-identity">
          <strong title={referenceLabel(reference, revisionId, names)}>
            {referenceLabel(reference, revisionId, names)}
          </strong>
          <div className="ad-reference-actions">
            {reference && revision && (
              <ReferenceNameDialog
                revisionId={revision.revisionId}
                defaultName={referenceDisplayName(reference)}
                draft={draft}
              />
            )}
            <Dialog>
              <DialogTrigger
                render={
                  <Button
                    variant="secondary"
                    size="compact"
                    disabled={disabled}
                  />
                }
              >
                {reference ? "Replace…" : "Choose…"}
              </DialogTrigger>
              <DialogContent>
                <DialogTitle>Choose a reference</DialogTitle>
                <DialogDescription>
                  Use an approved Revision from this project.
                </DialogDescription>
                {approved.length === 0 ? (
                  <p>
                    No approved Revisions yet. Approve an asset in Library
                    first.
                  </p>
                ) : (
                  <div className="ad-reference-choices">
                    {approved.map((record) => (
                      <ReferenceTile
                        key={record.resultId}
                        jobs={jobs}
                        projectId={projectId}
                        entry={record}
                        name={referenceDisplayName(record, names)}
                        selected={
                          record.approvedRevision?.revisionId === revisionId
                        }
                        onSelect={() => {
                          choose(record.approvedRevision?.revisionId ?? null);
                        }}
                      />
                    ))}
                  </div>
                )}
                <DialogClose render={<Button variant="secondary" />}>
                  Done
                </DialogClose>
              </DialogContent>
            </Dialog>
            <Button
              className="ad-reference-remove"
              variant="ghost"
              size="compact"
              disabled={disabled || revisionId === null}
              onClick={() => {
                choose(null);
              }}
            >
              Remove
            </Button>
          </div>
        </div>
      </div>
      <div className="ad-strip-heading">
        <strong>
          {generated.length > 0
            ? `Made with ${profileName}`
            : "Approved assets"}
        </strong>
        <span>Pick one to use as the reference</span>
      </div>
      <div className="ad-reference-strip">
        {strip.length === 0 ? (
          <p className="ad-muted">No approved assets yet.</p>
        ) : (
          strip.map((record) => (
            <ReferenceTile
              key={record.resultId}
              jobs={jobs}
              projectId={projectId}
              entry={record}
              name={referenceDisplayName(record, names)}
              selected={record.approvedRevision?.revisionId === revisionId}
              onSelect={
                disabled
                  ? undefined
                  : () => {
                      choose(record.approvedRevision?.revisionId ?? null);
                    }
              }
            />
          ))
        )}
      </div>
    </div>
  );
}

function paletteLockHelp(
  palette: Palette | undefined,
  locked: boolean,
  unsavedPalette: string | undefined
) {
  if (palette) {
    return locked
      ? "Match new results to this palette"
      : "Send the palette as color guidance";
  }
  return unsavedPalette === undefined
    ? "Choose a palette to enable"
    : `Save “${unsavedPalette}” under Palettes to choose it here`;
}

function ProfileDock({
  values,
  palettes,
  unsavedPalette,
  draft,
  canSave,
  onCancel,
}: {
  values: ProfileValues;
  palettes: Palette[];
  unsavedPalette: string | undefined;
  draft: ProfileDraft;
  canSave: boolean;
  onCancel: () => void;
}) {
  const palette = palettes.find(({ id }) => id === values.paletteId);
  const disabled = draft.save.isPending;
  return (
    <div className="ad-dock ad-profile-dock">
      <span className="ad-label">Palette</span>
      <Select
        value={values.paletteId ?? ""}
        disabled={disabled}
        onValueChange={(id) => {
          draft.save.reset();
          draft.form.setFieldValue("paletteId", id === "" ? null : id);
          if (id === null || id === "") {
            draft.form.setFieldValue("paletteLock", false);
          }
        }}
      >
        <SelectTrigger
          className="ad-profile-palette"
          data-saved={draft.saved ? "true" : undefined}
          aria-label="Profile palette"
        >
          <strong>
            {palette?.name ??
              (values.paletteId === null ? "No palette" : "Unavailable")}
          </strong>
          {palette && (
            <PaletteBand
              colors={palette.colors}
              label="Profile palette colors"
            />
          )}
        </SelectTrigger>
        <SelectContent side="top">
          <SelectItem value="">No palette</SelectItem>
          {palettes.map((item) => (
            <SelectItem key={item.id} value={item.id}>
              {item.name}
            </SelectItem>
          ))}
          {unsavedPalette !== undefined && (
            <SelectItem value="unsaved" disabled>
              {unsavedPalette} · not saved yet
            </SelectItem>
          )}
        </SelectContent>
      </Select>
      <div className="ad-lock">
        <Switch
          id="style-profile-lock"
          checked={values.paletteLock}
          disabled={disabled || !palette}
          onCheckedChange={(checked) => {
            draft.save.reset();
            draft.form.setFieldValue("paletteLock", checked);
          }}
          aria-label="Profile Palette Lock"
        />
        <label htmlFor="style-profile-lock">
          <strong>Palette Lock</strong>
          <span>
            {paletteLockHelp(palette, values.paletteLock, unsavedPalette)}
          </span>
        </label>
      </div>
      <div className="ad-actions">
        <SaveStatus saved={draft.saved}>
          {values.name.trim() === ""
            ? "Name the profile to save it"
            : undefined}
        </SaveStatus>
        {!draft.saved && (
          <Button
            type="button"
            variant="secondary"
            onClick={onCancel}
            disabled={draft.save.isPending}
          >
            Cancel
          </Button>
        )}
        <Button
          type="submit"
          aria-keyshortcuts={ariaShortcut(saveShortcut)}
          disabled={!canSave || disabled}
        >
          {draft.save.isPending ? "Saving…" : "Save profile"}
        </Button>
      </div>
    </div>
  );
}

function ProfileHeader({
  values,
  draft,
}: {
  values: ProfileValues;
  draft: ProfileDraft;
}) {
  const disabled = draft.save.isPending;
  return (
    <header className="ad-record-header ad-profile-header">
      <label className="ad-name">
        Profile name
        <Input
          aria-label="Profile name"
          value={values.name}
          placeholder="Profile name"
          autoFocus={!draft.saved && values.name === ""}
          disabled={draft.save.isPending}
          onChange={(event) => {
            draft.save.reset();
            draft.form.setFieldValue("name", event.target.value);
          }}
        />
      </label>
      <div className="ad-art-type">
        <span className="ad-label">Art type</span>
        <ToggleGroup
          aria-label="Profile art type"
          value={[values.artType]}
          disabled={disabled}
          onValueChange={(value) => {
            const [artType] = value;
            if (artType === "pixelArt" || artType === "hd") {
              draft.save.reset();
              draft.form.setFieldValue("artType", artType);
              if (artType === "hd") {
                draft.form.setFieldValue("paletteLock", false);
              }
            }
          }}
        >
          <ToggleGroupItem value="pixelArt">Pixel art</ToggleGroupItem>
          <ToggleGroupItem value="hd">HD</ToggleGroupItem>
        </ToggleGroup>
      </div>
    </header>
  );
}

function ProfileRules({
  values,
  palette,
  palettes,
  paletteUnavailable,
  reference,
  draft,
}: {
  values: ProfileValues;
  palette?: Palette;
  palettes: Palette[];
  paletteUnavailable: boolean;
  reference?: Records[number];
  draft: ProfileDraft;
}) {
  const lineCount = values.rules
    .split(/\n/u)
    .filter((line) => line.trim()).length;
  const paletteName =
    palette?.name ?? (values.paletteId === null ? "No palette" : "Unavailable");
  const previousPalette = palettes.find(
    ({ id }) => id === draft.savedPaletteId
  );
  const previousPaletteName =
    previousPalette?.name ??
    (draft.savedPaletteId === null ? "No palette" : "Unavailable");
  const paletteChanged =
    draft.savedPaletteId !== undefined &&
    draft.savedPaletteId !== values.paletteId;
  let paletteEffect =
    "Select this profile in Generate to use its style rules and reference.";
  if (palette) {
    paletteEffect = values.paletteLock
      ? "The palette guides generation and the app matches the new result to its colors."
      : "The palette guides generation. Results can contain other colors.";
  }
  return (
    <div className="ad-rules-column">
      <StyleRulesField
        value={values.rules}
        disabled={draft.save.isPending}
        error={
          draft.rulesTooLong
            ? styleProfileErrors.RULES_TOO_LONG.message
            : undefined
        }
        onChange={(rules) => {
          draft.save.reset();
          draft.form.setFieldValue("rules", rules);
        }}
      />
      <div className="ad-sent-card">
        <h3>New jobs using {values.name || "this profile"}</h3>
        <dl>
          <div>
            <dt>Rules</dt>
            <dd>
              {lineCount} {lineCount === 1 ? "rule" : "rules"}
            </dd>
          </div>
          <div>
            <dt>Style reference</dt>
            <dd>
              {referenceLabel(
                reference,
                values.referenceRevisionId,
                values.referenceNames,
                "None"
              )}
            </dd>
          </div>
          <div>
            <dt>Palette</dt>
            <dd>
              {paletteName}
              {palette &&
                (values.paletteLock
                  ? " · Locked locally"
                  : " · Color guidance")}
            </dd>
          </div>
        </dl>
        {paletteChanged && (
          <output className="ad-palette-change">
            <strong>
              {previousPaletteName} → {paletteName}
            </strong>{" "}
            Save to apply this palette to new jobs. Review color names in Style
            rules.
          </output>
        )}
        <p>{paletteEffect}</p>
      </div>
      {draft.error !== null && (
        <p className="ad-error" role="alert">
          {draft.error}
        </p>
      )}
      {paletteUnavailable && (
        <p role="alert" className="ad-error">
          Selected Palette unavailable. Choose another palette or clear the
          selection.
        </p>
      )}
    </div>
  );
}

function ProfileWorkspace({
  values,
  palettes: savedPalettes,
  unsavedPalette,
  jobs,
  projectId,
  records,
  draft,
  onCancel,
  referenceValid = true,
  madeWith,
}: {
  values: ProfileValues;
  palettes: Palette[] | undefined;
  unsavedPalette: string | undefined;
  jobs: Jobs;
  projectId: string;
  records: Records;
  draft: ProfileDraft;
  onCancel: () => void;
  referenceValid?: boolean;
  madeWith?: ReadonlySet<string>;
}) {
  const reference = records.find(
    (record) =>
      record.approvedRevision?.revisionId === values.referenceRevisionId
  );
  const revisionId = referenceValid ? values.referenceRevisionId : null;
  const preview = useReferencePreview(jobs, projectId, revisionId);
  const palettes = savedPalettes ?? [];
  const palette = palettes.find(({ id }) => id === values.paletteId);
  const canSave = Boolean(
    !draft.saved &&
    draft.canSubmit &&
    (values.paletteId === null || palette) &&
    (values.referenceRevisionId === null ||
      (reference &&
        preview.isFetchedAfterMount &&
        preview.isSuccess &&
        preview.fetchStatus === "idle"))
  );
  const disabled = draft.save.isPending;
  return (
    <form
      className="ad-record"
      aria-label="Style Profile"
      data-art-type={values.artType}
      data-saved={draft.saved ? "true" : undefined}
      onSubmit={(event) => {
        event.preventDefault();
        if (canSave && !disabled) {
          void draft.form.handleSubmit();
        }
      }}
    >
      <ProfileHeader values={values} draft={draft} />
      <div className="ad-work ad-profile-work">
        <References
          jobs={jobs}
          projectId={projectId}
          records={
            referenceValid
              ? records
              : records.filter(
                  (record) =>
                    record.approvedRevision?.revisionId !==
                    values.referenceRevisionId
                )
          }
          revisionId={values.referenceRevisionId}
          profileName={values.name}
          draft={draft}
          madeWith={madeWith}
        />
        <ProfileRules
          values={values}
          palette={palette}
          palettes={palettes}
          paletteUnavailable={
            savedPalettes !== undefined && values.paletteId !== null && !palette
          }
          reference={referenceValid ? reference : undefined}
          draft={draft}
        />
      </div>
      <ProfileDock
        values={values}
        palettes={palettes}
        unsavedPalette={unsavedPalette}
        draft={draft}
        canSave={canSave}
        onCancel={onCancel}
      />
    </form>
  );
}

export function ProfileEditor({
  draft,
  profile,
  ...props
}: {
  draft: ProfileDraft;
  profile: StyleProfile | null;
  palettes: Palette[] | undefined;
  unsavedPalette: string | undefined;
  jobs: Jobs;
  projectId: string;
  records: Records;
  onCancel: () => void;
}) {
  const listing = useQuery(
    jobListOptions(props.jobs, profile === null ? undefined : props.projectId)
  );
  const madeWith = new Set(
    (listing.data ?? [])
      .filter(
        (job) =>
          job.artDirection?.profile?.id === profile?.id && profile !== null
      )
      .flatMap((job) =>
        job.slots.flatMap((slot) =>
          slot.attempts.flatMap((attempt) =>
            attempt.candidate ? [attempt.candidate.sourceId] : []
          )
        )
      )
  );
  return (
    <ProfileWorkspace
      draft={draft}
      madeWith={madeWith}
      values={draft.values}
      referenceValid={
        !profile?.reference ||
        profile.reference.revisionId !== draft.values.referenceRevisionId ||
        isProfileReferenceApproved(profile.reference, props.records)
      }
      {...props}
    />
  );
}
