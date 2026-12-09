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
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@gameartcraft/ui/components/card";
import { Checkbox } from "@gameartcraft/ui/components/checkbox";
import { Field, FieldLabel } from "@gameartcraft/ui/components/field";
import { Input } from "@gameartcraft/ui/components/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";
import { PreviewWell } from "@gameartcraft/ui/components/preview-well";
import { Swatches } from "@gameartcraft/ui/components/swatches";
import { Textarea } from "@gameartcraft/ui/components/textarea";
import { ORPCError } from "@orpc/client";
import { useForm, useSelector } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";

type Styles = Pick<
  CoreQueryUtils["styles"],
  "getStyleProfile" | "saveStyleProfile" | "listPalettes"
>;
type Jobs = Pick<CoreQueryUtils["jobs"], "referencePreview">;
type Records = Project["generationRecords"];

function errorMessage(error: unknown, fallback: string) {
  const code = styleProfileErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? styleProfileErrors[code.data].message : fallback;
}

function useReferencePreview(
  jobs: Jobs,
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

function ProfileReference({
  revisionId,
  data,
  unavailable,
}: {
  revisionId: string;
  data: string | undefined;
  unavailable: boolean;
}) {
  return (
    <div className="space-y-2">
      <p className="text-caption break-all">Revision {revisionId}</p>
      {unavailable && <p role="alert">Style Profile reference unavailable.</p>}
      {!unavailable && data === undefined && (
        <output>Loading Style Profile reference…</output>
      )}
      {!unavailable && data !== undefined && (
        <PreviewWell src={data} alt="Style Profile reference preview" />
      )}
    </div>
  );
}

function ProfilePalette({ palette }: { palette: Palette }) {
  return <Swatches colors={palette.colors} label="Profile palette colors" />;
}

function SavedProfile({
  profile,
  palettes,
  jobs,
  projectId,
  generationRecords,
}: {
  profile: StyleProfile;
  palettes: Palette[];
  jobs: Jobs;
  projectId: string;
  generationRecords: Records;
}) {
  const palette = palettes.find((item) => item.id === profile.paletteId);
  const revisionId = profile.reference?.revisionId ?? null;
  const expected = profile.reference;
  const matches = generationRecords.some(
    ({ approvedRevision }) =>
      expected !== null &&
      approvedRevision?.revisionId === expected.revisionId &&
      approvedRevision.assetId === expected.assetId &&
      approvedRevision.sourceId === expected.sourceId &&
      approvedRevision.sha256 === expected.sha256
  );
  const preview = useReferencePreview(
    jobs,
    projectId,
    matches ? revisionId : null
  );
  return (
    <div className="space-y-3">
      <div className="border-workbench-divider border-b pb-3">
        <p className="text-caption text-workbench-muted-text">
          Saved Style Profile
        </p>
        <p className="text-subhead font-semibold wrap-break-word">
          {profile.name}
        </p>
        <p className="text-caption text-workbench-muted-text">
          Select this profile in Generate &amp; Jobs, or leave it Off.
        </p>
      </div>
      <p>{profile.artType === "pixelArt" ? "Pixel art" : "HD"}</p>
      <p className="break-words whitespace-pre-wrap">
        {profile.rules || "No written rules."}
      </p>
      <p>{profile.paletteLock ? "Palette Lock on" : "Palette Lock off"}</p>
      {palette && (
        <>
          <p>{palette.name}</p>
          <ProfilePalette palette={palette} />
        </>
      )}
      {profile.paletteId === null && <p>No profile palette.</p>}
      {profile.paletteId !== null && !palette && (
        <p role="alert">Saved profile palette unavailable.</p>
      )}
      {revisionId === null ? (
        <p>No profile reference.</p>
      ) : (
        <ProfileReference
          revisionId={revisionId}
          data={
            preview.isFetchedAfterMount && preview.isSuccess
              ? preview.data
              : undefined
          }
          unavailable={!matches || preview.isError}
        />
      )}
    </div>
  );
}

const defaultValues: Omit<SaveStyleProfileInput, "projectId"> = {
  name: "",
  rules: "",
  artType: "pixelArt",
  paletteId: null,
  paletteLock: false,
  referenceRevisionId: null,
};

function ProfileDraft({
  styles,
  jobs,
  projectId,
  generationRecords,
  palettes,
}: {
  styles: Styles;
  jobs: Jobs;
  projectId: string;
  generationRecords: Records;
  palettes: Palette[];
}) {
  const queries = useQueryClient();
  const profileQuery = styles.getStyleProfile.queryOptions({
    input: { projectId },
  });
  const save = useMutation(
    styles.saveStyleProfile.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await queries.invalidateQueries({ queryKey: profileQuery.queryKey });
      },
    })
  );
  const validateDraft = ({ value }: { value: typeof defaultValues }) => {
    const result = saveStyleProfileInputSchema.safeParse({
      ...value,
      projectId,
    });
    return result.success ? undefined : result.error.issues[0]?.message;
  };
  const form = useForm({
    defaultValues,
    validators: { onMount: validateDraft, onChange: validateDraft },
    onSubmit: async ({ value }) => {
      try {
        await save.mutateAsync({ ...value, projectId });
      } catch {
        // The mutation error is shown below; the draft is retained.
      }
    },
  });
  const revisionId = useSelector(
    form.store,
    (state) => state.values.referenceRevisionId
  );
  const selectedPalette = useSelector(
    form.store,
    (state) => state.values.paletteId
  );
  const preview = useReferencePreview(jobs, projectId, revisionId);
  const referenceReady =
    revisionId === null ||
    (preview.isSuccess && preview.fetchStatus === "idle");
  const paletteReady =
    selectedPalette === null ||
    palettes.some((palette) => palette.id === selectedPalette);
  return (
    <form
      className="@container flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (!save.isPending && referenceReady && paletteReady) {
          void form.handleSubmit();
        }
      }}
    >
      <div className="space-y-1">
        <h3 className="text-subhead font-semibold">Create a Style Profile</h3>
        <p className="text-caption text-workbench-muted-text">
          <span>No saved Style Profile yet.</span> Give your style a name and
          describe how assets should look.
        </p>
      </div>
      <form.Field name="name">
        {(field) => (
          <Field>
            <FieldLabel htmlFor="style-profile-name">
              Style Profile name
            </FieldLabel>
            <Input
              id="style-profile-name"
              placeholder="e.g. Alevli"
              value={field.state.value}
              disabled={save.isPending}
              onChange={(event) => {
                save.reset();
                field.handleChange(event.target.value);
              }}
            />
          </Field>
        )}
      </form.Field>
      <form.Field name="rules">
        {(field) => (
          <Field>
            <FieldLabel htmlFor="style-profile-rules">Written rules</FieldLabel>
            <Textarea
              id="style-profile-rules"
              placeholder="e.g. Warm outlines, strong silhouettes"
              value={field.state.value}
              disabled={save.isPending}
              onChange={(event) => {
                save.reset();
                field.handleChange(event.target.value);
              }}
            />
          </Field>
        )}
      </form.Field>
      <div className="grid min-w-0 gap-3 @sm:grid-cols-2">
        <form.Field name="artType">
          {(field) => (
            <Field>
              <FieldLabel htmlFor="style-profile-art-type">
                Profile art type
              </FieldLabel>
              <NativeSelect
                id="style-profile-art-type"
                className="w-full"
                value={field.state.value}
                disabled={save.isPending}
                onChange={(event) => {
                  save.reset();
                  field.handleChange(
                    event.target.value === "hd" ? "hd" : "pixelArt"
                  );
                }}
              >
                <NativeSelectOption value="pixelArt">
                  Pixel art
                </NativeSelectOption>
                <NativeSelectOption value="hd">HD</NativeSelectOption>
              </NativeSelect>
            </Field>
          )}
        </form.Field>
        <form.Field name="paletteId">
          {(field) => {
            const selected = palettes.find(
              (palette) => palette.id === field.state.value
            );
            return (
              <Field>
                <FieldLabel htmlFor="style-profile-palette">
                  Profile palette
                </FieldLabel>
                <NativeSelect
                  id="style-profile-palette"
                  className="w-full"
                  value={field.state.value ?? ""}
                  disabled={save.isPending}
                  onChange={(event) => {
                    save.reset();
                    field.handleChange(event.target.value || null);
                    if (!event.target.value) {
                      form.setFieldValue("paletteLock", false);
                    }
                  }}
                >
                  <NativeSelectOption value="">No palette</NativeSelectOption>
                  {palettes.map((palette) => (
                    <NativeSelectOption key={palette.id} value={palette.id}>
                      {palette.name}
                    </NativeSelectOption>
                  ))}
                </NativeSelect>
                {selected && <ProfilePalette palette={selected} />}
              </Field>
            );
          }}
        </form.Field>
      </div>
      <form.Field name="paletteLock">
        {(field) => (
          <Field orientation="horizontal">
            <Checkbox
              id="style-profile-lock"
              checked={field.state.value}
              disabled={save.isPending || selectedPalette === null}
              onCheckedChange={(checked) => {
                save.reset();
                field.handleChange(checked);
              }}
            />
            <FieldLabel htmlFor="style-profile-lock">
              Profile Palette Lock
            </FieldLabel>
          </Field>
        )}
      </form.Field>
      <form.Field name="referenceRevisionId">
        {(field) => (
          <Field>
            <FieldLabel htmlFor="style-profile-reference">
              Profile reference
            </FieldLabel>
            <NativeSelect
              id="style-profile-reference"
              className="w-full"
              value={field.state.value ?? ""}
              disabled={save.isPending}
              onChange={(event) => {
                save.reset();
                field.handleChange(event.target.value || null);
              }}
            >
              <NativeSelectOption value="">No reference</NativeSelectOption>
              {generationRecords.map(
                (record) =>
                  record.approvedRevision && (
                    <NativeSelectOption
                      key={record.resultId}
                      value={record.approvedRevision.revisionId}
                    >
                      {record.imagePath} · Revision{" "}
                      {record.approvedRevision.revisionId}
                    </NativeSelectOption>
                  )
              )}
            </NativeSelect>
            {revisionId !== null && (
              <ProfileReference
                revisionId={revisionId}
                data={referenceReady ? preview.data : undefined}
                unavailable={preview.isError}
              />
            )}
          </Field>
        )}
      </form.Field>
      {save.isError && (
        <p role="alert">
          {errorMessage(save.error, "Could not save the Style Profile. Retry.")}
        </p>
      )}
      <form.Subscribe selector={(state) => state.canSubmit}>
        {(canSubmit) => (
          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="submit"
              disabled={
                save.isPending || !referenceReady || !paletteReady || !canSubmit
              }
            >
              {save.isPending ? "Saving Style Profile…" : "Save Style Profile"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={save.isPending}
              onClick={() => {
                save.reset();
                form.reset();
              }}
            >
              Cancel Style Profile draft
            </Button>
          </div>
        )}
      </form.Subscribe>
    </form>
  );
}

