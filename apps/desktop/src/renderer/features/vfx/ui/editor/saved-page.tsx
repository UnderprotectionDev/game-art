import type { VfxRecipe } from "@gameartcraft/contracts";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useQuery } from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";
import type { ReactNode } from "react";

import { acceptsShortcuts, clipShortcuts } from "../../../../shortcuts";
import { keepsSpace } from "../../../animations/ui/clip-editor/clip-keys";
import {
  Facts,
  Hint,
  InspectorPanel,
  InspectorSection,
} from "../../../editor/ui/workspace/inspector-kit";
import { shortCandidateId } from "../../../jobs/ui/job-view-model";
import caveStrip from "../../assets/cave-strip.png";
import snowStrip from "../../assets/snow-strip.png";
import { stepFrame, togglePlay } from "../../store/clock";
import type { EffectClockStore } from "../../store/clock";
import { turnPage } from "../../store/editor";
import {
  capitalized,
  frameRange,
  framesWith,
  isVariant,
  px,
  recipeResult,
  scaleName,
  timing,
  total,
} from "../../store/effect";
import {
  Choice,
  EffectTransport,
  FrameStrip,
  Measured,
  useEffectClock,
  usePlayedFrame,
} from "../effect-controls";
import { effectOptions } from "../effect-queries";
import { useEffectEditor } from "./effect-editor-env";
import { EffectPage, twoGrounds, useShownFrame } from "./effect-page";
import type { PageStatus } from "./effect-page";

function LoopSwitch() {
  const { store } = useEffectEditor();
  const loops = useSelector(store, (state) => state.loops);
  return (
    <Choice
      label="Show"
      size="view"
      value={loops ? "loops" : "frames"}
      options={[
        ["loops", "Loops"],
        ["frames", "Frames"],
      ]}
      onChange={(next) => {
        store.setState((state) => turnPage(state, { loops: next === "loops" }));
      }}
    />
  );
}

/** The saved sheet at one pixel for each pixel, over one scene. */
function Sheet({
  title,
  scene,
  ground,
}: {
  title: string;
  scene: string;
  ground: string;
}) {
  const { effect } = useEffectEditor();
  const { frames, pictures, pictureSize } = effect;
  return (
    <figure>
      <figcaption>{title}</figcaption>
      <div
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- One picture made of the sheet's frames over a scene.
        role="img"
        aria-label={`All ${frames.length} frames on ${ground}`}
        className="vfx-sheet"
        style={{ backgroundImage: `url("${scene}")`, height: pictureSize }}
      >
        {frames.map(({ picture }, index) => (
          <img
            // oxlint-disable-next-line react/no-array-index-key -- A frame is its place in the sheet.
            key={index}
            src={pictures[picture]}
            alt=""
            width={pictureSize}
            height={pictureSize}
          />
        ))}
      </div>
    </figure>
  );
}

function SavedSheets() {
  const { effect } = useEffectEditor();
  return (
    <div className="vfx-sheets">
      <div>
        <Sheet title="The PNG on snow · 1:1" scene={snowStrip} ground="snow" />
        <Sheet
          title="The same PNG on cave · 1:1"
          scene={caveStrip}
          ground="cave"
        />
        <ol aria-hidden="true">
          {effect.frames.map((_, index) => (
            // oxlint-disable-next-line react/no-array-index-key -- A frame is its place in the sheet.
            <li key={index} style={{ width: effect.pictureSize }}>
              F{index + 1}
            </li>
          ))}
        </ol>
      </div>
      <div>
        <b>One file, two scenes</b>
        <p>
          The scenes are only shown behind it. They are never saved into the
          PNG.
        </p>
      </div>
    </div>
  );
}

function Kept({
  picture,
  name,
  title,
  current,
  children,
}: {
  picture: string | undefined;
  name: string;
  title: string;
  current?: boolean;
  children: ReactNode;
}) {
  return (
    <article className="vfx-kept" data-current={current}>
      <span className="vfx-kept-picture">
        {picture !== undefined && <img src={picture} alt="" />}
      </span>
      <div>
        <h3>
          <code>{name}</code>
          {title}
        </h3>
        <p>{children}</p>
      </div>
    </article>
  );
}

