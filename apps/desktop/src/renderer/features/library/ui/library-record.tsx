import type { LibraryRecord } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@gameartcraft/ui/components/collapsible";
import { PreviewWell } from "@gameartcraft/ui/components/preview-well";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@gameartcraft/ui/components/table";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@gameartcraft/ui/components/tabs";
import { ORPCError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { Fragment } from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { useGalleryPreview } from "./gallery-preview";

type Catalog = CoreQueryUtils["library"];
type Step = LibraryRecord["steps"][number];
type Generation = NonNullable<LibraryRecord["generation"]>;
type Reference = NonNullable<Generation["sentReferences"]>[number];
interface ProjectProps {
  catalog: Catalog;
  projectId: string;
}

function label(value: string) {
  const spaced = value
    .replaceAll(/(?<lower>[a-z])(?<upper>[A-Z])/gu, "$<lower> $<upper>")
    .replaceAll("-", " ");
  return spaced.slice(0, 1).toUpperCase() + spaced.slice(1).toLowerCase();
}

function formatValue(value: unknown, fallback = "Not recorded") {
  if (value === null || value === undefined) {
    return fallback;
  }
  return typeof value === "string" ? value : JSON.stringify(value);
}
function RecordFields({
  fields,
}: {
  fields: readonly (readonly [string, string | number | null | undefined])[];
}) {
  return (
    <dl className="library-details">
      {fields.map(([name, value]) =>
        value === null || value === undefined ? null : (
          <Fragment key={name}>
            <dt>{name}</dt>
            <dd className="whitespace-pre-wrap">{value}</dd>
          </Fragment>
        )
      )}
    </dl>
  );
}

interface RecordPreviewProps extends ProjectProps {
  resultId: string;
  alt: string;
  artifact?: "source";
}

function RecordPreview({
  catalog,
  projectId,
  resultId,
  alt,
  artifact,
}: RecordPreviewProps) {
  const preview = useGalleryPreview(catalog, projectId, resultId, artifact);
  if (!preview.isFetchedAfterMount) {
    return <output>Loading saved preview…</output>;
  }
  if (!preview.isSuccess) {
    return <p role="alert">{alt} unavailable.</p>;
  }
  return <PreviewWell src={preview.data} alt={alt} showTransparency />;
}

function PreviewDisclosure({
  trigger,
  ...preview
}: RecordPreviewProps & { trigger: string }) {
  return (
    <Collapsible>
      <CollapsibleTrigger render={<Button variant="secondary" size="sm" />}>
        {trigger}
      </CollapsibleTrigger>
      <CollapsibleContent className="pt-2">
        <RecordPreview {...preview} />
      </CollapsibleContent>
    </Collapsible>
  );
}

function LineageStep({
  step,
  selected,
  catalog,
  projectId,
}: ProjectProps & { step: Step; selected: boolean }) {
  const { local, result, revision } = step;
  const origins = {
    ai: "AI Candidate",
    import: "Imported copy",
    local: "Local Candidate",
  };
  const name =
    revision && step.kind !== "import"
      ? "Approved Revision"
      : origins[step.kind];
  return (
    <>
      <p className="font-semibold">
        {name}
        {selected ? " · Selected" : ""}
      </p>
      <RecordFields
        fields={[
          ["Result ID", result.resultId],
          ["Asset ID", revision?.assetId],
          ["Revision ID", revision?.revisionId],
          ["Operation", local ? label(local.operation) : null],
        ]}
      />
      {!selected && (
        <PreviewDisclosure
          catalog={catalog}
          projectId={projectId}
          resultId={result.resultId}
          trigger={`Preview ${name}`}
          alt={`Saved ${name} preview`}
        />
      )}
      {local && (
        <details className="space-y-2">
          <summary className="cursor-pointer">Local operation details</summary>
          <RecordFields
            fields={[
              ["Algorithm version", local.algorithmVersion],
              ["Local Seed", local.localSeed ?? "Not recorded"],
              ["Selection ID", local.selectionId],
              ["Selection SHA-256", local.selectionSha256],
              ["Output SHA-256", result.sha256],
              ...Object.entries(local.parameters).map(
                ([key, value]) => [label(key), formatValue(value)] as const
              ),
            ]}
          />
        </details>
      )}
    </>
  );
}

function GenerationSettings({ generation }: { generation: Generation }) {
  const { requestedSettings, sentSettings, actualSettings } = generation;
  const fields = new Set([
    ...Object.keys(requestedSettings),
    ...Object.keys(sentSettings),
    ...Object.keys(actualSettings),
  ]);
  return (
    <details className="space-y-2" open>
      <summary className="cursor-pointer font-semibold">
        Generation settings
      </summary>
      {fields.size > 0 ? (
        <Table
          aria-label="Generation settings"
          className="text-caption table-fixed [&_td]:px-1 [&_td]:wrap-anywhere [&_td]:whitespace-normal [&_th]:px-1 [&_th]:wrap-anywhere [&_th]:whitespace-normal"
        >
          <TableHeader>
            <TableRow>
              <TableHead scope="col">Setting</TableHead>
              <TableHead scope="col">Asked</TableHead>
              <TableHead scope="col">Sent</TableHead>
              <TableHead scope="col">Verified</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {[...fields].map((field) => (
              <TableRow key={field}>
                <TableHead scope="row">{label(field)}</TableHead>
                <TableCell>{formatValue(requestedSettings[field])}</TableCell>
                <TableCell>{formatValue(sentSettings[field])}</TableCell>
                <TableCell>
                  {formatValue(actualSettings[field], "Unknown")}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      ) : (
        <p>No settings recorded.</p>
      )}
    </details>
  );
}

function ReferenceGroup({
  name,
  references,
  catalog,
  projectId,
}: ProjectProps & {
  name: "Sent references" | "Used references";
  references: Reference[] | null;
}) {
  const sent = name === "Sent references";
  return (
    <div className="space-y-1">
      <h5 className="font-semibold">{name}</h5>
      {references === null && <p>{sent ? "Not recorded" : "Not verified"}</p>}
      {references?.length === 0 && (
        <p>{sent ? "None sent" : "None reported by provider"}</p>
      )}
      {references?.map((reference) => (
        <div
          key={`${reference.role}-${reference.sourceId}-${reference.sourceVersion}`}
          className="space-y-2"
        >
          <RecordFields
            fields={[
              ["Role", label(reference.role)],
              ["Asset ID", reference.assetId],
              ["Revision ID", reference.revisionId],
              ["Source ID", reference.sourceId],
              ["Source version", reference.sourceVersion],
              ["Input SHA-256", reference.sha256],
            ]}
          />
          {reference.resultId === null ? (
            <p>Saved reference preview unavailable.</p>
          ) : (
            <PreviewDisclosure
              catalog={catalog}
              projectId={projectId}
              resultId={reference.resultId}
              trigger={
                sent ? "Preview sent reference" : "Preview used reference"
              }
              alt="Saved reference preview"
            />
          )}
        </div>
      ))}
    </div>
  );
}

function GenerationDetails({
  generation,
  catalog,
  projectId,
}: ProjectProps & { generation: Generation }) {
  return (
    <section className="border-workbench-divider space-y-3 border-t pt-3">
      <h4 className="font-semibold">AI generation</h4>
      <div>
        <p className="text-caption text-workbench-muted-text">Prompt</p>
        <p className="wrap-anywhere whitespace-pre-wrap">{generation.prompt}</p>
      </div>
      <GenerationSettings generation={generation} />
      <ReferenceGroup
        name="Sent references"
        references={generation.sentReferences}
        catalog={catalog}
        projectId={projectId}
      />
      <ReferenceGroup
        name="Used references"
        references={generation.usedReferences}
        catalog={catalog}
        projectId={projectId}
      />
      <details className="space-y-2">
        <summary className="cursor-pointer">Technical evidence</summary>
        <RecordFields
          fields={[
            ["Generation result ID", generation.resultId],
            ["Generation Job ID", generation.jobId],
            ["Candidate Slot ID", generation.slotId],
            ["Generation Attempt ID", generation.attemptId],
            ["Provider", generation.provider],
            ["Binary version", generation.binaryVersion],
            ["Protocol version", generation.protocolVersion],
            ["Thread ID", generation.threadId ?? "Not recorded"],
            ["Turn ID", generation.turnId ?? "Not recorded"],
            ["Tool ID", generation.toolId ?? "Not recorded"],
            [
              "Palette Lock preparation",
              generation.preparation ? label(generation.preparation) : null,
            ],
            ["Palette Lock algorithm", generation.paletteLockAlgorithmVersion],
          ]}
        />
      </details>
    </section>
  );
}

function RecordContent({
  detail,
  catalog,
  projectId,
}: ProjectProps & { detail: LibraryRecord }) {
  const [selected] = detail.steps;
  const { generation, source } = detail;
  const { result } = selected;

  return (
    <>
      <RecordPreview
        catalog={catalog}
        projectId={projectId}
        resultId={result.resultId}
        alt="Selected result preview"
      />
      <RecordFields
        fields={[
          ["Approval", selected.revision ? "Approved" : "Pending approval"],
          ["Actual size", `${result.width} × ${result.height} px`],
          [
            "Target Size",
            selected.targetSize
              ? `${selected.targetSize.width} × ${selected.targetSize.height} px`
              : "Not recorded",
          ],
          [
            "Generation artifact at publication",
            generation ? "Verified PNG" : null,
          ],
          [
            "Turn status",
            generation ? label(generation.turnStatus ?? "Unknown") : null,
          ],
          [
            "Failure reason",
            typeof generation?.errorReason === "string"
              ? label(generation.errorReason)
              : null,
          ],
        ]}
      />
      {generation && (
        <GenerationDetails
          generation={generation}
          catalog={catalog}
          projectId={projectId}
        />
      )}
      <section className="border-workbench-divider space-y-2 border-t pt-3">
        <h4 className="font-semibold">Lineage</h4>
        <RecordFields
          fields={[
            ["Source ID", source.sourceId],
            ["Original Source", source.imagePath],
            ["Correction parent", selected.correctionParent?.revisionId],
            ["Parent Asset ID", selected.correctionParent?.assetId],
          ]}
        />
        <PreviewDisclosure
          catalog={catalog}
          projectId={projectId}
          resultId={result.resultId}
          artifact="source"
          trigger="Preview original Source"
          alt="Original Source preview"
        />
        <ol className="space-y-2">
          {detail.steps.toReversed().map((step) => (
            <li
              key={step.result.resultId}
              className="border-workbench-divider rounded-card space-y-2 border p-2"
            >
              <LineageStep
                step={step}
                selected={step === selected}
                catalog={catalog}
                projectId={projectId}
              />
            </li>
          ))}
        </ol>
      </section>
      <details className="border-workbench-divider space-y-2 border-t pt-3">
        <summary className="cursor-pointer">File details</summary>
        <RecordFields
          fields={[
            ["Schema version", selected.schemaVersion],
            ["Result file", result.imagePath],
            ["Record file", result.recordPath],
            ["Alpha channel", result.hasAlpha ? "Present" : "Absent"],
            ["Source SHA-256", source.sha256],
            ["Result SHA-256", result.sha256],
          ]}
        />
      </details>
    </>
  );
}

function RecordPanel({
  catalog,
  projectId,
  resultId,
}: ProjectProps & { resultId: string }) {
  const query = useQuery(
    catalog.record.queryOptions({
      input: { projectId, resultId },
      networkMode: "always",
      retry: false,
    })
  );
  return (
    <article
      aria-label="Generation Record"
      className="border-workbench-divider rounded-card min-w-0 space-y-3 border p-3"
    >
      <h3 className="text-subhead font-semibold">Generation Record</h3>
      {!query.isFetchedAfterMount && (
        <output>Loading Generation Record…</output>
      )}
      {query.isFetchedAfterMount && query.isError && (
        <>
          <p role="alert">
            {query.error instanceof ORPCError &&
            query.error.code === "PROJECT_REQUIRED"
              ? "Open the Project to inspect its Generation Record."
              : "Could not verify the Generation Record. Check the saved project files."}
          </p>
          <Button
            variant="secondary"
            size="sm"
            disabled={query.isFetching}
            onClick={() => {
              void query.refetch();
            }}
          >
            Retry
          </Button>
        </>
      )}
      {query.isFetchedAfterMount && query.isSuccess && (
        <RecordContent
          detail={query.data}
          catalog={catalog}
          projectId={projectId}
        />
      )}
    </article>
  );
}

export function LibraryDetailTabs({
  children,
  catalog,
  projectId,
  resultId,
}: ProjectProps & { children: ReactNode; resultId: string }) {
  return (
    <Tabs defaultValue="preview">
      <TabsList aria-label="Result details">
        <TabsTrigger value="preview">Preview</TabsTrigger>
        <TabsTrigger value="record">Record</TabsTrigger>
      </TabsList>
      <TabsContent value="preview" keepMounted>
        {children}
      </TabsContent>
      <TabsContent value="record">
        <RecordPanel
          catalog={catalog}
          projectId={projectId}
          resultId={resultId}
        />
      </TabsContent>
    </Tabs>
  );
}
