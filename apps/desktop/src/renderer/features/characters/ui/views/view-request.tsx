import type {
  CharacterViews,
  Facing,
  GenerationJob,
} from "@gameartcraft/contracts";
import { PROMPT_MAX_UTF16_UNITS } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Textarea } from "@gameartcraft/ui/components/textarea";
import { useForm, useSelector } from "@tanstack/react-form";
import { useHotkey } from "@tanstack/react-hotkeys";
import { useQuery } from "@tanstack/react-query";
import { ArrowRight, Plus } from "lucide-react";
import { useId, useRef } from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { acceptsShortcuts } from "../../../../shortcuts";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import type { GenerationGate } from "../../../jobs/ui/generation-gate";
import { generationBlock } from "../../../tilesets/ui/use-tileset-requests";
import {
  BackAction,
  Picture,
  sendResults,
  SentAction,
  SentSlot,
  SharedFacts,
  slotNote,
  SubmitArea,
  submitShortcut,
  taken,
  TakenNote,
} from "./request-parts";
import type { ViewLaunch } from "./view-launch";
import { useSendDirections, viewRequest } from "./view-request-send";
import type { Outcome } from "./view-request-send";
import { viewErrorMessage } from "./view-review-model";
import type { OpenJob } from "./view-review-model";
import { useApprovedPicture, ViewPicture } from "./view-review-pictures";
import type { PictureSource } from "./view-review-pictures";
import { viewTile } from "./view-tiles";
import type { ViewTile } from "./view-tiles";
import { cameraWords, facingRing, facingWords, viewTitle } from "./view-words";
import { CameraDrawing } from "./views-camera";
import { Compass } from "./views-compass";

import "./view-request.css";

interface ViewRequestProps {
  launch: ViewLaunch;
  characters: Pick<CoreQueryUtils["characters"], "views" | "viewPreview">;
  jobs: Pick<CoreQueryUtils["jobs"], "start" | "list" | "referencePreview">;
  styles: Pick<CoreQueryUtils["styles"], "listPalettes">;
  projectId: string;
  gate: GenerationGate;
  listing: readonly GenerationJob[];
  openJob: OpenJob;
  openConnection?: () => void;
  openViews?: (characterAssetId: string) => void;
  close?: () => void;
  /** Codex has at least one of the directions. */
  onSent?: () => void;
}

const backTo = ({ launch, openViews, close }: ViewRequestProps) => ({
  onBack:
    openViews &&
    (() => {
      openViews(launch.characterAssetId);
    }),
  close,
});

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

function Stage({
  character,
  launch,
  picture,
  slots,
  outcomes,
  tiles,
  source,
  openJob,
}: {
  character: CharacterViews;
  launch: ViewLaunch;
  picture: ReactNode;
  slots: readonly Facing[];
  outcomes: Partial<Record<Facing, Outcome>>;
  tiles: readonly ViewTile[];
  source: PictureSource;
  openJob: OpenJob;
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
              const tile = tiles.find((item) => item.facing === facing);
              const arrived = tile?.state === "inReview" ? tile : undefined;
              return (
                <SentSlot
                  key={facing}
                  facing={facing}
                  note={slotNote(outcomes[facing], tile?.state)}
                  review={
                    arrived &&
                    (() => {
                      openJob(arrived.jobId, "review");
                    })
                  }
                >
                  {arrived && <ViewPicture source={source} view={arrived} />}
                </SentSlot>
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

function RequestForm({
  character,
  ...props
}: ViewRequestProps & { character: CharacterViews }) {
  const { launch, projectId, jobs, characters, listing, gate, openJob } = props;
  const { openViews, openConnection, styles } = props;
  const { plan } = launch;
  const back = backTo(props);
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
        chosen.map(({ facing }) => ({
          facing,
          request: viewRequest(projectId, character, plan, facing, value.note),
        }))
      );
    },
  });
  const { outcomes, pending, send } = useSendDirections({
    jobs,
    projectId,
    saved: characters.views.key(),
    refused:
      "This direction can't be made now. It may be approved, on its way or waiting for your decision, or the character changed. Check its views, then try again.",
    onAccepted: (facing) => {
      form.setFieldValue("facings", (facings) =>
        facings.filter((item) => item !== facing)
      );
      props.onSent?.();
    },
  });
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
              {...back}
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
            title="Same in every view"
            targetSize={character.targetSize}
            palette={character.palette}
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
              <SentAction
                tiles={tiles.filter(({ facing }) => outcomes[facing])}
                firstSent={firstSent}
                one="view"
                openJob={openJob}
              />
              {openViews && <BackAction {...back} variant="secondary" />}
            </>
          ) : (
            <SubmitArea
              count={chosen.length}
              label={actionLabel(chosen)}
              one="view"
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
        tiles={tiles}
        source={{ jobs, characters, projectId }}
        openJob={openJob}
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
      <BackAction {...backTo(props)} variant="secondary" />
    </div>
  );
}
