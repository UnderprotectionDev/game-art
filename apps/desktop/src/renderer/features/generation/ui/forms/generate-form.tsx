import type { Project, StartJob } from "@gameartcraft/contracts";
import {
  jobErrorSchema,
  jobErrors,
  startJobInputSchema,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Field, FieldLabel } from "@gameartcraft/ui/components/field";
import { Input } from "@gameartcraft/ui/components/input";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";
import { Textarea } from "@gameartcraft/ui/components/textarea";
import { ORPCError } from "@orpc/client";
import { useForm, useSelector } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../../ipc/client";
import {
  GenerationSettingsFields,
  pixelArtTargetSize,
} from "../components/generation-settings-fields";

type JobsQueryUtils = CoreQueryUtils["jobs"];

const inputSchema = startJobInputSchema.omit({
  requestId: true,
  projectId: true,
});

const defaultValues: Omit<StartJob, "requestId" | "projectId"> = {
  prompt: "",
  candidateCount: 4,
  settings: {
    artType: "pixelArt",
    targetSize: { ...pixelArtTargetSize },
    grid: "auto",
    transparentBackground: true,
  },
};

function ReferencePreview({
  unavailable,
  data,
}: {
  unavailable: boolean;
  data: string | undefined;
}) {
  if (unavailable) {
    return (
      <p role="alert">
        The approved Revision is unavailable. Select another reference or remove
        it.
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
      <p className="text-caption text-workbench-muted-text">
        Approved Revision · unchanged by generation
      </p>
    </div>
  );
}

export function GenerateForm({
  jobs,
  projectId,
  canGenerate,
  generationRecords,
}: {
  jobs: JobsQueryUtils;
  projectId: string;
  canGenerate: boolean;
  generationRecords: Project["generationRecords"];
}) {
  const queries = useQueryClient();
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
    validators: { onMount: inputSchema, onChange: inputSchema },
    onSubmit: ({ value }) => {
      const { referenceRevisionId, ...fields } = inputSchema.parse(value);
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
      const input =
        referenceRevisionId === undefined
          ? fields
          : { ...fields, referenceRevisionId };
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
  const revisionId = useSelector(
    form.store,
    (state) => state.values.referenceRevisionId
  );
  const preview = useQuery(
    jobs.referencePreview.queryOptions({
      input: { projectId, revisionId: revisionId ?? "" },
      enabled: revisionId !== undefined,
      networkMode: "always",
      retry: false,
    })
  );
  const referenceSelected = revisionId !== undefined;
  const referenceReady =
    !referenceSelected || (preview.isSuccess && preview.fetchStatus === "idle");
  const code = jobErrorSchema.safeParse(
    start.error instanceof ORPCError ? start.error.code : undefined
  );
  return (
    <form
      className="@container flex min-w-0 flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (canGenerate && !start.isPending && referenceReady) {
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
      {(referenceSelected ||
        generationRecords.some((record) => record.approvedRevision)) && (
        <form.Field name="referenceRevisionId">
          {(field) => (
            <Field>
              <FieldLabel htmlFor="generation-reference">
                Approved Revision Reference (optional)
              </FieldLabel>
              <NativeSelect
                id="generation-reference"
                value={field.state.value ?? ""}
                onChange={(event) => {
                  field.handleChange(event.target.value || undefined);
                }}
                onBlur={field.handleBlur}
                disabled={!canGenerate || start.isPending}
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
              {referenceSelected && (
                <ReferencePreview
                  unavailable={preview.isError}
                  data={referenceReady ? preview.data : undefined}
                />
              )}
            </Field>
          )}
        </form.Field>
      )}
      <form.Field name="settings">
        {(field) => (
          <GenerationSettingsFields
            settings={field.state.value}
            onChange={field.handleChange}
            disabled={!canGenerate || start.isPending}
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
              !canSubmit || !canGenerate || start.isPending || !referenceReady
            }
          >
            {start.isPending ? "Starting generation…" : "Generate candidates"}
          </Button>
        )}
      </form.Subscribe>
    </form>
  );
}
