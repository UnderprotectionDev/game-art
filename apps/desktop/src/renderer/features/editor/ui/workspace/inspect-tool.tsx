import type { Candidate } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useSelector } from "@tanstack/react-store";

import { aiEditReason } from "../../../candidates/ui/approved-revision";
import { selectTool } from "../../store/editor-store";
import type { EditorTool } from "../../store/editor-store";
import { useChecks } from "./checks";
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
}: {
  name: string;
  detail: string;
  tone: Tone;
  tool?: EditorTool;
}) {
  const { store } = useEditorEnv();
  return (
    <li className="editor-check" data-actionable={tool !== undefined}>
      <span className="editor-dot" data-tone={tone} />
      <span className="editor-check-text">
        <b>{name}</b>
        <small>{detail}</small>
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
    </li>
  );
}

function Checks() {
  const { rows, inspection, alpha } = useChecks();
  const review = rows.filter((row) => row.tool !== undefined).length;
  return (
    <InspectorSection
      label="CHECKS"
      aside={review > 0 ? `${review} to review` : "all clear"}
      asideTone={review > 0 ? "warning" : "success"}
    >
      {inspection.isError && alpha.isError ? (
        <Notice tone="danger" title="Checks unavailable" role="alert">
          The saved image could not be inspected.
        </Notice>
      ) : (
        <ul className="editor-checks" aria-label="Checks">
          {rows.map((row) => (
            <CheckRow key={row.name} {...row} />
          ))}
        </ul>
      )}
    </InspectorSection>
  );
}

function ActualSizeInspector() {
  const { store, hd } = useEditorEnv();
  const { result } = useEditorCurrent();
  const { size } = useSourceImage(result);
  const env = useEditorEnv();
  return (
    <InspectorPanel title="Inspect" badge="actual size">
      <InspectorSection label="IMAGE SIZE" rule="none">
        <Facts
          label="Image size"
          rows={[
            ["Source", size ? dims(size) : "—"],
            ["Target", env.target ? dims(env.target) : dims(result)],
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
  const env = useEditorEnv();
  const { result } = useEditorCurrent();
  const { size, png, prepared } = useSourceImage(result);
  return (
    <InspectorPanel title="Inspect" badge="read-only">
      <InspectorSection label="SIZES" rule="none">
        <Facts
          label="Sizes"
          rows={[
            [prepared ? "Prepared input" : "Source", size ? px(size) : "—"],
            ["Target", px(env.target ?? result)],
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
            <p>Immutable source · compare in Before or Split</p>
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
  const { sourceSize: size } = useSourceImage(input);
  // inputLabel is "A-01 / R1"; the title leads with the Asset name.
  const [firstPart, revision = ""] = identity.inputLabel.split(" / ");
  const asset = firstPart ?? identity.inputLabel;
  const [name] = identity.title.split(" · ");
  const active = identity.subtitle.startsWith("Active");
  return (
    <InspectorPanel title="Revision" badge="immutable">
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
            ["Target", dims(env.target ?? input)],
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
  actual,
  readOnlyRevision,
  resultLabel,
  inputLabel,
  size,
}: {
  actual: boolean;
  readOnlyRevision: boolean;
  resultLabel: string;
  inputLabel: string;
  size: string;
}) {
  if (actual) {
    return {
      tone: "success" as Tone,
      title: "Actual size · 1:1",
      detail: `Viewing only · output remains ${size}`,
    };
  }
  if (readOnlyRevision) {
    return {
      tone: "success" as Tone,
      title: `Viewing approved Revision ${inputLabel.split(" / ").at(-1) ?? ""}`,
      detail: "Edits make a new Candidate · this stays",
    };
  }
  return {
    tone: "success" as Tone,
    title: `Viewing ${resultLabel} · as prepared`,
    detail: "No draft · first edit starts one",
  };
}

export function InspectTool() {
  const env = useEditorEnv();
  const { result, steps } = useEditorCurrent();
  const zoom = useSelector(env.store, (state) => state.zoom);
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
    actual,
    readOnlyRevision,
    resultLabel,
    inputLabel: env.identity.inputLabel,
    size: dims(result),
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
