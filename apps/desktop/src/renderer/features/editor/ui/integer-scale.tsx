import {
  applyIntegerScaleInputSchema,
  integerScaleErrors,
  integerScaleErrorSchema,
} from "@gameartcraft/contracts";
import type { Candidate, IntegerScaleResult } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Field, FieldLabel } from "@gameartcraft/ui/components/field";
import { Input } from "@gameartcraft/ui/components/input";
import { ORPCError } from "@orpc/client";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useId } from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { numericValue } from "../../image-viewer/store/grid-settings";
import { ImageViewer } from "../../image-viewer/ui/image-viewer";

type Editing = Pick<
  CoreQueryUtils["editing"],
  "applyIntegerScale" | "listIntegerScaleResults" | "integerScalePreview"
>;
interface Approval {
  renderApproval?: (candidate: Candidate, png: string) => ReactNode;
  approvedCandidateIds?: ReadonlySet<string>;
}

function message(error: unknown, fallback: string) {
  const code = integerScaleErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? integerScaleErrors[code.data].message : fallback;
}

function ScaledResult({
  editing,
  projectId,
  result,
  renderApproval,
  approvedCandidateIds,
}: Approval & {
  editing: Editing;
  projectId: string;
  result: IntegerScaleResult;
}) {
  const { candidate, settings } = result;
  const preview = useQuery(
    editing.integerScalePreview.queryOptions({
      input: { projectId, resultId: candidate.resultId },
      networkMode: "always",
      retry: false,
    })
  );
  return (
    <figure className="border-workbench-divider rounded-card space-y-2 border p-3">
      <figcaption className="space-y-1">
        <p>
          {approvedCandidateIds?.has(candidate.resultId) === true
            ? "Approved as Revision"
            : "Pending approval"}
        </p>
        {preview.isFetchedAfterMount && preview.isSuccess && (
          <>
            <p>
              Scaled result {candidate.width} × {candidate.height} px
            </p>
            <output>
              Verified {settings.factor} × {settings.factor} RGBA blocks
            </output>
          </>
        )}
        <p className="text-caption break-all">Result: {candidate.imagePath}</p>
      </figcaption>
      {!preview.isFetchedAfterMount && <output>Loading scaled result…</output>}
      {preview.isFetchedAfterMount && preview.isError && (
        <p role="alert">Saved scaled result preview unavailable.</p>
      )}
      {preview.isFetchedAfterMount && preview.isSuccess && (
        <>
          <ImageViewer
            width={candidate.width}
            height={candidate.height}
            src={preview.data}
            label="Scaled result view"
            canvasLabel="Integer scale result preview"
            identity={candidate.resultId}
          />
          {renderApproval?.(candidate, preview.data)}
        </>
      )}
    </figure>
  );
}

export function IntegerScaleControls({
  editing,
  projectId,
  candidate,
  renderApproval,
  approvedCandidateIds,
}: Approval & {
  editing: Editing;
  projectId: string;
  candidate: Candidate;
}) {
  const store = useCreateStore({ factor: "2" });
  const factor = useSelector(store, (state) => state.factor);
  const id = useId();
  const client = useQueryClient();
  const identity = { projectId, resultId: candidate.resultId };
  const listOptions = editing.listIntegerScaleResults.queryOptions({
    input: identity,
    networkMode: "always",
    retry: false,
  });
  const results = useQuery(listOptions);
  const apply = useMutation(
    editing.applyIntegerScale.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await client.invalidateQueries({ queryKey: listOptions.queryKey });
      },
    })
  );
  const request = applyIntegerScaleInputSchema.safeParse({
    ...identity,
    factor: numericValue(factor),
  });
  return (
    <section
      aria-label="Integer scale"
      className="border-workbench-divider space-y-3 border-t pt-3"
    >
      <p className="font-medium">Integer scale</p>
      <p className="text-caption">
        Corrected Candidate {candidate.width} × {candidate.height} px
      </p>
      <p className="text-caption">
        Nearest pixel repetition — no new detail. Source and grid result stay
        unchanged.
      </p>
      <form
        className="space-y-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (request.success && !apply.isPending) {
            apply.mutate(request.data);
          }
        }}
      >
        <Field>
          <FieldLabel htmlFor={id}>Integer scale factor</FieldLabel>
          <Input
            id={id}
            type="number"
            min={2}
            max={16_384}
            step={1}
            value={factor}
            disabled={apply.isPending}
            onChange={(event) => {
              apply.reset();
              store.setState(() => ({ factor: event.target.value }));
            }}
          />
        </Field>
        {request.success ? (
          <p>
            Target {candidate.width * request.data.factor} ×{" "}
            {candidate.height * request.data.factor} px
          </p>
        ) : (
          <p role="alert">Enter a whole-number scale factor of at least 2.</p>
        )}
        <Button type="submit" disabled={!request.success || apply.isPending}>
          {apply.isPending ? "Scaling…" : "Apply integer scale"}
        </Button>
      </form>
      {apply.isError && (
        <p role="alert">
          {message(apply.error, "Could not scale the Candidate.")}
        </p>
      )}
      {apply.isSuccess && <output>Integer scale saved.</output>}
      {results.isFetchedAfterMount && results.isError && (
        <p role="alert">
          {message(results.error, "Could not read scaled results.")}
        </p>
      )}
      {results.isFetchedAfterMount &&
        results.isSuccess &&
        results.data.map((result) => (
          <ScaledResult
            key={result.candidate.resultId}
            editing={editing}
            projectId={projectId}
            result={result}
            renderApproval={renderApproval}
            approvedCandidateIds={approvedCandidateIds}
          />
        ))}
    </section>
  );
}
