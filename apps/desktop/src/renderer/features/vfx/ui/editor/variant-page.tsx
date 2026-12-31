import {
  Facts,
  InspectorPanel,
  InspectorSection,
  Notice,
} from "../../../editor/ui/workspace/inspector-kit";
import { change } from "../../store/draft";
import {
  capitalized,
  frameRange,
  framesWith,
  isVariant,
  plural,
  scaleName,
  total,
} from "../../store/effect";
import { FrameStrip } from "../effect-controls";
import { DraftActions, HoldBefore } from "./draft-actions";
import { DraftSlider } from "./draft-slider";
import { useEffectEditor } from "./effect-editor-env";
import {
  EffectPage,
  PreviewTag,
  twoGrounds,
  useCompare,
  useShownFrame,
} from "./effect-page";
import type { PageStatus } from "./effect-page";
import type { StageView } from "./effect-stage";
import { SaveNotice } from "./save-notice";

interface Look {
  opacity: number;
  scale: number;
}

/** "70%", "0.8×" or both. */
const shortName = ({ opacity, scale }: Look) =>
  [
    ...(opacity < 100 ? [`${opacity}%`] : []),
    ...(scale < 100 ? [scaleName(scale)] : []),
  ].join(" · ") || "as drawn";

/** A frame's cell has room for one of them. The header chip has both. */
const cellName = ({ opacity, scale }: Look) =>
  shortName({ opacity: scale < 100 ? 100 : opacity, scale });

const longName = ({ opacity, scale }: Look) =>
  [
    ...(opacity < 100 ? [`opacity ${opacity}`] : []),
    ...(scale < 100 ? [`scale ${scaleName(scale)}`] : []),
  ].join(" and ");

function useVariantStatus(index: number): PageStatus {
  const { preview, effect, base } = useEffectEditor();
  const broken = total(preview.frames, "brokenLines");
  if (broken > 0) {
    const where = preview.frames[index]?.brokenLine
      ? `F${index + 1} up close`
      : frameRange(framesWith(preview.frames, (one) => one.brokenLines > 0));
    return {
      tone: "warning",
      title: `Thin lines lose pixels at ${scaleName(preview.recipe.scale)}`,
      detail: `${where} · ${plural(broken, "line")} in ${effect.frames.length} frames`,
    };
  }
  return isVariant(preview.recipe)
    ? {
        tone: "warning",
        title: `Previewing ${longName(preview.recipe)}`,
        detail: "Not saved yet · no AI request",
      }
    : {
        tone: "muted",
        title: "Nothing changed yet",
        detail: `${base} stays as it is`,
      };
}

function useVariantStage() {
  const { effect, preview, base } = useEffectEditor();
  const { index, name } = useShownFrame();
  const broken = total(preview.frames, "brokenLines") > 0;
  const { compare, held, views } = useCompare(broken ? "split" : "after");
  const original = effect.pictures[effect.frames[index]?.picture ?? ""];
  const after = held ? original : preview.frames[index]?.picture;
  const brokenLine = preview.frames[index]?.brokenLine;
  const over = (
    <PreviewTag
      value={(which) =>
        shortName(preview[which === "asked" ? "asked" : "recipe"])
      }
    />
  );
  const stage: StageView =
    compare === "split"
      ? {
          panes: [
            {
              id: "before",
              ground: "cave",
              picture: original,
              alt: `${base} before on cave, ${name}`,
              label: "Before",
              note: base,
            },
            {
              id: "after",
              ground: "cave",
              picture: after,
              alt: `${base} after on cave, ${name}`,
              label: held ? "Before" : "After",
              note: held ? base : shortName(preview.recipe),
            },
          ],
          columns: 2,
          startScale: brokenLine ? 14 : undefined,
          startAt: brokenLine,
          over,
        }
      : {
          panes: twoGrounds((ground) => ({
            picture: compare === "before" ? original : after,
            alt: `${base} ${compare} on ${ground}, ${name}`,
            label: capitalized(ground),
            note: held ? `${name} before` : name,
          })),
          columns: 2,
          over,
        };
  return { stage, views, broken };
}

/** Opacity and scale of every frame, made on this Mac. */
export function VariantPage() {
  const { store, effect, preview, base, source } = useEffectEditor();
  const { index, select } = useShownFrame();
  const status = useVariantStatus(index);
  const { stage, views, broken } = useVariantStage();
  const { opacity, scale } = preview.asked;
  const set = (recipe: Partial<Look>) => {
    store.setState((state) => ({
      ...state,
      draft: change(state.draft, recipe),
    }));
  };
  const parent = effect.lineage.at(-1)?.recipe;
  return (
    <EffectPage
      views={views}
      status={status}
      stage={stage}
      under={
        <FrameStrip
          title="Frames"
          note={`all ${effect.frames.length} change together`}
          frames={preview.frames.map(({ picture }) => ({
            picture,
            caption:
              preview.state === "updating" ? "—" : cellName(preview.recipe),
            tone: "text",
          }))}
          selected={index}
          onSelect={select}
        />
      }
      inspector={
        <InspectorPanel title="Variant" badge="on this Mac">
          <InspectorSection rule="none">
            <DraftSlider
              label="Opacity"
              value={opacity}
              shown={`${opacity}%`}
              min={5}
              ends={["Fainter", "As drawn"]}
              onChange={(next) => {
                set({ opacity: next });
              }}
            />
          </InspectorSection>
          <InspectorSection>
            <DraftSlider
              label="Scale"
              value={scale}
              shown={scaleName(scale)}
              min={40}
              ends={["Smaller", "As drawn"]}
              onChange={(next) => {
                set({ scale: next });
              }}
            />
            {broken && (
              <Notice tone="warning" title="One-pixel lines break">
                Keep 1×, or make a new spell at a smaller Target Size.
              </Notice>
            )}
          </InspectorSection>
          <InspectorSection label="WHERE IT COMES FROM">
            <Facts
              label="Where it comes from"
              rows={[
                ["AI made", source],
                [
                  parent?.edgeColour === null || !parent
                    ? "Starts from"
                    : "Cleaned here",
                  base,
                ],
                ["This variant", "new Candidate"],
                ["AI requests", "0"],
              ]}
            />
          </InspectorSection>
          <SaveNotice />
          <HoldBefore />
          <DraftActions reset={{ opacity: 100, scale: 100 }} />
        </InspectorPanel>
      }
    />
  );
}
