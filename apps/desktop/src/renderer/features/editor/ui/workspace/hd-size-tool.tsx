import type { Candidate, HdResizeRecipe } from "@gameartcraft/contracts";
import { useSelector } from "@tanstack/react-store";

import {
  HdDeliverySummary,
  sameSize,
  sizeLabel,
} from "../../../image-viewer/ui/hd-delivery-summary";
import { HdResizeControls, useHdResize } from "../hd-resize";
import { useEditorCurrent, useResultImage } from "./editor-current";
import { dims, shortId, useEditorEnv } from "./editor-env";
import { EditorFrame } from "./editor-frame";
import type { StagePane, StageStatus } from "./editor-frame";
import {
  ActionButton,
  Facts,
  Hint,
  InspectorActions,
  InspectorPanel,
  InspectorSection,
  Notice,
} from "./inspector-kit";
import { useToolSettings } from "./tool-settings";

import "./eraser-scale.css";

type Size = Pick<Candidate, "width" | "height">;

/** Cover cuts an image whose shape differs from the target. */
function coverCuts(
  { valid, draft, target }: ReturnType<typeof useHdResize>,
  { width, height }: Size
) {
  return (
    valid &&
    draft.fit === "cover" &&
    width * target.height !== height * target.width
  );
}

function currentTail(prepared: boolean) {
  return prepared ? "HD delivery" : "Current";
}

/** What Cover keeps of the image; the rest is shaded. */
function CropFrame({ source, target }: { source: Size; target: Size }) {
  const scale = Math.max(
    target.width / source.width,
    target.height / source.height
  );
  const width = (target.width / scale / source.width) * 100;
  const height = (target.height / scale / source.height) * 100;
  return (
    <span className="editor-crop-frame" aria-hidden="true">
      <span
        style={{
          left: `${(100 - width) / 2}%`,
          top: `${(100 - height) / 2}%`,
          width: `${width}%`,
          height: `${height}%`,
        }}
      />
    </span>
  );
}

function hdStatus(
  resize: ReturnType<typeof useHdResize>,
  result: Candidate,
  unreadable: boolean
): StageStatus {
  return {
    tone: unreadable ? "danger" : "data",
    title: resize.pending ? "Preparing HD delivery · local" : "HD size · local",
    detail: `Target ${dims(resize.target)} · current ${dims(result)}`,
  };
}

function hdPane(
  result: Candidate,
  image: ReturnType<typeof useResultImage>,
  prepared: boolean,
  /** Set while Cover would cut the image to this size. */
  crop: Size | undefined
): StagePane {
  const resultLabel = shortId("C", result.resultId);
  return image.isSuccess
    ? {
        role: "After",
        caption: [resultLabel, dims(result)],
        tail: [
          crop === undefined
            ? currentTail(prepared)
            : `crop to ${dims(crop)} · not prepared`,
        ],
        canvasLabel: prepared
          ? "Prepared HD preview"
          : `${resultLabel} at current size`,
        src: image.data,
        width: result.width,
        height: result.height,
        identity: result.resultId,
        smooth: true,
        annotations: crop && <CropFrame source={result} target={crop} />,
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

/** The saved delivery, or what a changed Cover would cut from its input. */
function hdAfter({
  resize,
  draftChanged,
  current,
  original,
}: {
  resize: ReturnType<typeof useHdResize>;
  draftChanged: boolean;
  current: {
    result: Candidate;
    image: ReturnType<typeof useResultImage>;
    prepared: boolean;
  };
  original: { result: Candidate; image: ReturnType<typeof useResultImage> };
}) {
  return draftChanged && coverCuts(resize, original.result)
    ? hdPane(original.result, original.image, false, resize.target)
    : hdPane(current.result, current.image, current.prepared, undefined);
}

function DeliveryNote({
  recipe,
  unresized,
}: {
  recipe: HdResizeRecipe | undefined;
  /** The chosen size is the one the image has. */
  unresized: boolean;
}) {
  if (recipe !== undefined) {
    return <HdDeliverySummary recipe={recipe} />;
  }
  return unresized ? (
    <Hint>
      The image already has this size. Choose another one to prepare a delivery.
    </Hint>
  ) : null;
}

export function HdSizeTool() {
  const { editing, projectId, hdDelivery, hdSource, target, store, identity } =
    useEditorEnv();
  const { result, edited } = useEditorCurrent();
  const readOnly = useSelector(store, (state) => state.readOnly);
  const image = useResultImage(result);
  const original = hdSource ?? result;
  const undelivered = useResultImage(original);
  const recipe = hdDelivery?.resize;
  const sourceSize = hdDelivery?.sourceSize ?? result;
  const initialTarget = target ?? sourceSize;
  const initialFit = recipe?.fit ?? "contain";
  const [draft, setDraft] = useToolSettings("hd");
  const resize = useHdResize({
    editing,
    projectId,
    candidate: result,
    sourceSize,
    initialTarget,
    initialFit,
    draft,
    onDraftChange: setDraft,
    onPrepared: () => {
      setDraft(undefined);
    },
  });
  const locked =
    hdDelivery === undefined ||
    readOnly ||
    (identity.kind === "revision" && !edited);
  const draftChanged =
    !sameSize(resize.target, initialTarget) || resize.draft.fit !== initialFit;
  const resultLabel = shortId("C", result.resultId);
  const unresized = sameSize(resize.target, result);
  return (
    <EditorFrame
      tool="hd"
      status={hdStatus(resize, result, image.isError)}
      after={hdAfter({
        resize,
        draftChanged,
        current: { result, image, prepared: recipe !== undefined },
        original: { result: original, image: undelivered },
      })}
      dockHint={dims(resize.target)}
      actions={
        !locked && (draftChanged || resize.pending) ? (
          <ActionButton
            disabled
            title="Prepare the selected HD delivery before approval."
          >
            Keep {resultLabel}
          </ActionButton>
        ) : undefined
      }
      inspector={
        <InspectorPanel title="HD size" badge="smooth resample">
          <HdResizeControls
            resize={resize}
            png={undelivered.data}
            locked={locked}
            prepared={recipe === undefined ? unresized : !resize.changed}
          >
            <InspectorSection label="RESULT">
              <Facts
                label="HD delivery size"
                rows={[
                  ["Source Size", sizeLabel(sourceSize)],
                  ["Target Size", sizeLabel(resize.target)],
                  ["Actual Size", image.isSuccess ? sizeLabel(result) : "—"],
                ]}
              />
              <DeliveryNote recipe={recipe} unresized={unresized} />
              {readOnly && (
                <Notice title="Approved Revision" tone="data">
                  Open the active Revision to make a correction.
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
