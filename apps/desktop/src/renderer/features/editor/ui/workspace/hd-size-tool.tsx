import type { Candidate } from "@gameartcraft/contracts";
import { useSelector } from "@tanstack/react-store";

import {
  HdDeliverySummary,
  sameSize,
  sizeLabel,
} from "../../../image-viewer/ui/hd-delivery-summary";
import { HdResizeControls, useHdResizeForm } from "../hd-resize";
import { useAddStep, useEditorCurrent, useResultImage } from "./editor-current";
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

import "./eraser-scale.css";

function hdPane(
  result: Candidate,
  image: ReturnType<typeof useResultImage>,
  prepared: boolean
): StagePane {
  const resultLabel = shortId("C", result.resultId);
  return image.isSuccess
    ? {
        role: "After",
        caption: [resultLabel, dims(result)],
        tail: [prepared ? "HD delivery" : "Current"],
        canvasLabel: prepared
          ? "Prepared HD preview"
          : `${resultLabel} at current size`,
        src: image.data,
        width: result.width,
        height: result.height,
        identity: result.resultId,
        smooth: true,
      }
    : {
        role: "After",
        caption: [resultLabel, dims(result)],
        message: image.isError
          ? "Could not read the saved HD preview."
          : "Reading image…",
        alert: image.isError,
      };
}

export function HdSizeTool() {
  const { editing, projectId, hdDelivery, target, store, identity } =
    useEditorEnv();
  const { result, edited } = useEditorCurrent();
  const readOnly = useSelector(store, (state) => state.readOnly);
  const addStep = useAddStep();
  const image = useResultImage(result);
  const recipe = hdDelivery?.resize;
  const sourceSize = hdDelivery?.sourceSize ?? result;
  const initialTarget = target ?? sourceSize;
  const initialFit = recipe?.fit ?? "contain";
  const resize = useHdResizeForm({
    editing,
    projectId,
    candidate: result,
    sourceSize,
    initialTarget,
    initialFit,
    onPrepared: (saved) => {
      addStep({ tool: "hd", label: "HD delivery", result: saved });
    },
  });
  const locked =
    hdDelivery === undefined ||
    readOnly ||
    (identity.kind === "revision" && !edited);
  const draftChanged =
    !sameSize(resize.target, initialTarget) || resize.draft.fit !== initialFit;
  const resultLabel = shortId("C", result.resultId);
  return (
    <EditorFrame
      tool="hd"
      status={{
        tone: image.isError ? "danger" : "data",
        title: resize.pending
          ? "Preparing HD delivery · local"
          : "HD size · local",
        detail: `Target ${dims(resize.target)} · current ${dims(result)}`,
      }}
      after={hdPane(result, image, recipe !== undefined)}
      dockHint={dims(resize.target)}
      actions={
        !locked && (draftChanged || resize.pending) ? (
          <ActionButton
            disabled
            title="Prepare the selected HD delivery before approval."
          >
            Approve {resultLabel}
          </ActionButton>
        ) : undefined
      }
      inspector={
        <InspectorPanel title="HD size" badge="smooth resample">
          <HdResizeControls resize={resize} locked={locked}>
            <InspectorSection label="RESULT">
              <Facts
                label="HD delivery size"
                rows={[
                  ["Source Size", sizeLabel(sourceSize)],
                  ["Target Size", sizeLabel(resize.target)],
                  ["Actual Size", image.isSuccess ? sizeLabel(result) : "—"],
                ]}
              />
              {recipe !== undefined && <HdDeliverySummary recipe={recipe} />}
              {readOnly && (
                <Notice title="Approved Revision" tone="data">
                  Open local editing to make a correction.
                </Notice>
              )}
            </InspectorSection>
          </HdResizeControls>
          {image.isError && (
            <InspectorActions>
              <ActionButton
                variant="secondary"
                onClick={() => {
                  void image.refetch();
                }}
              >
                Retry preview
              </ActionButton>
            </InspectorActions>
          )}
        </InspectorPanel>
      }
    />
  );
}
