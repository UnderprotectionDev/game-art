import type { Candidate } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useSelector } from "@tanstack/react-store";

import { aiEditReason } from "../../../candidates/ui/approved-revision";
import { selectTool } from "../../store/editor-store";
import { useChecks, useTargetSize } from "./checks";
import type { CheckRowProps } from "./checks";
import { DamagedImage, damagedStatus, isDamaged } from "./damaged-image";
import {
  useEditorCurrent,
  useResultImage,
  useSourceImage,
} from "./editor-current";
import { dims, shortId, useEditorEnv } from "./editor-env";
import { EditorFrame } from "./editor-frame";
import type { StagePane } from "./editor-frame";
import {
  ActionButton,
  Facts,
  InspectorActions,
  InspectorPanel,
  InspectorSection,
  Notice,
} from "./inspector-kit";
import type { Tone } from "./inspector-kit";

function px(size: { width: number; height: number }) {
  return `${size.width.toLocaleString("en-US")} × ${size.height.toLocaleString("en-US")} px`;
}

function CheckRow({
  name,
  detail,
  tone,
  tool,
  retry: handleRetry,
}: CheckRowProps) {
  const { store } = useEditorEnv();
  return (
    <li
      className="editor-check"
      data-actionable={tool !== undefined || handleRetry !== undefined}
    >
      <span className="editor-dot" data-tone={tone} />
      <span className="editor-check-text">
        <b>{name}</b>
        <small title={detail}>{detail}</small>
      </span>
      {tool !== undefined && (
        <Button
          size="sm"
          variant="secondary"
          aria-label={`Review ${name}`}
          onClick={() => {
            store.setState((state) => selectTool(state, tool));
          }}
        >
          Review
        </Button>
      )}
      {handleRetry !== undefined && (
        <Button
          size="sm"
          variant="secondary"
          aria-label={`Check ${name} again`}
          onClick={handleRetry}
        >
          Retry
        </Button>
      )}
    </li>
  );
}

function checksSummary(
  rows: readonly CheckRowProps[],
  checking: boolean
): { aside: string; tone: Tone } {
  const review = rows.filter((row) => row.tool !== undefined).length;
  if (review > 0) {
    return { aside: `${review} to review`, tone: "warning" };
  }
  if (checking) {
    return { aside: "checking…", tone: "muted" };
  }
  return rows.some((row) => row.retry !== undefined)
    ? { aside: "incomplete", tone: "warning" }
    : { aside: "all clear", tone: "success" };
}

function Checks() {
  const { rows, checking } = useChecks();
  const { aside, tone } = checksSummary(rows, checking);
  return (
    <InspectorSection label="CHECKS" aside={aside} asideTone={tone}>
      <ul className="editor-checks" aria-label="Checks">
        {rows.map((row) => (
          <CheckRow key={row.name} {...row} />
        ))}
      </ul>
    </InspectorSection>
  );
}

function ActualSizeInspector() {
  const { store, hd } = useEditorEnv();
  const { result } = useEditorCurrent();
  const { size } = useSourceImage(result);
  const target = useTargetSize();
  return (
    <InspectorPanel title="Inspect" badge="actual size">
      <InspectorSection label="IMAGE SIZE" rule="none">
        <Facts
          label="Image size"
          rows={[
            ["Source", size ? dims(size) : "—"],
            ["Target", dims(target)],
            ["Actual", dims(result)],
          ]}
        />
      </InspectorSection>
      <InspectorSection label="VIEW">
        <Facts
          label="View"
          rows={[
            ["Zoom", "1:1"],
            ["Sampling", hd ? "Smooth" : "Nearest"],
          ]}
        />
        <Notice tone="data" title="Physical pixel view">
          One image pixel per drawing surface pixel. Zoom changes the view, not
          the PNG.
        </Notice>
      </InspectorSection>
      <InspectorActions>
        <ActionButton
          variant="secondary"
          onClick={() => {
            store.setState((state) => ({ ...state, zoom: "fit" }));
          }}
        >
          Fit
        </ActionButton>
        <ActionButton
          variant="secondary"
          onClick={() => {
            store.setState((state) => ({ ...state, zoom: 16 }));
          }}
        >
          16× enlarged
        </ActionButton>
      </InspectorActions>
    </InspectorPanel>
  );
}

