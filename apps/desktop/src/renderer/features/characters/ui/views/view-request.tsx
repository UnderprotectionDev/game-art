import type {
  CharacterViews,
  Facing,
  GenerationJob,
  ViewPlan,
} from "@gameartcraft/contracts";
import { PROMPT_MAX_UTF16_UNITS } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Textarea } from "@gameartcraft/ui/components/textarea";
import { useForm, useSelector } from "@tanstack/react-form";
import { useFormatForDisplay, useHotkey } from "@tanstack/react-hotkeys";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Plus } from "lucide-react";
import { useId, useRef } from "react";
import type { ComponentProps, ReactNode } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { acceptsShortcuts, ariaShortcut } from "../../../../shortcuts";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import { sessionMessages } from "../../../generation/ui/components/generation-capabilities";
import type { GenerationGate } from "../../../jobs/ui/generation-gate";
import { generationBlock } from "../../../tilesets/ui/use-tileset-requests";
import type { ViewLaunch } from "./view-launch";
import { useSendViews, viewRequest } from "./view-request-send";
import type { Outcome } from "./view-request-send";
import { viewErrorMessage } from "./view-review-model";
import type { OpenJob } from "./view-review-model";
import { useApprovedPicture } from "./view-review-pictures";
import { viewTile } from "./view-tiles";
import type { ViewTile } from "./view-tiles";
import {
  cameraWords,
  carriedLabel,
  facingRing,
  facingWords,
  sideWord,
  viewTitle,
} from "./view-words";
import { CameraDrawing } from "./views-camera";
import { Compass } from "./views-compass";

import "./view-request.css";

interface ViewRequestProps {
  launch: ViewLaunch;
  characters: Pick<CoreQueryUtils["characters"], "views">;
  jobs: Pick<CoreQueryUtils["jobs"], "start" | "list" | "referencePreview">;
  styles: Pick<CoreQueryUtils["styles"], "listPalettes">;
  projectId: string;
  gate: GenerationGate;
  listing: readonly GenerationJob[];
  openJob: OpenJob;
  openConnection?: () => void;
  openViews?: (characterAssetId: string) => void;
  close?: () => void;
}

/** Why a direction can't be asked for. */
const taken: Partial<Record<ViewTile["state"], string>> = {
  approved: "Approved",
  making: "Being made",
  inReview: "Waiting for review",
};

const submitShortcut = "Mod+Enter";

function BackAction({
  launch,
  openViews,
  close,
  ...button
}: Pick<ViewRequestProps, "launch" | "openViews" | "close"> &
  Pick<ComponentProps<typeof Button>, "variant" | "className">) {
  return (
    <Button
      type="button"
      variant={button.variant}
      className={button.className}
      onClick={() => {
        close?.();
        openViews?.(launch.characterAssetId);
      }}
    >
      {openViews ? "Back to views" : "Close"}
    </Button>
  );
}

function views(count: number) {
  return `${count} ${count === 1 ? "view" : "views"}`;
}

function actionLabel(tiles: readonly ViewTile[]) {
  const [only] = tiles;
  if (only === undefined) {
    return "Make views";
  }
  if (tiles.length > 1) {
    return `Make ${views(tiles.length)}`;
  }
  const direction = facingWords[only.facing].name.toLowerCase();
  return `${only.state === "rejected" ? "Redo" : "Make"} ${direction} view`;
}

function revisionName({
  revision,
  revisionNumber,
}: Pick<CharacterViews, "revision" | "revisionNumber">) {
  return `${shortId("A", revision.assetId)}/R${revisionNumber}`;
}

function PaletteValue({
  styles,
  projectId,
  palette,
}: {
  styles: ViewRequestProps["styles"];
  projectId: string;
  palette: NonNullable<CharacterViews["palette"]>;
}) {
  const saved = useQuery(
    styles.listPalettes.queryOptions({
      input: { projectId },
      networkMode: "always",
      retry: false,
    })
  );
  const colors =
    saved.data?.palettes.find(({ id }) => id === palette.id)?.colors ?? [];
  return (
    <>
      {palette.name}
      <span aria-hidden="true" className="view-request-swatches">
        {colors.map((color) => (
          <i key={color} style={{ backgroundColor: color }} />
        ))}
      </span>
    </>
  );
}

function Picture({ png, failed }: { png?: string; failed: boolean }) {
  if (png === undefined) {
    return <p>{failed ? "Picture not readable" : "Loading…"}</p>;
  }
  return <img src={png} alt="" />;
}

function slotNote(outcome: Outcome | undefined) {
  if (outcome === undefined) {
    return null;
  }
  return "jobId" in outcome ? "Sent" : "Not sent";
}