/** The variant beside the Candidate it was made from. */
function BothKept({ recipe, index }: { recipe: VfxRecipe; index: number }) {
  const { ctx, vfx, effect, base } = useEffectEditor();
  const parent = effect.lineage.at(-2);
  const before = effect.lineage.at(-3);
  const opened = useQuery({
    ...effectOptions(vfx, {
      projectId: ctx.projectId,
      jobId: effect.jobId,
      resultId: parent?.resultId ?? effect.resultId,
    }),
    enabled: parent !== undefined,
  });
  if (!parent) {
    return null;
  }
  const from = shortCandidateId(parent);
  const { opacity, scale } = recipe;
  const made =
    parent.recipe && before
      ? `${capitalized(recipeResult(parent.recipe))} from ${shortCandidateId(before)}.`
      : "Drawn by Codex.";
  const change = [
    ...(opacity < 100 ? [`Opacity ${opacity}%`] : []),
    ...(scale < 100 ? [`Scale ${scaleName(scale)}`] : []),
  ].join(", ");
  return (
    <div className="vfx-both">
      <Kept
        picture={
          opened.data?.pictures[opened.data.frames[index]?.picture ?? ""]
        }
        name={from}
        title={scale < 100 ? "The original size" : "The original strength"}
      >
        {made} Not changed by this variant.
      </Kept>
      <Kept
        current
        picture={effect.pictures[effect.frames[index]?.picture ?? ""]}
        name={base}
        title={`${capitalized(recipeResult({ ...recipe, edgeColour: null }))} copy`}
      >
        {change} of {from}.{" "}
        {scale < 100 ? "Same timing." : "Same size and timing."}
      </Kept>
    </div>
  );
}

function useSavedStatus(variant: boolean): PageStatus {
  const { ctx, effect, base, source } = useEffectEditor();
  const rim = total(effect.frames, "rim");
  const lost = total(effect.frames, "ownColourLost");
  const saved = `${base} saved · ${source} unchanged`;
  if (!ctx.connected) {
    return {
      tone: "success",
      title: "Codex is off. This page still works.",
      detail: saved,
    };
  }
  if (variant) {
    return {
      tone: "success",
      title: `${base} saved`,
      detail: "Made on this Mac · 0 AI requests",
    };
  }
  if (rim > 0 || lost > 0) {
    return {
      tone: "warning",
      title: rim > 0 ? `${px(rim)} of rim left` : `${px(lost)} of colour lost`,
      detail: saved,
    };
  }
  return { tone: "success", title: "Nothing left to fix", detail: saved };
}

function useSavedRows() {
  const { effect } = useEffectEditor();
  const { frames, loopJump } = effect;
  const cut = framesWith(frames, ({ touchesEdge }) => touchesEdge);
  const pixels = (
    name: string,
    key: "rim" | "ownColourLost" | "transparencyChanged"
  ) => {
    const count = total(frames, key);
    return { name, value: px(count), fine: count === 0 };
  };
  return {
    rim: pixels("Rim left", "rim"),
    lost: pixels("Own colour lost", "ownColourLost"),
    changed: pixels("Transparency changed", "transparencyChanged"),
    edge: {
      name: "Art touching the frame edge",
      value: cut.length === 0 ? "none" : frameRange(cut),
      fine: cut.length === 0,
    },
    jump:
      loopJump === null
        ? []
        : [
            {
              name: `Jump from F${frames.length} to F1`,
              value: loopJump ? "visible" : "in step",
              fine: !loopJump,
            },
          ],
  };
}

function VariantInspector({ recipe }: { recipe: VfxRecipe }) {
  const { effect, source } = useEffectEditor();
  const { rim, edge, jump } = useSavedRows();
  const parent = effect.lineage.at(-2);
  const count = effect.frames.length;
  return (
    <InspectorPanel title="Saved variant">
      <InspectorSection label="MADE HERE" rule="none">
        <Facts
          label="Made here"
          rows={[
            ...(parent ? ([["From", shortCandidateId(parent)]] as const) : []),
            ["Opacity", `${recipe.opacity}%`],
            ["Scale", scaleName(recipe.scale)],
            ["Frames changed", `${count} of ${count}`],
          ]}
        />
      </InspectorSection>
      <InspectorSection label="MADE BY AI">
        <Facts
          label="Made by AI"
          rows={[
            ["Source sheet", source],
            ["New AI requests", "0"],
          ]}
        />
      </InspectorSection>
      <InspectorSection label="MEASURED AGAIN">
        <Measured label="Measured again" rows={[rim, edge, ...jump]} />
      </InspectorSection>
      <InspectorSection>
        <Hint>
          Approve it as its own Asset, so both{" "}
          {recipe.scale < 100 ? "sizes" : "strengths"} stay in your Library.
        </Hint>
      </InspectorSection>
    </InspectorPanel>
  );
}

const worksOffline = [
  "Play on snow and cave",
  "Clean edges, change opacity or scale",
  "Approve and build the Godot files",
];