function CandidateInspector() {
  const target = useTargetSize();
  const { result } = useEditorCurrent();
  const image = useResultImage(result);
  const { size, png } = useSourceImage(result);
  return (
    <InspectorPanel title="Inspect" badge="read-only">
      {isDamaged(image) && (
        <InspectorSection label="IMAGE" rule="none">
          <DamagedImage result={result} image={image} />
        </InspectorSection>
      )}
      <InspectorSection
        label="SIZES"
        rule={isDamaged(image) ? undefined : "none"}
      >
        <Facts
          label="Sizes"
          rows={[
            ["Source", size ? px(size) : "—"],
            ["Target", px(target)],
            ["Actual", px(result)],
          ]}
        />
      </InspectorSection>
      <InspectorSection label="ORIGINAL">
        <div className="editor-original">
          {png.isSuccess ? (
            <img src={png.data} alt="Original Source" />
          ) : (
            <span className="editor-original-empty" />
          )}
          <div>
            <b>{shortId("SRC", result.sourceId)}</b>
            <p>Never changes. Compare it in Before or Split.</p>
          </div>
        </div>
      </InspectorSection>
      <Checks />
    </InspectorPanel>
  );
}

function RevisionInspector() {
  const env = useEditorEnv();
  const { store, identity, input, onAiEdit, hd } = env;
  const aiUnavailableReason = aiEditReason(env, env.aiUnavailableReason);
  const { size } = useSourceImage(input);
  const target = useTargetSize();
  // inputLabel is "A-01 / R1"; the title leads with the Asset name.
  const [firstPart, revision = ""] = identity.inputLabel.split(" / ");
  const asset = firstPart ?? identity.inputLabel;
  const [name] = identity.title.split(" · ");
  const active = identity.subtitle.startsWith("Active");
  return (
    <InspectorPanel title="Revision" badge="approved">
      <InspectorSection label="IDENTITY" rule="none">
        <Facts
          label="Identity"
          rows={[
            ["Asset", `${asset} · ${name}`],
            ["Revision", active ? `${revision} · active` : revision],
            ["Source", shortId("SRC", input.sourceId)],
            ["Source size", size ? dims(size) : "—"],
          ]}
        />
      </InspectorSection>
      <InspectorSection label="SIZES">
        <Facts
          label="Sizes"
          rows={[
            ["Target", dims(target)],
            ["Actual", dims(input)],
          ]}
        />
      </InspectorSection>
      <InspectorSection label="EDITING">
        <Notice tone="success" title="Approved Revision">
          Local editing and AI Edit create a new Candidate.{" "}
          {identity.inputLabel} stays unchanged.
        </Notice>
      </InspectorSection>
      <InspectorActions>
        <ActionButton
          variant="secondary"
          disabled={hd && env.hdDelivery === undefined}
          onClick={() => {
            store.setState((state) =>
              selectTool({ ...state, readOnly: false }, "variant")
            );
          }}
        >
          Create variant
        </ActionButton>
        <ActionButton
          variant="secondary"
          disabled={onAiEdit === undefined || aiUnavailableReason !== undefined}
          title={aiUnavailableReason}
          onClick={onAiEdit}
        >
          AI Edit
        </ActionButton>
      </InspectorActions>
    </InspectorPanel>
  );
}

/** A read-only Revision has nothing to count; 1:1 shows only the zoom. */
function afterTail(steps: number, actual: boolean, revision: boolean) {
  if (actual || (revision && steps === 0)) {
    return [];
  }
  if (steps === 0) {
    return ["no edits"];
  }
  return [`${steps} ${steps === 1 ? "step" : "steps"}`];
}

