import { Toggle } from "@gameartcraft/ui/components/toggle";
import { ToggleGroup } from "@gameartcraft/ui/components/toggle-group";

import {
  useEditorCurrent,
  useResultImage,
  useSourceImage,
} from "./editor-current";
import { dims, shortId } from "./editor-env";
import { EditorFrame } from "./editor-frame";
import type { StagePane } from "./editor-frame";
import {
  Facts,
  InspectorPanel,
  InspectorSection,
  Notice,
  WellField,
} from "./inspector-kit";

import "./eraser-scale.css";

/** Size presets shown for an HD image. The core has no smooth resample
 * operation yet, so only the Source size can be selected. */
const PRESETS = [
  ["1024", "1024²"],
  ["2048", "2048²"],
  ["1080p", "1920×1080"],
  ["source", "Source"],
] as const;

export function HdSizeTool() {
  const { result } = useEditorCurrent();
  const image = useResultImage(result);
  const { size } = useSourceImage(result);
  const resultLabel = shortId("C", result.resultId);
  const after: StagePane = image.isSuccess
    ? {
        role: "After",
        caption: [resultLabel, dims(result)],
        tail: ["Source size"],
        canvasLabel: `${resultLabel} at source size`,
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
          ? "Result preview unavailable."
          : "Reading image…",
        alert: image.isError,
      };
  const inspector = (
    <InspectorPanel title="HD size" badge="smooth resample">
      <InspectorSection label="OUTPUT · EXACT W×H" rule="none">
        <div className="editor-hd-wells">
          <WellField
            label="Width"
            prefix="W"
            value={String(result.width)}
            inputMode="numeric"
            disabled
            onChange={() => {
              /* Read-only until the core supports resampling. */
            }}
          />
          <span className="editor-hd-times" aria-hidden="true">
            ×
          </span>
          <WellField
            label="Height"
            prefix="H"
            value={String(result.height)}
            inputMode="numeric"
            disabled
            onChange={() => {
              /* Read-only until the core supports resampling. */
            }}
          />
        </div>
        <ToggleGroup
          aria-label="Size preset"
          className="editor-segmented"
          value={["source"]}
        >
          {PRESETS.map(([value, name]) => (
            <Toggle
              key={value}
              value={value}
              className="editor-segment"
              disabled={value !== "source"}
              title={
                value === "source"
                  ? undefined
                  : "Local HD resampling is not available yet."
              }
            >
              {name}
            </Toggle>
          ))}
        </ToggleGroup>
      </InspectorSection>
      <InspectorSection label="RESULT">
        <Facts
          label="Result"
          rows={[
            ["Source", size ? dims(size) : "—"],
            ["Target", dims(result)],
            ["Actual", dims(result)],
          ]}
        />
        <Notice tone="success" title="No resampling">
          Original aspect ratio and native alpha are retained.
        </Notice>
      </InspectorSection>
    </InspectorPanel>
  );
  return (
    <EditorFrame
      tool="hd"
      status={{
        tone: "success",
        title: "Viewing source size · no resizing",
        detail: "No draft · current Candidate is saved",
      }}
      after={after}
      dockHint="Source"
      inspector={inspector}
      trueSize={
        image.isSuccess
          ? {
              label: `Source size · ${dims(result)}`,
              src: image.data,
              width: result.width,
              height: result.height,
              smooth: true,
            }
          : undefined
      }
    />
  );
}