export function SavedStyleProfile({
  styles,
  jobs,
  projectId,
  generationRecords,
}: {
  styles: Styles;
  jobs: Jobs;
  projectId: string;
  generationRecords: Records;
}) {
  const profile = useQuery(
    styles.getStyleProfile.queryOptions({
      input: { projectId },
      networkMode: "always",
      retry: false,
    })
  );
  const palettes = useQuery(
    styles.listPalettes.queryOptions({
      input: { projectId },
      networkMode: "always",
      retry: false,
    })
  );
  const available =
    palettes.isFetchedAfterMount && palettes.isSuccess ? palettes.data : [];
  return (
    <section aria-label="Style Profile" className="min-w-0">
      <Card>
        <CardHeader>
          <CardTitle>
            <h2>Style Profile</h2>
          </CardTitle>
          <CardDescription>
            Reuse art direction in any generation job; saving is local.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex flex-col gap-3">
          {!profile.isFetchedAfterMount && (
            <output>Reading Style Profile…</output>
          )}
          {profile.isFetchedAfterMount && profile.isError && (
            <div className="space-y-2">
              <p role="alert">
                {errorMessage(
                  profile.error,
                  "Could not read the Style Profile."
                )}
              </p>
              <Button
                variant="secondary"
                onClick={() => {
                  void profile.refetch();
                }}
              >
                Retry Style Profile
              </Button>
            </div>
          )}
          {palettes.isFetchedAfterMount && palettes.isError && (
            <p role="alert">Could not read palettes for Style Profile.</p>
          )}
          {profile.isFetchedAfterMount &&
            profile.isSuccess &&
            (profile.data === null ? (
              <ProfileDraft
                styles={styles}
                jobs={jobs}
                projectId={projectId}
                generationRecords={generationRecords}
                palettes={available}
              />
            ) : (
              <SavedProfile
                profile={profile.data}
                palettes={available}
                jobs={jobs}
                projectId={projectId}
                generationRecords={generationRecords}
              />
            ))}
        </CardContent>
      </Card>
    </section>
  );
}