function resultPane(
  after: ReturnType<typeof useResultImage>,
  result: Candidate,
  resultLabel: string,
  options: { tail: string[]; smooth: boolean }
): StagePane {
  if (after.isSuccess) {
    return {
      role: "After",
      caption: [resultLabel, dims(result)],
      tail: options.tail,
      canvasLabel: `${resultLabel} result`,
      src: after.data,
      width: result.width,
      height: result.height,
      identity: result.resultId,
      smooth: options.smooth,
      pixelGrid: false,
    };
  }
  return {
    role: "After",
    caption: [resultLabel, dims(result)],
    message: after.isError ? "Result preview unavailable." : "Reading image…",
    alert: after.isError,
  };
}

function inspectStatus({
  damaged,
  actual,
  readOnlyRevision,
  editable,
  resultLabel,
  inputLabel,
  size,
  last,
}: {
  /** The saved image cannot be shown, so no tool can start from it. */
  damaged: boolean;
  actual: boolean;
  readOnlyRevision: boolean;
  editable: boolean;
  resultLabel: string;
  inputLabel: string;
  size: string;
  /** Label of the newest saved step. */
  last: string | undefined;
}) {
  if (damaged) {
    return damagedStatus(resultLabel);
  }
  if (actual) {
    return {
      tone: "success" as Tone,
      title: "Actual size · 1:1",
      detail: `Viewing only · output remains ${size}`,
    };
  }
  if (readOnlyRevision) {
    const name = inputLabel.split(" / ").at(-1) ?? "";
    return editable
      ? {
          tone: "success" as Tone,
          title: `Editing from Revision ${name}`,
          detail: `Pick a tool below · ${name} stays unchanged`,
        }
      : {
          tone: "success" as Tone,
          title: `Viewing approved Revision ${name}`,
          detail: "Read-only · a newer Revision is active",
        };
  }
  return {
    tone: "success" as Tone,
    title: `${resultLabel} · ${size}`,
    detail:
      last === undefined ? "Pick a tool below to edit it" : `${last} · saved`,
  };
}

export function InspectTool() {
  const env = useEditorEnv();
  const { result, steps } = useEditorCurrent();
  const zoom = useSelector(env.store, (state) => state.zoom);
  const editable = useSelector(env.store, (state) => !state.readOnly);
  const after = useResultImage(result);
  const { png: source, size } = useSourceImage(result);
  const actual = zoom === "actual";
  const revision = env.identity.kind === "revision";
  const resultLabel =
    revision && steps.length === 0
      ? env.identity.inputLabel
      : shortId("C", result.resultId);
  const afterPane = resultPane(after, result, resultLabel, {
    tail: afterTail(steps.length, actual, revision),
    smooth: env.hd,
  });
  const beforePane: StagePane | undefined =
    source.isSuccess && size !== undefined
      ? {
          role: "Before",
          caption: [shortId("SRC", result.sourceId), dims(size)],
          canvasLabel: "Original Source",
          src: source.data,
          width: size.width,
          height: size.height,
          identity: `${result.sourceId}-source`,
          smooth: Math.max(size.width, size.height) > 256 || env.hd,
        }
      : undefined;
  const readOnlyRevision = revision && steps.length === 0;
  const status = inspectStatus({
    damaged: after.isError,
    actual,
    readOnlyRevision,
    editable,
    resultLabel,
    inputLabel: env.identity.inputLabel,
    size: dims(result),
    last: steps.at(-1)?.label,
  });
  const revisionName = env.identity.inputLabel.split(" / ").at(-1);
  let inspector = <CandidateInspector />;
  if (actual) {
    inspector = <ActualSizeInspector />;
  } else if (readOnlyRevision) {
    inspector = <RevisionInspector />;
  }
  let trueSizeName = "After";
  if (actual) {
    trueSizeName = "Actual";
  } else if (readOnlyRevision) {
    trueSizeName = revisionName ?? "After";
  }
  return (
    <EditorFrame
      tool="inspect"
      status={status}
      loading={after.isPending}
      before={beforePane}
      after={afterPane}
      dockHint={dims(result)}
      inspector={inspector}
      trueSize={
        after.isSuccess
          ? {
              label: `${trueSizeName} · ${dims(result)}`,
              src: after.data,
              width: result.width,
              height: result.height,
            }
          : undefined
      }
    />
  );
}
