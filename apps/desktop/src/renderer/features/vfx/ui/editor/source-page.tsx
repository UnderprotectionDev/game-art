import { Button } from "@gameartcraft/ui/components/button";
import { useSelector } from "@tanstack/react-store";

import {
  Facts,
  Hint,
  InspectorPanel,
  InspectorSection,
} from "../../../editor/ui/workspace/inspector-kit";
import { turnPage } from "../../store/editor";
import { capitalized, px, rimIsGuess, total } from "../../store/effect";
import { Choice, FrameStrip } from "../effect-controls";
import { backgroundName, useEffectEditor } from "./effect-editor-env";
import { EffectPage, useShownFrame } from "./effect-page";
import type { Pane } from "./effect-stage";

/** The untouched AI sheet next to the frame that was prepared from it. */
export function SourcePage() {
  const { store, effect, base, source } = useEffectEditor();
  const shown = useSelector(store, (state) => state.prepared);
  const { index, name, select } = useShownFrame();
  const { frames, pictures, source: sheet } = effect;
  const frame = frames[index];
  const background = backgroundName(effect);
  const rim = total(frames, "rim");
  const panes: Pane[] = [
    {
      id: "source",
      ground: sheet.background === null ? "checker" : "none",
      colour: sheet.background ?? undefined,
      picture: pictures[frame?.source ?? ""],
      alt: `${name} in ${source}`,
      label: "Source",
      note: `${source} · ${name}`,
    },
    {
      id: "prepared",
      ground: "checker",
      picture: pictures[frame?.picture ?? ""],
      alt: `${name} in ${base}`,
      label: "Prepared",
      note: `${base} · ${name}`,
    },
  ];
  return (
    <EffectPage
      views={
        <Choice
          label="Compare"
          size="view"
          value={shown}
          options={[
            ["source", "Source"],
            ["prepared", "Prepared"],
            ["both", "Side by side"],
          ]}
          onChange={(prepared) => {
            store.setState((state) => turnPage(state, { prepared }));
          }}
        />
      }
      status={
        sheet.background === null
          ? {
              tone: "data",
              title: "Codex drew it with a clear background",
              detail: `${source} is never changed`,
            }
          : {
              tone: "data",
              title: "Same frame, before and after background removal",
              detail: `${source} is never changed`,
            }
      }
      stage={{
        panes:
          shown === "both" ? panes : panes.filter(({ id }) => id === shown),
        columns: shown === "both" ? 2 : 1,
      }}
      under={
        <FrameStrip
          title="Source frames"
          note={`cut from ${source} · ${sheet.width} × ${sheet.height}`}
          frames={frames.map(({ source: cell, durationMs }) => ({
            picture: pictures[cell],
            caption: `${durationMs} ms`,
          }))}
          selected={index}
          onSelect={select}
        />
      }
      inspector={
        <InspectorPanel
          title={rim > 0 ? "Where the rim comes from" : "Where it comes from"}
        >
          <InspectorSection label="SOURCE" rule="none">
            <Facts
              label="Source"
              rows={[
                ["File", `${source}.png`],
                ["Background asked for", "transparent"],
                [
                  "Background received",
                  sheet.background === null ? (
                    "transparent"
                  ) : (
                    <span className="vfx-swatch-name">
                      <i style={{ background: sheet.background }} />
                      {sheet.background}
                    </span>
                  ),
                ],
              ]}
            />
          </InspectorSection>
          <InspectorSection label="PREPARED ON THIS DEVICE">
            <Facts
              label="Prepared on this device"
              rows={[
                ["File", base],
                [
                  "Background",
                  sheet.background === null ? "already clear" : "removed",
                ],
                ["Soft pixels kept", px(total(frames, "soft"))],
                ...(sheet.background === null && rim === 0
                  ? []
                  : [
                      [
                        `${capitalized(background)} rim left`,
                        px(rim),
                        rim > 0 ? "warning" : "success",
                      ] as const,
                    ]),
              ]}
            />
          </InspectorSection>
          {rim === 0 && sheet.background !== null && (
            <InspectorSection>
              <Hint>
                {rimIsGuess(effect)
                  ? `No ${background} rim was found. Look at the edges on both grounds to be sure.`
                  : `The ${background} background came off without a rim.`}
              </Hint>
            </InspectorSection>
          )}
          {rim > 0 && (
            <InspectorSection>
              <Hint>
                Where the glow faded into {background}, some {background} stayed
                in it. That is the rim.
              </Hint>
            </InspectorSection>
          )}
          <InspectorSection>
            <Button
              onClick={() => {
                store.setState((state) => turnPage(state, { tool: "alpha" }));
              }}
            >
              See it on snow and cave
            </Button>
          </InspectorSection>
        </InspectorPanel>
      }
    />
  );
}
