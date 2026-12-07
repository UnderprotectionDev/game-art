import {
  jobErrorSchema,
  jobErrors,
  startJobInputSchema,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Field, FieldLabel } from "@gameartcraft/ui/components/field";
import { Input } from "@gameartcraft/ui/components/input";
import { Textarea } from "@gameartcraft/ui/components/textarea";
import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../../ipc/client";

type JobsQueryUtils = CoreQueryUtils["jobs"];

const inputSchema = startJobInputSchema.omit({
  requestId: true,
  projectId: true,
});

export function GenerateForm({
  jobs,
  projectId,
  canGenerate,
}: {
  jobs: JobsQueryUtils;
  projectId: string;
  canGenerate: boolean;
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
    defaultValues: { prompt: "", candidateCount: 4 },
    validators: { onMount: inputSchema, onChange: inputSchema },
    onSubmit: ({ value }) => {
      // A retry of an unacknowledged transport request keeps its request ID.
      const previous = start.variables;
      const requestId =
        start.isError &&
        previous?.projectId === projectId &&
        previous.prompt === value.prompt &&
        previous.candidateCount === value.candidateCount
          ? previous.requestId
          : crypto.randomUUID();
      start.mutate({ ...value, projectId, requestId });
    },
  });
  const code = jobErrorSchema.safeParse(
    start.error instanceof ORPCError ? start.error.code : undefined
  );
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (canGenerate && !start.isPending) {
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
            disabled={!canSubmit || !canGenerate || start.isPending}
          >
            {start.isPending ? "Starting generation…" : "Generate candidates"}
          </Button>
        )}
      </form.Subscribe>
    </form>
  );
}
