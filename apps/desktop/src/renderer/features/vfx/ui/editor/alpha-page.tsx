import { Button } from "@gameartcraft/ui/components/button";
import { useSelector } from "@tanstack/react-store";

import {
  Facts,
  Hint,
  InspectorPanel,
  InspectorSection,
  Notice,
} from "../../../editor/ui/workspace/inspector-kit";
import { change } from "../../store/draft";
import { turnPage } from "../../store/editor";
import {
  cellPx,
  noRim,
  capitalized,
  frameRange,
  framesWith,
  px,
  rimIsGuess,
  thousands,
  total,
} from "../../store/effect";
import { Choice, FrameStrip } from "../effect-controls";
import { AlphaJobs, lookalike, PartName } from "./alpha-parts";
import { CleanPage } from "./clean-page";
import { backgroundName, useEffectEditor } from "./effect-editor-env";
import { EffectPage, twoGrounds, useShownFrame } from "./effect-page";
import type { Pane } from "./effect-stage";
import { RimCallout } from "./rim-callout";
import { SaveNotice } from "./save-notice";

function LookSwitch() {
  const { store } = useEffectEditor();
  const look = useSelector(store, (state) => state.look);
  return (
    <Choice
      label="Look at"
      size="view"
      value={look}
      options={[
        ["image", "Image"],
        ["rim", "Rim"],
        ["alpha", "Alpha"],
      ]}
      onChange={(next) => {
        store.setState((state) => ({ ...state, look: next }));
      }}
    />
  );
}

/** The shown frame on both grounds as its picture, its rim or its alpha. */
function useLookPanes() {
  const { store, effect, base } = useEffectEditor();
  const look = useSelector(store, (state) => state.look);
  const { index, name } = useShownFrame();
  const frame = effect.frames[index];
  const background = backgroundName(effect);
  const pictures = {
    image: effect.pictures[frame?.picture ?? ""],
    rim: effect.pictures[frame?.rim ?? ""],
    alpha: effect.pictures[frame?.alpha ?? ""],
  };
  const subject = {
    image: base,
    rim: `The rim of ${base}`,
    alpha: `The alpha of ${base}`,
  }[look];
  return twoGrounds((ground) => ({
    picture: pictures[look],
    alt: `${subject} on ${ground}, ${name}`,
    label: capitalized(ground),
    note: name,
    children: (scale) =>
      look === "alpha" ? null : (
        <RimCallout box={frame?.rimBox} colour={background} scale={scale} />
      ),
  }));
}

const share = (part: number, whole: number) =>
  part * 2 > whole ? "most of the glow" : "part of the glow";

/** Nothing was measured. A guess still leaves the way to clean by eye. */
function NothingFound({
  startCleaning,
}: {
  startCleaning: (edgeColour: number) => void;
}) {
  const { effect, base } = useEffectEditor();
  const { edge } = effect;
  return edge !== null && rimIsGuess(effect) ? (
    <>
      <Notice
        tone="muted"
        title={`Do you still see ${backgroundName(effect)}?`}
      >
        No part was sent to compare with, so a thick rim can pass for your art.
      </Notice>
      <Button
        variant="secondary"
        onClick={() => {
          // Far enough past the guess for the first change to show.
          startCleaning(Math.min(edge.suggested + 10, 100));
        }}
      >
        Clean the edges anyway
      </Button>
    </>
  ) : (
    <Notice tone="success" title="Nothing left to clean">
      {base} keeps every soft pixel. Use Variant for opacity or scale.
    </Notice>
  );
}