function EdgesInspector() {
  const { ctx, job, effect } = useEffectEditor();
  const { rim, lost, changed, jump } = useSavedRows();
  const { frames, pictureSize, plays } = effect;
  const ring = job.request.vfx?.parts.some(({ role }) => role === "ring");
  return (
    <InspectorPanel
      title={ctx.connected ? "Ready to approve" : "Working offline"}
    >
      <InspectorSection label="MEASURED IN THE SAVED FILE" rule="none">
        <Measured
          label="Measured in the saved file"
          rows={[rim, lost, changed, ...jump]}
        />
      </InspectorSection>
      {ctx.connected ? (
        <InspectorSection>
          <h3 className="vfx-heading" data-size="small">
            Look for yourself
          </h3>
          <p className="vfx-ask">
            Can you see the ground through the{" "}
            {ring === true ? "ring" : "effect"}?
          </p>
          <p className="vfx-ask">Does the glow feel right on both?</p>
        </InspectorSection>
      ) : (
        <>
          <InspectorSection>
            <h3 className="vfx-heading" data-size="small">
              Works now
            </h3>
            <ul className="vfx-works">
              {worksOffline.map((what) => (
                <li key={what}>{what}</li>
              ))}
            </ul>
          </InspectorSection>
          <InspectorSection>
            <h3 className="vfx-heading" data-size="small">
              Needs Codex
            </h3>
            <Hint>Drawing new candidates. Your form is kept as a draft.</Hint>
          </InspectorSection>
        </>
      )}
      <InspectorSection label="THE FILE">
        <Facts
          label="The file"
          rows={[
            [
              "Sheet",
              `${pictureSize * frames.length} × ${pictureSize} px · PNG`,
            ],
            ["Frames", `${timing(frames)} · ${plays}`],
            ["Palette and cutoff", "not applied"],
          ]}
        />
      </InspectorSection>
      <InspectorSection>
        {ctx.connected ? (
          <Hint>
            Changing size, opacity or edges later opens this check again.
          </Hint>
        ) : (
          <Facts label="Requests" rows={[["AI requests sent", "0"]]} />
        )}
      </InspectorSection>
    </InspectorPanel>
  );
}

function useClockHotkeys(clock: EffectClockStore) {
  const { effect, surface } = useEffectEditor();
  useHotkeys(
    [
      {
        hotkey: clipShortcuts.play,
        callback: (event) => {
          if (!keepsSpace(event)) {
            event.preventDefault();
            togglePlay(clock, effect.frames);
          }
        },
      },
      {
        hotkey: clipShortcuts.previousCell,
        callback: () => {
          stepFrame(clock, effect.frames, -1);
        },
      },
      {
        hotkey: clipShortcuts.nextCell,
        callback: () => {
          stepFrame(clock, effect.frames, 1);
        },
      },
    ],
    {
      enabled: () => acceptsShortcuts(surface.current),
      ignoreInputs: true,
      ignoreDefaultPrevented: true,
      preventDefault: false,
      conflictBehavior: "allow",
    }
  );
}

function LoopsPage({ recipe }: { recipe: VfxRecipe }) {
  const { ctx, effect, surface, base } = useEffectEditor();
  const clock = useEffectClock(surface, effect.frames, effect.plays === "loop");
  useClockHotkeys(clock);
  const index = usePlayedFrame(clock, effect.frames);
  const variant = isVariant(recipe);
  const status = useSavedStatus(variant);
  const online = variant
    ? `F${index + 1} on both grounds`
    : `F${index + 1} on both grounds, read from the saved file`;
  return (
    <EffectPage
      views={<LoopSwitch />}
      status={status}
      stage={{
        panes: twoGrounds((ground) => ({
          picture: effect.pictures[effect.frames[index]?.picture ?? ""],
          alt: `${base} on ${ground}, F${index + 1}`,
          label: capitalized(ground),
          note: ground === "snow" ? "loop 1" : "loop 2",
        })),
        columns: 2,
        height: variant ? "variant" : "loops",
      }}
      under={
        <>
          <EffectTransport
            clock={clock}
            frames={effect.frames}
            note={
              ctx.connected
                ? online
                : "Plays from the saved file, no connection needed"
            }
          />
          {variant ? (
            <BothKept recipe={recipe} index={index} />
          ) : (
            <SavedSheets />
          )}
        </>
      }
      inspector={
        variant ? <VariantInspector recipe={recipe} /> : <EdgesInspector />
      }
    />
  );
}

function FramesPage({ recipe }: { recipe: VfxRecipe }) {
  const { effect, base } = useEffectEditor();
  const { index, name, select } = useShownFrame();
  const variant = isVariant(recipe);
  const status = useSavedStatus(variant);
  const { frames, pictures } = effect;
  return (
    <EffectPage
      views={<LoopSwitch />}
      status={status}
      stage={{
        panes: twoGrounds((ground) => ({
          picture: pictures[frames[index]?.picture ?? ""],
          alt: `${base} on ${ground}, ${name}`,
          label: capitalized(ground),
          note: name,
        })),
        columns: 2,
      }}
      under={
        <FrameStrip
          title={`${base} frames`}
          note="read from the saved file"
          frames={frames.map(({ picture, durationMs }) => ({
            picture: pictures[picture],
            caption: `${durationMs} ms`,
          }))}
          selected={index}
          onSelect={select}
        />
      }
      inspector={
        variant ? <VariantInspector recipe={recipe} /> : <EdgesInspector />
      }
    />
  );
}

/** A Candidate made on this Mac, played from its saved file. */
export function SavedPage({ recipe }: { recipe: VfxRecipe }) {
  const { store } = useEffectEditor();
  const loops = useSelector(store, (state) => state.loops);
  return loops ? <LoopsPage recipe={recipe} /> : <FramesPage recipe={recipe} />;
}
