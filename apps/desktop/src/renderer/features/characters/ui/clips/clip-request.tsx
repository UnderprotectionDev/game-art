import type { Facing, GenerationJob } from "@gameartcraft/contracts";
import { PROMPT_MAX_UTF16_UNITS } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";
import { Textarea } from "@gameartcraft/ui/components/textarea";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { useForm, useSelector } from "@tanstack/react-form";
import { useHotkey } from "@tanstack/react-hotkeys";
import { ArrowRight, Plus } from "lucide-react";
import { useId, useRef } from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { acceptsShortcuts } from "../../../../shortcuts";
import { motionPresets } from "../../../animations/ui/motion-presets";
import type { GenerationGate } from "../../../jobs/ui/generation-gate";
import { generationBlock } from "../../../tilesets/ui/use-tileset-requests";
import {
  BackAction,
  sendResults,
  SentAction,
  SentSlot,
  SharedFacts,
  slotNote,
  SubmitArea,
  submitShortcut,
  taken,
  TakenNote,
} from "../views/request-parts";
import { useSendDirections } from "../views/view-request-send";
import type { Outcome } from "../views/view-request-send";
import type { OpenJob } from "../views/view-review-model";
import { facingRing, facingWords, newPlan } from "../views/view-words";
import { Compass } from "../views/views-compass";
import { tilePicture, ViewPicture } from "../views/views-picture";
import type { ClipLaunch } from "./clip-launch";
import { clipPrompt, clipRequest } from "./clip-request-body";
import { clipStep, clipTarget } from "./clip-tiles";
import type { ClipStep, ClipTile } from "./clip-tiles";
import { presetSettings, sendsStep, useCharacterClips } from "./clips-data";
import type {
  ClipsCore,
  ClipSettings,
  ClipsPlace,
  ClipsState,
} from "./clips-data";
import { ClipStill, StepPicture } from "./clips-picture";

import "../views/view-request.css";
import "../views/views.css";
import "./clips.css";

interface ClipRequestProps {
  launch: ClipLaunch;
  core: ClipsCore & {
    jobs: Pick<CoreQueryUtils["jobs"], "start">;
    styles: Pick<CoreQueryUtils["styles"], "listPalettes">;
  };
  projectId: string;
  gate: GenerationGate;
  listing: readonly GenerationJob[];
  /** How many pictures one request can send, once that is known. */
  referenceLimit?: number;
  openJob: OpenJob;
  openConnection?: () => void;
  /** Back to the character's animations. */
  openAnimations?: () => void;
  openViews?: (characterAssetId: string) => void;
  close?: () => void;
  /** Codex has at least one of the directions. */
  onSent?: () => void;
}
type Ready = Extract<ClipsState, { state: "ready" }>;

const frameCounts = ["4", "6", "8"] as const;
const plays = [
  ["loop", "Loop"],
  ["once", "Once"],
] as const;

const clips = (count: number) => `${count} ${count === 1 ? "clip" : "clips"}`;

function actionLabel(action: string, tiles: readonly ClipTile[]) {
  const [only] = tiles;
  if (only === undefined || tiles.length > 1) {
    return only === undefined ? "Make clips" : `Make ${clips(tiles.length)}`;
  }
  const again = only.state === "rejected" || only.approved !== undefined;
  const direction = facingWords[only.facing].name.toLowerCase();
  return `${again ? "Redo" : "Make"} ${direction} ${action.toLocaleLowerCase("en")}`;
}