/** Finds the rim on both grounds before anything changes. */
function RimPage() {
  const { store, recipeForm, effect } = useEffectEditor();
  const panes = useLookPanes();
  const { index, name, select } = useShownFrame();
  const { frames, pictures, source, edge } = effect;
  const matte = source.background ?? edge?.embeddedMatte;
  const background = backgroundName(effect);
  const rims = framesWith(frames, ({ rim }) => rim > 0);
  const rim = total(frames, "rim");
  const soft = total(frames, "soft");
  const erased = total(frames, "cutoffErases");
  const own = lookalike(effect);
  const guess = rimIsGuess(effect);
  let clean = `No frame has a ${background} rim`;
  if (edge === null) {
    clean = "Codex drew it with a clear background";
  } else if (guess) {
    clean = `No ${background} rim found`;
  }
  const startCleaning = (edgeColour: number) => {
    recipeForm.setFieldValue("draft", (draft) => change(draft, { edgeColour }));
    store.setState((state) => turnPage(state, {}));
  };
  return (
    <EffectPage
      views={<LookSwitch />}
      status={
        rims.length > 0
          ? {
              tone: "warning",
              title: `${rims.length} of ${frames.length} frames have a ${background} rim`,
              detail: `${name} on both grounds · nothing changed yet`,
            }
          : {
              tone: guess ? "muted" : "success",
              title: clean,
              detail: guess
                ? `${name} on both grounds · look at the edges`
                : `${name} on both grounds · nothing to clean`,
            }
      }
      stage={{ panes, columns: 2 }}
      under={
        <FrameStrip
          title="Frames"
          note="rim pixels · click one to look"
          frames={frames.map(({ picture, measure }) => ({
            picture: pictures[picture],
            caption: measure.rim > 0 ? cellPx(measure.rim) : noRim(guess),
            tone: measure.rim > 0 ? "warning" : undefined,
          }))}
          selected={index}
          onSelect={select}
        />
      }
      inspector={
        <InspectorPanel title="Alpha">
          <InspectorSection rule="none">
            <AlphaJobs cutoff={false} />
          </InspectorSection>
          {rim > 0 && own && matte !== undefined && (
            <InspectorSection>
              <h3 className="vfx-heading">Not the same {background}</h3>
              <div className="vfx-colours">
                <i style={{ background: matte }} />
                <span>
                  Left from the background
                  <code>{matte}</code>
                </span>
              </div>
              <div className="vfx-colours">
                <i style={{ background: own.colour }} />
                <span>
                  <PartName own={own}>
                    {(part, version) => (
                      <span>
                        Your {part}
                        {version !== undefined && `, ${version}`}
                      </span>
                    )}
                  </PartName>
                  <code>{own.colour}</code>
                </span>
              </div>
            </InspectorSection>
          )}
          <InspectorSection label="WHOLE SHEET">
            <Facts
              label="Whole sheet"
              rows={[
                ["Rim pixels", px(rim), rim > 0 ? "warning" : "success"],
                [
                  "Frames with a rim",
                  rims.length === 0 ? "none" : frameRange(rims),
                ],
                ["Soft pixels to keep", px(soft)],
              ]}
            />
          </InspectorSection>
          <InspectorSection>
            <h3 className="vfx-heading">Why is Cutoff off?</h3>
            <Hint>
              {erased > 0
                ? `It would erase ${thousands(erased)} soft pixels, ${share(erased, soft)}.`
                : "It makes every pixel solid or clear. An effect needs the ones in between."}
            </Hint>
          </InspectorSection>
          {rim > 0 && edge !== null && (
            <InspectorSection>
              <Button
                onClick={() => {
                  startCleaning(edge.suggested);
                }}
              >
                Clean the {background} rim
              </Button>
            </InspectorSection>
          )}
          {rim === 0 && (
            <InspectorSection>
              <NothingFound startCleaning={startCleaning} />
            </InspectorSection>
          )}
          <SaveNotice />
        </InspectorPanel>
      }
    />
  );
}

/** Shows what Cutoff would do here, and why it stays off. */
function CutoffPage() {
  const { store, recipeForm, effect, base } = useEffectEditor();
  const look = useSelector(store, (state) => state.look);
  const looked = useLookPanes();
  const { index, name, select } = useShownFrame();
  const { frames, pictures, edge } = effect;
  const frame = frames[index];
  const erased = total(frames, "cutoffErases");
  const rim = total(frames, "rim");
  const row = (label: "Now" | "With Cutoff", picture: string | undefined) =>
    twoGrounds((ground) => ({
      picture: pictures[picture ?? ""],
      alt: `${base} ${label === "Now" ? "now" : "with Cutoff"} on ${ground}, ${name}`,
      label,
      note: ground,
    })).map((pane): Pane => ({ ...pane, id: `${label} ${pane.id}` }));
  return (
    <EffectPage
      views={<LookSwitch />}
      status={{
        tone: "danger",
        title: "Cutoff is off for this spell",
        detail: "Example only · nothing is erased",
      }}
      stage={{
        panes:
          look === "image"
            ? [
                ...row("Now", frame?.picture),
                ...row("With Cutoff", frame?.cutoff),
              ]
            : looked,
        columns: 2,
      }}
      under={
        <FrameStrip
          title="With Cutoff"
          note="soft pixels it would erase in each frame"
          frames={frames.map(({ cutoff, measure }) => ({
            picture: pictures[cutoff],
            caption: thousands(measure.cutoffErases),
            tone: measure.cutoffErases > 0 ? "danger" : undefined,
          }))}
          selected={index}
          onSelect={select}
        />
      }
      inspector={
        <InspectorPanel title="Alpha">
          <InspectorSection rule="none">
            <AlphaJobs cutoff />
          </InspectorSection>
          <InspectorSection>
            <h3 className="vfx-heading">Why you can’t use it here</h3>
            <Hint>
              Cutoff makes every pixel fully solid or fully clear. A glow is
              made of the pixels in between.
            </Hint>
          </InspectorSection>
          <InspectorSection label="IT WOULD CHANGE">
            <Facts
              label="It would change"
              rows={[
                ["Soft pixels erased", px(erased), "danger"],
                ["Ground seen through the glow", "lost", "danger"],
              ]}
            />
          </InspectorSection>
          <InspectorSection>
            <Notice tone="muted" title="You can use it on solid art">
              Characters and items with hard edges still get Cutoff.
            </Notice>
          </InspectorSection>
          {rim > 0 && edge !== null && (
            <InspectorSection>
              <Button
                onClick={() => {
                  recipeForm.setFieldValue("draft", (draft) =>
                    change(draft, { edgeColour: edge.suggested })
                  );
                  store.setState((state) => turnPage(state, { cutoff: false }));
                }}
              >
                Clean the rim with Edge color
              </Button>
            </InspectorSection>
          )}
        </InspectorPanel>
      }
    />
  );
}

/** The Alpha tool: find the rim, clean it, or read why Cutoff is off. */
export function AlphaPage() {
  const { store, effect, preview } = useEffectEditor();
  const cutoff = useSelector(store, (state) => state.cutoff);
  if (cutoff) {
    return <CutoffPage />;
  }
  return effect.edge !== null && preview.asked.edgeColour !== null ? (
    <CleanPage edge={effect.edge} />
  ) : (
    <RimPage />
  );
}