function Stage({
  character,
  launch,
  picture,
  slots,
  outcomes,
}: {
  character: CharacterViews;
  launch: ViewLaunch;
  picture: ReactNode;
  slots: readonly Facing[];
  outcomes: Partial<Record<Facing, Outcome>>;
}) {
  return (
    <section className="view-request-stage" aria-label="Will go to Codex">
      <header>
        <div>
          <h2>Will go to Codex</h2>
          <p>The same picture goes with every direction.</p>
        </div>
        <p>
          <i aria-hidden="true" /> 1 image
        </p>
      </header>
      <div className="view-request-flow">
        <figure>
          <div data-role="character">
            <span className="view-request-role">
              <i aria-hidden="true" /> Character
            </span>
            {picture}
          </div>
          <figcaption>
            <strong>{character.name}</strong>
            <code>{revisionName(character)}</code>
            <p>Gives face, equipment and colors</p>
          </figcaption>
        </figure>
        <Plus size={28} strokeWidth={2.2} aria-hidden="true" />
        <figure>
          <div data-role="direction">
            <span className="view-request-role">
              <i aria-hidden="true" /> Direction
            </span>
            <CameraDrawing camera={launch.plan.camera} size={120} />
            <Compass selected={slots} label="Directions sent" />
          </div>
          <figcaption>
            <strong>{cameraWords[launch.plan.camera]}</strong>
            <p>Sent in words, not as a picture</p>
          </figcaption>
        </figure>
        <ArrowRight size={28} strokeWidth={2.2} aria-hidden="true" />
        <figure>
          <ol
            aria-label="New views"
            data-columns={slots.length > 4 ? 3 : Math.min(slots.length, 2)}
          >
            {slots.map((facing) => {
              const note = slotNote(outcomes[facing]);
              return (
                <li key={facing} title={facingWords[facing].name}>
                  {facingWords[facing].short}
                  {note !== null && (
                    <span data-sent={note === "Sent"}>{note}</span>
                  )}
                </li>
              );
            })}
          </ol>
          <figcaption>
            <strong>{views(slots.length)}</strong>
            <p>You approve each one in Jobs.</p>
          </figcaption>
        </figure>
      </div>
    </section>
  );
}

function TakenNote({ tiles }: { tiles: readonly ViewTile[] }) {
  const lines = Object.entries(taken).flatMap(([state, words]) => {
    const names = tiles
      .filter((tile) => tile.state === state)
      .map(({ facing }) => facingWords[facing].short);
    return names.length === 0 ? [] : [`${words}: ${names.join(", ")}.`];
  });
  return lines.length === 0 ? null : <p>{lines.join(" ")}</p>;
}

function SharedFacts({
  character: { targetSize, palette },
  plan,
  styles,
  projectId,
}: Pick<ViewRequestProps, "styles" | "projectId"> & {
  character: CharacterViews;
  plan: ViewPlan;
}) {
  return (
    <section>
      <h3>Same in every view</h3>
      <dl>
        <div>
          <dt>Camera</dt>
          <dd>
            <CameraDrawing camera={plan.camera} size={24} />
            {cameraWords[plan.camera]}
          </dd>
        </div>
        {plan.equipment.map((carried, index) => (
          <div key={index}>
            <dt>{carriedLabel(carried)}</dt>
            <dd>{sideWord(carried.side)}</dd>
          </div>
        ))}
        <div>
          <dt>Target Size</dt>
          <dd>
            {targetSize.width} × {targetSize.height}
          </dd>
        </div>
        {palette && (
          <div>
            <dt>Palette</dt>
            <dd>
              <PaletteValue
                styles={styles}
                projectId={projectId}
                palette={palette}
              />
            </dd>
          </div>
        )}
      </dl>
    </section>
  );
}

function submitHint(
  availability: GenerationGate["availability"],
  block: ReturnType<typeof generationBlock>,
  count: number
) {
  if (block) {
    return `${block.reason} Your choices stay here.`;
  }
  if (count === 0) {
    return "Choose at least one direction.";
  }
  return availability === "firstGeneration"
    ? sessionMessages.firstGeneration
    : "Runs in the background. You approve each view in Jobs.";
}

function SubmitArea({
  chosen,
  block,
  availability,
  pending,
  openConnection,
}: {
  chosen: readonly ViewTile[];
  block: ReturnType<typeof generationBlock>;
  availability: GenerationGate["availability"];
  pending: boolean;
  openConnection?: () => void;
}) {
  const hintId = useId();
  const display = useFormatForDisplay();
  const { length: count } = chosen;
  return (
    <>
      <div className="view-request-cost">
        <span>
          Sends {count} Codex {count === 1 ? "request" : "requests"}
        </span>
        {block?.connection === true && openConnection && (
          <Button
            type="button"
            variant="link"
            size={null}
            onClick={openConnection}
          >
            Open AI Connection
          </Button>
        )}
      </div>
      <Button
        type="submit"
        disabled={block !== undefined || pending || count === 0}
        aria-describedby={hintId}
        aria-keyshortcuts={ariaShortcut(submitShortcut)}
      >
        {pending ? "Sending…" : actionLabel(chosen)}
        {!pending && <kbd aria-hidden="true">{display(submitShortcut)}</kbd>}
      </Button>
      <p id={hintId}>{submitHint(availability, block, count)}</p>
    </>
  );
}

