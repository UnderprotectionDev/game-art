import { colorVariantInputSchema } from "@gameartcraft/contracts";
import type { GenerationJob, LibraryRecord } from "@gameartcraft/contracts";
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
import { ORPCError } from "@orpc/client";
import { skipToken, useQuery } from "@tanstack/react-query";
import { ArrowRightIcon, FileWarningIcon } from "lucide-react";
import { Fragment, useState } from "react";

import { fileManager } from "../../../file-manager";
import type { CoreQueryUtils } from "../../../ipc/client";
import { dims, shortId } from "../../editor/ui/workspace/editor-env";
import { jobListOptions } from "../../jobs/ui/job-queries";
import { useGalleryPreview } from "./gallery-preview";
import { LibraryCard } from "./library-card";

type Catalog = CoreQueryUtils["library"];
type Step = LibraryRecord["steps"][number];
type Generation = NonNullable<LibraryRecord["generation"]>;
type Reference = NonNullable<Generation["sentReferences"]>[number];
interface ProjectProps {
  catalog: Catalog;
  projectId: string;
}

/** Long hashes read as a short head…tail pair; the full value stays in the title. */
function shortSha(sha: string) {
  return sha.length > 16 ? `${sha.slice(0, 6)}…${sha.slice(-6)}` : sha;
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
  if (typeof value === "string") {
    return value;
  }
  if (
    typeof value === "object" &&
    "width" in value &&
    "height" in value &&
    typeof value.width === "number" &&
    typeof value.height === "number"
  ) {
    return `${value.width} × ${value.height} px`;
  }
  return JSON.stringify(value);
}