function Choice<Value extends string>({
  label,
  value,
  options,
  disabled,
  onPick,
}: {
  label: string;
  value: Value;
  options: readonly (readonly [Value, string])[];
  disabled: boolean;
  onPick: (value: Value) => void;
}) {
  return (
    <ToggleGroup
      aria-label={label}
      value={[value]}
      disabled={disabled}
      onValueChange={(next: unknown[]) => {
        const picked = options.find(([id]) => id === next[0]);
        if (picked !== undefined) {
          onPick(picked[0]);
        }
      }}
    >
      {options.map(([id, name]) => (
        <ToggleGroupItem key={id} value={id}>
          {name}
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  );
}

const columns = (count: number) => (count > 4 ? 3 : Math.min(count, 2));

interface Slot {
  facing: Facing;
  tile: ClipTile;
  step?: ClipStep;
}

function Pictures({
  label,
  slots,
  children,
}: {
  label: string;
  slots: readonly Slot[];
  children: (slot: Slot) => ReactNode;
}) {
  return (
    <div
      className="clip-request-pictures"
      data-columns={columns(slots.length)}
      // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- One picture for each direction, drawn as one.
      role="img"
      aria-label={label}
    >
      {slots.map((slot) => (
        <span key={slot.facing}>
          {children(slot)}
          {slots.length > 1 && <b>{facingWords[slot.facing].short}</b>}
        </span>
      ))}
    </div>
  );
}

function imageWords(slots: readonly Slot[]) {
  const counts = slots.map(({ step }) => (step ? 2 : 1));
  const [least, most] = [Math.min(...counts), Math.max(...counts)];
  if (slots.length === 0) {
    return "No images";
  }
  const count = least === most ? `${most}` : `${least} or ${most}`;
  return `${count} ${most === 1 ? "image" : "images"}${slots.length > 1 ? " each" : ""}`;
}

/** The pictures every direction sends, and what comes back. */
function Stage({
  place,
  ready: { character, viewTiles },
  action,
  slots,
  outcomes,
  stepHeldBack,
  openJob,
}: {
  place: ClipsPlace;
  ready: Ready;
  action: string;
  slots: readonly Slot[];
  outcomes: Partial<Record<Facing, Outcome>>;
  /** A step exists, but Codex takes one picture. */
  stepHeldBack: boolean;
  openJob: OpenJob;
}) {
  const steps = slots.filter(({ step }) => step !== undefined);
  const [first] = steps;
  const box = [240, 130, 80][columns(slots.length) - 1] ?? 240;
  const lowerAction = action.toLocaleLowerCase("en");
  return (
    <section className="view-request-stage" aria-label="Will go to Codex">
      <header>
        <div>
          <h2>Will go to Codex</h2>
          <p>Each direction starts from its own approved view.</p>
        </div>
        <p>
          <i aria-hidden="true" /> {imageWords(slots)}
        </p>
      </header>
      <div className="view-request-flow">
        <figure>
          <div data-role="character">
            <span className="view-request-role">
              <i aria-hidden="true" /> View
            </span>
            <Pictures
              label={`Approved views: ${slots.map(({ facing }) => facingWords[facing].name).join(", ")}`}
              slots={slots}
            >
              {({ facing }) => {
                const view = viewTiles.get(facing);
                const source = view && tilePicture(view);
                return (
                  source && (
                    <ViewPicture
                      place={place}
                      source={source}
                      alt=""
                      box={box}
                      pixels={character.targetSize.width}
                    />
                  )
                );
              }}
            </Pictures>
          </div>
          <figcaption>
            <strong>{character.name}</strong>
            <p>Gives the look and the angle</p>
          </figcaption>
        </figure>
        <Plus size={28} strokeWidth={2.2} aria-hidden="true" />
        <figure>
          <div data-role="step">
            <span className="view-request-role">
              <i aria-hidden="true" /> Step
            </span>
            {steps.length > 0 ? (
              <Pictures
                label={`Steps: ${steps
                  .map(
                    ({ step }) =>
                      step &&
                      `${facingWords[step.facing].name} ${lowerAction}, frame ${step.frame}`
                  )
                  .join(", ")}`}
                slots={slots}
              >
                {({ step }) =>
                  step && <StepPicture place={place} step={step} box={box} />
                }
              </Pictures>
            ) : (
              <p>
                {stepHeldBack
                  ? "Codex takes 1 image this time, so no step goes with it."
                  : `No approved ${lowerAction} to take a step from yet.`}
              </p>
            )}
          </div>
          <figcaption>
            <strong>
              {first?.step === undefined
                ? "In words"
                : `${facingWords[first.step.facing].short} ${lowerAction}, frame ${first.step.frame}${steps.length > 1 ? " and others" : ""}`}
            </strong>
            <p>
              {first === undefined
                ? "The motion is only described"
                : "Gives the step only"}
            </p>
          </figcaption>
        </figure>
        <ArrowRight size={28} strokeWidth={2.2} aria-hidden="true" />
        <figure>
          <ol aria-label="New clips" data-columns={columns(slots.length)}>
            {slots.map(({ facing, tile }) => {
              const arrived = tile.state === "inReview" ? tile : undefined;
              const target = arrived && clipTarget(arrived);
              return (
                <SentSlot
                  key={facing}
                  facing={facing}
                  note={slotNote(outcomes[facing], tile.state)}
                  review={
                    arrived &&
                    (() => {
                      openJob(arrived.jobId, "review");
                    })
                  }
                >
                  {target && (
                    <ClipStill
                      place={place}
                      target={target}
                      frame={1}
                      box={slots.length > 4 ? 64 : 128}
                    />
                  )}
                </SentSlot>
              );
            })}
          </ol>
          <figcaption>
            <strong>{clips(slots.length)}</strong>
            <p>You approve each one in Jobs.</p>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

const missingTiles: ReadonlyMap<Facing, ClipTile> = new Map(
  facingRing.map((facing) => [facing, { state: "missing", facing }])
);

const tilesOf = ({ actions }: Ready, action: string) =>
  actions.find(({ name }) => name === action)?.tiles ?? missingTiles;

const settingsOf = ({ actions }: Ready, name: string): ClipSettings =>
  actions.find((action) => action.name === name)?.settings ??
  presetSettings(name);

/** The preset the form opens on: the first one the character lacks. */
const newAction = ({ actions }: Ready) =>
  ["Walk", ...motionPresets.map(({ label }) => label)].find((label) =>
    actions.every(({ name }) => name !== label)
  ) ?? "Walk";

function Picture({
  place,
  ready: { character, viewTiles },
  facing,
}: {
  place: ClipsPlace;
  ready: Ready;
  facing: Facing | undefined;
}) {
  const view = facing && viewTiles.get(facing);
  const source = view && tilePicture(view);
  return source ? (
    <ViewPicture
      place={place}
      source={source}
      alt=""
      box={40}
      pixels={character.targetSize.width}
    />
  ) : null;
}

/** The action to draw. Only a new one is picked here. */
function ActionField({
  picks,
  action,
  name,
  disabled,
  onAction,
  children,
}: {
  picks: boolean;
  action: string;
  /** The character's name. */
  name: string;
  disabled: boolean;
  onAction: (action: string) => void;
  /** The character's picture. */
  children: ReactNode;
}) {
  const id = useId();
  return picks ? (
    <section>
      <h3>
        <label htmlFor={id}>Action</label>
      </h3>
      <NativeSelect
        id={id}
        value={action}
        disabled={disabled}
        onChange={({ target }) => {
          onAction(target.value);
        }}
      >
        {motionPresets.map(({ label }) => (
          <NativeSelectOption key={label} value={label}>
            {label}
          </NativeSelectOption>
        ))}
      </NativeSelect>
    </section>
  ) : (
    <section>
      <h3>Action</h3>
      <div className="view-request-character">
        <span>{children}</span>
        <strong>{action}</strong>
        <code>{name}</code>
      </div>
    </section>
  );
}

function ViewlessNote({
  facings,
  openViews,
}: {
  /** The directions without an approved view. */
  facings: readonly Facing[];
  openViews?: () => void;
}) {
  return facings.length === 0 ? null : (
    <p>
      No approved view yet:{" "}
      {facings.map((facing) => facingWords[facing].short).join(", ")}.{" "}
      {openViews && (
        <Button type="button" variant="link" size={null} onClick={openViews}>
          Open views
        </Button>
      )}
    </p>
  );
}

// An approved direction can be drawn again; its clip stays until then.
const isTaken = ({ state }: ClipTile) =>
  state !== "approved" && taken[state] !== undefined;

function RequestForm({ ready, ...props }: ClipRequestProps & { ready: Ready }) {
  const { launch, core, projectId, listing, gate, referenceLimit } = props;
  const { openJob, openConnection, openAnimations, openViews, close } = props;
  const { character, viewTiles } = ready;
  const place = { core, projectId };
  const noteId = useId();
  const element = useRef<HTMLFormElement>(null);
  const opening = launch.action ?? newAction(ready);
  const form = useForm({
    defaultValues: {
      action: opening,
      facings: [...launch.facings],
      note: launch.note ?? "",
      frames: settingsOf(ready, opening).frames,
      plays: settingsOf(ready, opening).plays,
    },
    onSubmit: ({ value }) => {
      send(
        slotsOf(chosen).flatMap(({ facing, step }) => {
          const view = viewTiles.get(facing);
          return view?.state === "approved"
            ? [
                {
                  facing,
                  request: clipRequest({
                    projectId,
                    character,
                    viewRevisionId: view.revision.revisionId,
                    plan,
                    action: value.action,
                    settings: {
                      preset: settings.preset,
                      frames: value.frames,
                      plays: value.plays,
                    },
                    facing,
                    step,
                    note: value.note,
                  }),
                },
              ]
            : [];
        })
      );
    },
  });
  const { outcomes, pending, send } = useSendDirections({
    jobs: core.jobs,
    projectId,
    saved: core.characters.clips.key(),
    refused:
      "This direction can't be made now. It may be on its way or waiting for your decision, or its view changed. Check its animations, then try again.",
    onAccepted: (facing) => {
      form.setFieldValue("facings", (facings) =>
        facings.filter((item) => item !== facing)
      );
      props.onSent?.();
    },
  });
  const values = useSelector(form.store, (state) => state.values);
  const plan = character.plan ?? newPlan;
  const settings = settingsOf(ready, values.action);
  const tiles = tilesOf(ready, values.action);
  const hasView = (facing: Facing) =>
    viewTiles.get(facing)?.state === "approved";
  const all = facingRing.flatMap((facing) => tiles.get(facing) ?? []);
  const chosen = all.filter(
    (tile) =>
      values.facings.includes(tile.facing) &&
      !isTaken(tile) &&
      hasView(tile.facing)
  );
  const steps = sendsStep(referenceLimit);
  const slotsOf = (wanted: readonly ClipTile[]): Slot[] =>
    wanted.map((tile) => ({
      facing: tile.facing,
      tile,
      step: steps ? clipStep(tiles, tile.facing) : undefined,
    }));
  const viewless = facingRing.filter((facing) => !hasView(facing));
  const { sent, errors } = sendResults(outcomes, chosen);
  const [firstSent] = sent;
  const block = generationBlock(gate, listing);
  const canSend = block === undefined && !pending && chosen.length > 0;
  useHotkey(
    submitShortcut,
    () => {
      element.current?.requestSubmit();
    },
    {
      enabled: () => canSend && acceptsShortcuts(element.current),
      ignoreInputs: false,
      conflictBehavior: "allow",
    }
  );
  const longestTitle = Math.max(
    ...facingRing.map(
      (facing) => clipPrompt(character.name, values.action, facing).length
    )
  );
  const back = {
    label: "Back to animations",
    onBack: openAnimations,
    close,
  };
  return (
    <div className="view-request clip-request">
      <form
        ref={element}
        aria-label="Make direction clips"
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          if (canSend) {
            void form.handleSubmit();
          }
        }}
      >
        <div className="view-request-fields">
          <header>
            <h2>Generate</h2>
            <BackAction
              {...back}
              variant="ghost"
              className="view-request-back"
            />
          </header>
          <ActionField
            picks={launch.action === undefined}
            action={values.action}
            name={character.name}
            disabled={pending || sent.length > 0}
            onAction={(action) => {
              const next = settingsOf(ready, action);
              form.setFieldValue("action", action);
              form.setFieldValue("frames", next.frames);
              form.setFieldValue("plays", next.plays);
            }}
          >
            <Picture
              place={place}
              ready={ready}
              facing={chosen[0]?.facing ?? launch.facings[0]}
            />
          </ActionField>
          <section>
            <h3>Directions</h3>
            <Compass
              label="Directions to make"
              selected={chosen.map(({ facing }) => facing)}
              disabled={all
                .filter(
                  (tile) => pending || isTaken(tile) || !hasView(tile.facing)
                )
                .map(({ facing }) => facing)}
              onToggle={(facing) => {
                form.setFieldValue("facings", (facings) =>
                  facings.includes(facing)
                    ? facings.filter((item) => item !== facing)
                    : [...facings, facing]
                );
              }}
            />
            <TakenNote tiles={all.filter((tile) => isTaken(tile))} />
            <ViewlessNote
              facings={viewless}
              openViews={
                openViews &&
                (() => {
                  openViews(launch.characterAssetId);
                })
              }
            />
          </section>
          <section className="clip-request-choices">
            <div>
              <h3>Frames</h3>
              <Choice
                label="Frames"
                value={`${values.frames}`}
                options={frameCounts.map((count) => [count, count] as const)}
                disabled={pending}
                onPick={(count) => {
                  form.setFieldValue(
                    "frames",
                    ([4, 6, 8] as const).find((item) => `${item}` === count) ??
                      4
                  );
                }}
              />
            </div>
            <div>
              <h3>Plays</h3>
              <Choice
                label="Plays"
                value={values.plays}
                options={plays}
                disabled={pending}
                onPick={(next) => {
                  form.setFieldValue("plays", next);
                }}
              />
            </div>
          </section>
          <form.Field name="note">
            {(field) => (
              <section>
                <h3>
                  <label htmlFor={noteId}>Note (optional)</label>
                </h3>
                <Textarea
                  id={noteId}
                  placeholder="Describe what to keep or change…"
                  value={field.state.value}
                  maxLength={PROMPT_MAX_UTF16_UNITS - longestTitle - 2}
                  disabled={pending}
                  onBlur={field.handleBlur}
                  onChange={(event) => {
                    field.handleChange(event.target.value);
                  }}
                />
                {chosen.length > 1 && <p>Goes with every direction.</p>}
              </section>
            )}
          </form.Field>
          <hr />
          <SharedFacts
            title="Same in every direction"
            targetSize={character.targetSize}
            palette={character.palette}
            plan={plan}
            styles={core.styles}
            projectId={projectId}
          />
        </div>
        <footer>
          {sent.length > 0 && (
            <output>
              {clips(sent.length)} sent
              {chosen.length > 0 && !pending && ` · ${chosen.length} not sent`}
            </output>
          )}
          {!pending &&
            errors.map((error) => (
              <p key={error} role="alert">
                {error}
              </p>
            ))}
          {firstSent !== undefined && !pending && chosen.length === 0 ? (
            <>
              <SentAction
                tiles={all.filter(({ facing }) => outcomes[facing])}
                firstSent={firstSent}
                one="clip"
                openJob={openJob}
              />
              {openAnimations && <BackAction {...back} variant="secondary" />}
            </>
          ) : (
            <SubmitArea
              count={chosen.length}
              label={actionLabel(values.action, chosen)}
              one="clip"
              block={block}
              availability={gate.availability}
              pending={pending}
              openConnection={openConnection}
            />
          )}
        </footer>
      </form>
      <Stage
        place={place}
        ready={ready}
        action={values.action}
        slots={slotsOf(
          all.filter(
            (tile) =>
              chosen.includes(tile) || outcomes[tile.facing] !== undefined
          )
        )}
        outcomes={outcomes}
        openJob={openJob}
        stepHeldBack={
          !steps &&
          chosen.some(({ facing }) => clipStep(tiles, facing) !== undefined)
        }
      />
    </div>
  );
}

/** Generate, opened from a character's animations. Nothing is sent before the
 * user presses the action. */
export function ClipRequest(props: ClipRequestProps) {
  const { launch, core, projectId, openAnimations, close } = props;
  const state = useCharacterClips(
    { core, projectId },
    launch.characterAssetId,
    true
  );
  if (state.state === "ready") {
    return <RequestForm {...props} ready={state} />;
  }
  if (state.state === "loading") {
    return <output className="view-request-message">Loading character…</output>;
  }
  return (
    <div className="view-request-message">
      <p role="alert">{state.message}</p>
      {state.state === "error" && (
        <Button
          type="button"
          disabled={state.retrying}
          focusableWhenDisabled
          onClick={() => {
            state.retry();
          }}
        >
          Try again
        </Button>
      )}
      <BackAction
        label="Back to animations"
        onBack={openAnimations}
        close={close}
        variant="secondary"
      />
    </div>
  );
}