/** What was sent and what was not, over all tries on this form. */
function sendResults(
  outcomes: Partial<Record<Facing, Outcome>>,
  chosen: readonly ViewTile[]
) {
  const sent = facingRing.flatMap((facing) => {
    const outcome = outcomes[facing];
    return outcome !== undefined && "jobId" in outcome ? [outcome.jobId] : [];
  });
  const errors = new Set(
    chosen.flatMap(({ facing }) => {
      const outcome = outcomes[facing];
      return outcome !== undefined && "error" in outcome ? [outcome.error] : [];
    })
  );
  return { sent, errors: [...errors] };
}

function RequestForm({
  character,
  ...props
}: ViewRequestProps & { character: CharacterViews }) {
  const { launch, projectId, jobs, characters, listing, gate, openJob } = props;
  const { openViews, openConnection, styles } = props;
  const { plan } = launch;
  const noteId = useId();
  const element = useRef<HTMLFormElement>(null);
  const image = useApprovedPicture(
    { jobs, projectId },
    character.revision.revisionId
  );
  const form = useForm({
    defaultValues: {
      facings: [...launch.facings],
      note: launch.note ?? "",
    },
    onSubmit: ({ value }) => {
      send(
        chosen.map(({ facing }) =>
          viewRequest(projectId, character, plan, facing, value.note)
        )
      );
    },
  });
  const { outcomes, pending, send } = useSendViews(
    { jobs, characters },
    projectId,
    (facing) => {
      form.setFieldValue("facings", (facings) =>
        facings.filter((item) => item !== facing)
      );
    }
  );
  const wanted = useSelector(form.store, ({ values }) => values.facings);
  const tiles = facingRing.map((facing) =>
    viewTile(character, listing, facing)
  );
  const chosen = tiles.filter(
    ({ facing, state }) => wanted.includes(facing) && taken[state] === undefined
  );
  const selected = chosen.map(({ facing }) => facing);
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
    ...facingRing.map((facing) => viewTitle(character.name, facing).length)
  );
  const picture = <Picture png={image.data} failed={image.isError} />;
  return (
    <div className="view-request">
      <form
        ref={element}
        aria-label="Make direction views"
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
              {...props}
              variant="ghost"
              className="view-request-back"
            />
          </header>
          <section>
            <h3>Start from</h3>
            <div className="view-request-character">
              <span>{picture}</span>
              <strong>{character.name}</strong>
              <code>{revisionName(character)}</code>
            </div>
            <p>The approved character stays unchanged.</p>
          </section>
          <section>
            <h3>Directions</h3>
            <Compass
              label="Directions to make"
              selected={selected}
              disabled={tiles
                .filter(({ state }) => pending || taken[state] !== undefined)
                .map(({ facing }) => facing)}
              onToggle={(facing) => {
                form.setFieldValue("facings", (facings) =>
                  facings.includes(facing)
                    ? facings.filter((item) => item !== facing)
                    : [...facings, facing]
                );
              }}
            />
            <TakenNote tiles={tiles} />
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
            character={character}
            plan={plan}
            styles={styles}
            projectId={projectId}
          />
        </div>
        <footer>
          {sent.length > 0 && (
            <output>
              {views(sent.length)} sent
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
              <Button
                type="button"
                onClick={() => {
                  openJob(firstSent);
                }}
              >
                Open Jobs
              </Button>
              {openViews && <BackAction {...props} variant="secondary" />}
            </>
          ) : (
            <SubmitArea
              chosen={chosen}
              block={block}
              availability={gate.availability}
              pending={pending}
              openConnection={openConnection}
            />
          )}
        </footer>
      </form>
      <Stage
        character={character}
        launch={launch}
        picture={picture}
        slots={facingRing.filter(
          (facing) =>
            selected.includes(facing) || outcomes[facing] !== undefined
        )}
        outcomes={outcomes}
      />
    </div>
  );
}

/** Generate, opened from a character's views. Nothing is sent before the
 * user presses the action. */
export function ViewRequest(props: ViewRequestProps) {
  const { launch, characters, projectId } = props;
  const { data, error, isError, refetch } = useQuery(
    characters.views.queryOptions({
      input: { projectId, assetId: launch.characterAssetId },
      networkMode: "always",
      retry: false,
    })
  );
  if (data !== undefined) {
    return <RequestForm {...props} character={data} />;
  }
  if (!isError) {
    return <output className="view-request-message">Loading character…</output>;
  }
  return (
    <div className="view-request-message">
      <p role="alert">
        {viewErrorMessage(error, "Could not read this character's views.")}
      </p>
      <Button
        type="button"
        onClick={() => {
          void refetch();
        }}
      >
        Try again
      </Button>
      <BackAction {...props} variant="secondary" />
    </div>
  );
}