/** Keeps long recorded parameters readable; the exact value stays in the title. */
function summarizeValue(value: unknown): { text: string; full?: string } {
  if (Array.isArray(value)) {
    return {
      text: `${value.length} recorded ${value.length === 1 ? "entry" : "entries"}`,
      full: JSON.stringify(value),
    };
  }
  if (typeof value === "string" && /^[0-9a-f]{64}$/iu.test(value)) {
    return { text: shortSha(value), full: value };
  }
  if (
    typeof value === "string" &&
    /^[0-9a-f]{8}-[0-9a-f-]{27}$/iu.test(value)
  ) {
    return { text: `${value.slice(0, 8)}…`, full: value };
  }
  const text = formatValue(value);
  return text.length > 96
    ? { text: `${text.slice(0, 93)}…`, full: text }
    : { text };
}
function RecordFields({
  fields,
  compact = false,
}: {
  compact?: boolean;
  fields: readonly (readonly [string, string | number | null | undefined])[];
}) {
  return (
    <dl className="library-details" data-compact={compact}>
      {fields.map(([name, value]) =>
        value === null || value === undefined ? null : (
          <Fragment key={name}>
            <dt>{name}</dt>
            <dd
              title={compact ? String(value) : undefined}
              className="whitespace-pre-wrap"
            >
              {value}
            </dd>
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
  return fields.size > 0 ? (
    <Table aria-label="Generation settings">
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
      <h4 className="font-semibold">{name}</h4>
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

interface RecordActions {
  onJob?: (jobId: string) => void;
  onRelated?: (revisionId: string) => void;
  onShowFolder?: () => void;
  onPreview?: () => void;
  relatedRevisionIds?: string[];
}

function lineageLabel(step: Step) {
  if (step.revision) {
    return `${shortId("A", step.revision.assetId)} / ${shortId("R", step.revision.revisionId)}`;
  }
  return shortId("C", step.result.resultId);
}

function LineageThumbnail({
  catalog,
  projectId,
  resultId,
  artifact,
  alt,
}: RecordPreviewProps) {
  const preview = useGalleryPreview(catalog, projectId, resultId, artifact);
  return (
    <span className="record-step-thumbnail">
      {preview.isSuccess ? <img src={preview.data} alt={alt} /> : null}
      {preview.isError ? (
        <>
          <FileWarningIcon aria-hidden="true" />
          <span className="sr-only">{alt} unavailable.</span>
        </>
      ) : null}
    </span>
  );
}

function lineageStepTitle(step: Step) {
  if (step.revision) {
    return "Approved Revision";
  }
  if (step.local) {
    return label(step.local.operation);
  }
  return step.kind === "ai" ? "AI Candidate" : "Imported PNG";
}

function RecordLineage({
  detail,
  projectId,
  catalog,
  selection,
  onSelect,
}: ProjectProps & {
  detail: LibraryRecord;
  selection: string;
  onSelect: (value: string) => void;
}) {
  return (
    <section className="record-lineage" aria-label="Lineage">
      <div className="record-lineage-run">
        <Button
          variant="ghost"
          size={null}
          className="record-step"
          aria-pressed={selection === "source"}
          onClick={() => {
            onSelect("source");
          }}
        >
          <LineageThumbnail
            catalog={catalog}
            projectId={projectId}
            resultId={detail.steps[0].result.resultId}
            artifact="source"
            alt="Original Source preview"
          />
          <strong title={detail.source.sourceId}>
            {shortId("SRC", detail.source.sourceId)}
          </strong>
          <span>Original Source · preserved</span>
        </Button>
        {detail.steps.toReversed().map((step) => (
          <Fragment key={step.result.resultId}>
            <ArrowRightIcon className="record-step-arrow" aria-hidden="true" />
            <Button
              variant="ghost"
              size={null}
              className="record-step"
              aria-pressed={selection === step.result.resultId}
              onClick={() => {
                onSelect(step.result.resultId);
              }}
            >
              <LineageThumbnail
                catalog={catalog}
                projectId={projectId}
                resultId={step.result.resultId}
                alt={`${lineageLabel(step)} preview`}
              />
              <strong>{lineageLabel(step)}</strong>
              <span>
                {lineageStepTitle(step)}
                {step.revision === null && step.kind === "import"
                  ? " · approval pending"
                  : ""}
              </span>
            </Button>
          </Fragment>
        ))}
      </div>
    </section>
  );
}

function rgbLabel(rgb: readonly number[]) {
  return `#${rgb.map((value) => value.toString(16).padStart(2, "0")).join("")}`;
}

function savedMappings(local: NonNullable<Step["local"]>) {
  if (local.operation === "colorVariant") {
    const parsed = colorVariantInputSchema.shape.mappings.safeParse(
      local.parameters.mappings
    );
    return parsed.success
      ? parsed.data.map(
          ({ source, target }) => [rgbLabel(source), rgbLabel(target)] as const
        )
      : [];
  }
  const { mapping } = local.parameters;
  if (
    local.operation !== "palette-map" ||
    mapping === null ||
    typeof mapping !== "object" ||
    Array.isArray(mapping)
  ) {
    return [];
  }
  const hex = /^#[0-9a-f]{6}$/iu;
  return Object.entries(mapping).flatMap(([from, to]) =>
    typeof to === "string" && hex.test(from) && hex.test(to)
      ? [[from, to] as const]
      : []
  );
}

function ColorMappings({ local }: { local: NonNullable<Step["local"]> }) {
  const pairs = savedMappings(local);
  if (pairs.length === 0) {
    return null;
  }
  return (
    <Table aria-label="Saved color mappings">
      <TableHeader>
        <TableRow>
          <TableHead scope="col">From</TableHead>
          <TableHead scope="col">To</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {pairs.map(([from, to]) => (
          <TableRow key={from}>
            <TableCell>
              <span
                className="record-color-chip"
                style={{ backgroundColor: from }}
              />
              {from}
            </TableCell>
            <TableCell>
              <span
                className="record-color-chip"
                style={{ backgroundColor: to }}
              />
              {to}
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

/** A field and its value; the optional third entry is the full value. */
type FieldRow = readonly [string, string, string?];

function FieldTable({
  label: name,
  values,
}: {
  label: string;
  values: readonly FieldRow[];
}) {
  return (
    <Table aria-label={name}>
      <TableHeader>
        <TableRow>
          <TableHead scope="col">Field</TableHead>
          <TableHead scope="col">Value</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        {values.map(([field, value, full]) => (
          <TableRow key={field}>
            <TableHead scope="row">{field}</TableHead>
            <TableCell title={full}>{value}</TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}

function LocalRecordDetails({
  step,
  detail,
}: {
  step: Step;
  detail: LibraryRecord;
}) {
  const { local } = step;
  const values: readonly FieldRow[] = local
    ? [
        ["Operation", label(local.operation)],
        ["Algorithm version", local.algorithmVersion],
        ["Local Seed", local.localSeed ?? "Not recorded"],
        ["Selection ID", local.selectionId ?? "Not recorded"],
        [
          "Selection SHA-256",
          local.selectionSha256 === null
            ? "Not recorded"
            : shortSha(local.selectionSha256),
        ],
        ...Object.entries(local.parameters).map(([key, value]): FieldRow => [
          label(key),
          summarizeValue(value).text,
          summarizeValue(value).full,
        ]),
      ]
    : [
        ["Original Source", detail.source.imagePath],
        ["Preserved copy", step.result.imagePath],
        ["Operation", "PNG import"],
        [
          "Actual / Target",
          `${dims(step.result)}${step.result.hasAlpha ? " alpha" : ""} / ${step.targetSize ? dims(step.targetSize) : "Not recorded"}`,
        ],
        ["Source SHA-256", shortSha(detail.source.sha256)],
        ["Output SHA-256", shortSha(step.result.sha256)],
        ["Record schema", `v${step.schemaVersion}`],
      ];
  return (
    <section className="record-settings-section">
      <h2>
        {local
          ? `${lineageLabel(step)} · ${label(local.operation)}`
          : "Local import · preserved source"}
      </h2>
      {local !== null && <ColorMappings local={local} />}
      <FieldTable
        label={local ? "Local operation details" : "Import details"}
        values={values}
      />
    </section>
  );
}

function hasUnknownSettings(generation: Generation) {
  const fields = Object.keys({
    ...generation.requestedSettings,
    ...generation.sentSettings,
    ...generation.actualSettings,
  });
  return fields.some((field) => {
    const value = generation.actualSettings[field];
    return value === undefined || value === null;
  });
}

function generationEvidence(generation: Generation | null) {
  if (generation === null) {
    return [];
  }
  return [
    ["Provider", generation.provider],
    ["Binary", generation.binaryVersion],
    ["Protocol", generation.protocolVersion],
    ["Thread ID", generation.threadId ?? "Not recorded"],
    ["Turn ID", generation.turnId ?? "Not recorded"],
    ["Tool ID", generation.toolId ?? "Not recorded"],
    ["Artifact", "Verified PNG"],
    ["Turn", label(generation.turnStatus ?? "Unknown")],
    ["Failure reason", generation.errorReason],
  ] as const;
}

function RecordEvidence({
  detail,
  step,
  catalog,
  projectId,
  onJob,
  onShowFolder,
}: ProjectProps &
  Pick<RecordActions, "onJob" | "onShowFolder"> & {
    detail: LibraryRecord;
    step: Step;
  }) {
  const { generation, source } = detail;
  const [original] = detail.steps;
  const unknown = generation !== null && hasUnknownSettings(generation);
  return (
    <LibraryCard
      title="Record"
      status={
        generation ? "stored with project" : "local · stored with project"
      }
    >
      {generation && (
        <div className="library-card-section">
          <h3>Generation request</h3>
          <RecordFields
            fields={[
              ["Job", shortId("J", generation.jobId)],
              ["Your description", `saved · ${generation.prompt.length} chars`],
            ]}
          />
          <details className="record-prompt">
            <summary>Show full prompt</summary>
            <p>{generation.prompt}</p>
          </details>
          <details className="record-prompt">
            <summary>Sent instructions</summary>
            <p>{formatValue(generation.sentSettings.prompt)}</p>
          </details>
          <details className="record-evidence">
            <summary>Reference evidence</summary>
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
          </details>
        </div>
      )}
      <div className="library-card-section">
        <h3>{generation ? "Technical evidence" : "Identity"}</h3>
        <RecordFields
          compact
          fields={[
            ["Source", shortId("SRC", source.sourceId)],
            ["Result", lineageLabel(step)],
            ["Record schema", `v${step.schemaVersion}`],
            ["Source SHA-256", shortSha(source.sha256)],
            ["Output SHA-256", shortSha(step.result.sha256)],
            ...generationEvidence(generation),
            ["Approval", original.revision ? "Approved" : "Pending"],
          ]}
        />
        {unknown && (
          <p className="record-unknown">
            Some settings are unknown. The saved record did not verify these
            values.
          </p>
        )}
      </div>
      {(onJob !== undefined || onShowFolder !== undefined) && (
        <div className="library-card-section library-card-actions record-card-actions">
          {generation && onJob !== undefined && (
            <Button
              variant="secondary"
              size="compact"
              onClick={() => {
                onJob(generation.jobId);
              }}
            >
              Open Jobs
            </Button>
          )}
          {onShowFolder && (
            <Button variant="secondary" size="compact" onClick={onShowFolder}>
              Show in {fileManager}
            </Button>
          )}
        </div>
      )}
    </LibraryCard>
  );
}

function SelectedRecordStep({
  detail,
  step,
  selection,
}: {
  detail: LibraryRecord;
  step: Step;
  selection: string;
}) {
  const { generation } = detail;
  if (selection === "source") {
    return (
      <section className="record-settings-section">
        <h2>Original Source</h2>
        <FieldTable
          label="Original Source details"
          values={[
            ["Source ID", detail.source.sourceId],
            ["Image", detail.source.imagePath],
            ["SHA-256", detail.source.sha256],
          ]}
        />
      </section>
    );
  }
  if (step.local !== null || generation === null) {
    return <LocalRecordDetails step={step} detail={detail} />;
  }
  return (
    <section className="record-settings-section">
      <h2>{lineageLabel(step)} · AI generation</h2>
      <GenerationSettings generation={generation} />
    </section>
  );
}

function ExpandedRecord({
  detail,
  catalog,
  projectId,
  onRelated,
  relatedRevisionIds,
  ...actions
}: ProjectProps & RecordActions & { detail: LibraryRecord }) {
  const [result] = detail.steps;
  const { generation } = detail;
  const initialStep =
    detail.steps.find(
      (entry) => entry.local?.operation !== "approveCandidate"
    ) ?? result;
  const [selection, setSelection] = useState(
    generation?.resultId ?? initialStep.result.resultId
  );
  const step =
    detail.steps.find((candidate) => candidate.result.resultId === selection) ??
    result;
  const parent = result.correctionParent ?? detail.editSource;
  const related = [
    ...(parent
      ? [
          {
            revisionId: parent.revisionId,
            text: `Parent Revision · ${shortId("R", parent.revisionId)}`,
          },
        ]
      : []),
    ...(generation?.sentReferences ?? []).flatMap(({ revisionId }) =>
      revisionId === null
        ? []
        : [{ revisionId, text: `Reference · ${shortId("R", revisionId)}` }]
    ),
  ];
  return (
    <div className="library-detail-grid library-record-expanded">
      <article className="library-record-main" aria-label="Generation Record">
        <RecordLineage
          detail={detail}
          catalog={catalog}
          projectId={projectId}
          selection={selection}
          onSelect={setSelection}
        />
        <SelectedRecordStep detail={detail} step={step} selection={selection} />
        {/* Local records already list identity and file in their table. */}
        {generation !== null && result.revision !== null && (
          <section className="record-file">
            <h2>
              {lineageLabel(result)} · Identity and file{" "}
              <small>record schema v{result.schemaVersion}</small>
            </h2>
            <dl>
              <div>
                <dt>Image</dt>
                <dd>{result.result.imagePath}</dd>
              </div>
              <div>
                <dt>Actual · Target</dt>
                <dd>
                  {dims(result.result)} ·{" "}
                  {result.targetSize ? dims(result.targetSize) : "Not recorded"}
                </dd>
              </div>
              <div>
                <dt>Output SHA-256</dt>
                <dd title={result.result.sha256}>
                  {shortSha(result.result.sha256)}
                </dd>
              </div>
              <div>
                <dt>Record</dt>
                <dd title={result.result.recordPath}>
                  {result.result.recordPath.split(/[\\/]/u).at(-1)}
                </dd>
              </div>
            </dl>
          </section>
        )}
        {related.length > 0 && (
          <section className="record-related">
            <h2>Related</h2>
            <div>
              {[
                ...new Map(
                  related.map((link) => [link.revisionId, link])
                ).values(),
              ].map((link) => (
                <Button
                  key={link.revisionId}
                  variant="secondary"
                  size="compact"
                  disabled={
                    relatedRevisionIds?.includes(link.revisionId) !== true
                  }
                  onClick={() => {
                    onRelated?.(link.revisionId);
                  }}
                >
                  {link.text} <ArrowRightIcon />
                </Button>
              ))}
            </div>
          </section>
        )}
        {generation && generation.turnStatus !== "completed" && (
          <p className="record-unknown">
            The artifact was verified. The AI turn status is{" "}
            {label(generation.turnStatus ?? "Unknown").toLowerCase()}. Approval
            is separate from the AI turn.
          </p>
        )}
        {!generation && (
          <div className="record-local-note">
            <strong>No AI generation was involved</strong>
            <p>
              The copy kept in this project stays available offline. The file
              you imported is not tracked after that.
            </p>
          </div>
        )}
      </article>
      <aside className="library-detail-aside" aria-label="Record inspector">
        <RecordEvidence
          detail={detail}
          step={step}
          catalog={catalog}
          projectId={projectId}
          {...actions}
        />
      </aside>
    </div>
  );
}

function endedAttemptIds(jobs: GenerationJob[]) {
  return jobs.flatMap((job) =>
    job.slots.flatMap((slot) =>
      slot.attempts.flatMap((attempt) =>
        attempt.terminal === null ? [] : [attempt.id]
      )
    )
  );
}

export function RecordPanel({
  catalog,
  jobs,
  projectId,
  resultId,
  expanded = false,
  ...actions
}: ProjectProps &
  RecordActions & {
    jobs?: Pick<CoreQueryUtils["jobs"], "list">;
    resultId: string;
    expanded?: boolean;
  }) {
  const { data: endedAttempts } = useQuery(
    jobs
      ? { ...jobListOptions(jobs, projectId), select: endedAttemptIds }
      : { queryKey: ["library-record", "no-journal"], queryFn: skipToken }
  );
  const query = useQuery(
    catalog.record.queryOptions({
      input: { projectId, resultId },
      networkMode: "always",
      retry: false,
      // A read scans every record in the Project, so wait for the journal to
      // report the end of the turn before reading this one again.
      refetchInterval: ({ state }) => {
        const generation = state.data?.generation;
        return generation?.turnStatus === null &&
          endedAttempts?.includes(generation.attemptId) === true
          ? 500
          : false;
      },
    })
  );
  if (expanded) {
    if (query.isFetchedAfterMount && query.isSuccess) {
      return (
        <ExpandedRecord
          detail={query.data}
          catalog={catalog}
          projectId={projectId}
          {...actions}
        />
      );
    }
    return (
      <div className="library-detail-grid library-record-expanded">
        <div className="library-record-main">
          {query.isFetchedAfterMount && query.isError ? (
            <div className="library-image-error" role="alert">
              <FileWarningIcon aria-hidden="true" />
              <h2>Generation Record unavailable</h2>
              <p>
                Could not verify the Generation Record. Check the saved project
                files.
              </p>
              <div className="flex flex-wrap justify-center gap-2">
                <Button
                  size="sm"
                  disabled={query.isFetching}
                  onClick={() => {
                    void query.refetch();
                  }}
                >
                  Retry record
                </Button>
                {actions.onShowFolder && (
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => {
                      actions.onShowFolder?.();
                    }}
                  >
                    Show project in {fileManager}
                  </Button>
                )}
              </div>
            </div>
          ) : (
            <output>Loading Generation Record…</output>
          )}
        </div>
        <aside className="library-detail-aside" aria-label="Record inspector">
          <LibraryCard
            title="Record"
            status={query.isError ? "invalid" : "loading"}
          >
            <div className="library-card-section space-y-3">
              <RecordFields
                fields={[
                  ["Result ID", resultId],
                  [
                    "Status",
                    query.isError
                      ? "Record could not be read"
                      : "Reading saved record",
                  ],
                ]}
              />
              {actions.onPreview && (
                <Button
                  className="w-full"
                  variant="secondary"
                  size="sm"
                  onClick={() => {
                    actions.onPreview?.();
                  }}
                >
                  Open image
                </Button>
              )}
            </div>
          </LibraryCard>
        </aside>
      </div>
    );
  }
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
