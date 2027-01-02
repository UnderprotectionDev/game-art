import { Button } from "@gameartcraft/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@gameartcraft/ui/components/dropdown-menu";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Plus,
  TriangleAlert,
  X,
} from "lucide-react";
import type { ReactNode } from "react";

import type { ClipsQueryUtils } from "../../../animations/ui/clip-editor/use-clip-document";
import { ClipTile } from "../../../animations/ui/library-clip-shelf";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import type { ComposerReference } from "../components/generation-reference";
import { singleImage } from "./reskin-draft";
import type { ReskinDraft, SingleReskinImage } from "./reskin-draft";
import type { ReskinSource } from "./use-reskin-source";

import "./reskin.css";

function InputCard({
  name,
  revision,
  picture,
  role,
  chosen,
  disabled,
  onRemove,
  picker,
  children,
}: {
  name: string;
  revision?: string;
  picture?: string;
  role: SingleReskinImage;
  chosen: boolean;
  disabled: boolean;
  onRemove?: () => void;
  picker?: ReactNode;
  children: ReactNode;
}) {
  return (
    <figure className="reskin-input" data-role={role} data-chosen={chosen}>
      <div className="reskin-well">
        {picture !== undefined && <img src={picture} alt={name} />}
        {picker ?? (
          <span className="reskin-role">
            <i />
            Character
          </span>
        )}
        {onRemove && (
          <Button
            className="reskin-remove"
            type="button"
            variant="ghost"
            size={null}
            disabled={disabled}
            aria-label={`Change ${role} reference`}
            onClick={onRemove}
          >
            <X size={16} aria-hidden="true" />
          </Button>
        )}
      </div>
      <figcaption>
        <strong>{name}</strong>
        <code>{revision}</code>
      </figcaption>
      {children}
    </figure>
  );
}

function Choice({
  keep,
  lose,
  label,
  suggested,
  chosen,
  disabled,
  onSend,
}: {
  keep: string;
  lose: string;
  label: string;
  suggested?: boolean;
  chosen: boolean;
  disabled: boolean;
  onSend: () => void;
}) {
  return (
    <>
      {suggested === true && (
        <span className="reskin-suggested">Suggested</span>
      )}
      <p className="reskin-tradeoff">
        <Check size={16} aria-hidden="true" />
        {keep}
      </p>
      <p className="reskin-tradeoff">
        <TriangleAlert size={16} aria-hidden="true" />
        {lose}
      </p>
      <Button
        type="button"
        variant="secondary"
        aria-pressed={chosen}
        disabled={disabled}
        onClick={onSend}
      >
        {label}
      </Button>
    </>
  );
}

function Frames({
  source,
  selected,
  disabled,
  onFrame,
}: {
  source: ReskinSource;
  selected: number;
  disabled: boolean;
  onFrame: (frame: number) => void;
}) {
  return (
    <section className="reskin-steps" aria-label="Source frames">
      <header>
        <h3>Which step should Codex see?</h3>
        <p>The rest of the walk goes as words.</p>
      </header>
      <div className="reskin-frame-list">
        {source.frames.map(({ id, picture }, index) => (
          <Button
            type="button"
            variant="ghost"
            size={null}
            key={id}
            aria-label={`Motion frame ${index + 1}`}
            aria-pressed={index + 1 === selected}
            disabled={disabled}
            onClick={() => {
              onFrame(index + 1);
            }}
          >
            <span>{index + 1}</span>
            <img src={source.pictures?.[picture]} alt="" />
            {index + 1 === selected && <Check size={16} aria-hidden="true" />}
          </Button>
        ))}
      </div>
    </section>
  );
}

function FrameMenu({
  source,
  selected,
  disabled,
  onFrame,
}: {
  source: ReskinSource;
  selected: number;
  disabled: boolean;
  onFrame: (frame: number) => void;
}) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="reskin-role"
        disabled={disabled}
        aria-label="Choose motion frame"
      >
        <i /> Motion <ChevronDown size={13} aria-hidden="true" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <DropdownMenuRadioGroup
          value={String(selected)}
          onValueChange={(value) => {
            onFrame(Number(value));
          }}
        >
          {source.frames.map(({ id }, index) => (
            <DropdownMenuRadioItem
              key={id}
              value={String(index + 1)}
              closeOnClick
            >
              Frame {index + 1}
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

interface StageProps {
  clips?: ClipsQueryUtils;
  projectId: string;
  draft: ReskinDraft;
  source: ReskinSource;
  target?: ComposerReference;
  limit: number;
  name: string;
  frames: number;
  disabled: boolean;
  onSource: (assetId: string) => void;
  onFrame: (frame: number) => void;
  onSend: (role: SingleReskinImage) => void;
  onClearTarget: () => void;
  /** Asks for another character, which takes a clip of this one. */
  onOtherTarget: () => void;
  /** Describes the motion instead of taking it from a clip. */
  onDescribe: () => void;
}

/** No clip of another character is there to move like. */
function NoSource({
  name,
  ownCount,
  disabled,
  onOtherTarget,
  onDescribe,
}: { name: string; ownCount: number } & Pick<
  StageProps,
  "disabled" | "onOtherTarget" | "onDescribe"
>) {
  const lends = ownCount > 0;
  return (
    <>
      <p>
        {lends
          ? `Choose the character that takes a clip of ${name}. ${name} can’t take its own.`
          : "A reskin takes its steps from a clip of another character. No other character in this project has an approved clip yet."}
      </p>
      <div className="reskin-ways">
        {lends && (
          <Button type="button" disabled={disabled} onClick={onOtherTarget}>
            Choose the other character
          </Button>
        )}
        <Button
          type="button"
          variant={lends ? "secondary" : "default"}
          disabled={disabled}
          onClick={onDescribe}
        >
          Describe a new animation instead
        </Button>
      </div>
    </>
  );
}

function setupTitle(source: ReskinSource, target?: ComposerReference) {
  if (source.options.length > 0) {
    return `Which clip should ${target?.name ?? "the character"} move like?`;
  }
  return source.ownCount > 0 && target
    ? `Who should move like ${target.name}?`
    : `${target?.name ?? "This character"} can borrow another character’s motion`;
}

function SourceSetup({
  clips,
  projectId,
  draft,
  source,
  target,
  disabled,
  onSource,
  onOtherTarget,
  onDescribe,
}: StageProps) {
  const { retry } = source;
  return (
    <section
      className="reskin-stage reskin-setup"
      aria-label="Animation reskin"
    >
      <h2>{setupTitle(source, target)}</h2>
      {source.options.length > 0 && (
        <p>
          The new clip keeps its steps and timing. The original stays as it is.
        </p>
      )}
      {source.empty && (
        <NoSource
          name={target?.name ?? "this character"}
          ownCount={source.ownCount}
          disabled={disabled}
          onOtherTarget={onOtherTarget}
          onDescribe={onDescribe}
        />
      )}
      {target?.data === undefined && (
        <output>Choose the character in the sidebar first.</output>
      )}
      {clips && source.options.length > 0 && (
        <fieldset
          className="library-clip-grid reskin-sources"
          aria-label="Approved source clips"
        >
          {source.options.map(({ clip, name }) => (
            <ClipTile
              key={clip.assetId}
              clips={clips}
              projectId={projectId}
              clip={{
                id: clip.assetId,
                name,
                kind: "animation",
                target: { kind: "asset", assetId: clip.assetId },
                asset: clip,
              }}
              selected={clip.assetId === draft.frame?.assetId}
              disabled={disabled || target?.data === undefined}
              onSelect={() => {
                onSource(clip.assetId);
              }}
            />
          ))}
        </fieldset>
      )}
      {source.problem !== null &&
        !source.empty &&
        (source.options.length === 0 || draft.frame !== undefined) && (
          <output role={retry ? "alert" : undefined}>{source.problem}</output>
        )}
      {retry && (
        <Button
          type="button"
          variant="secondary"
          onClick={() => {
            void retry();
          }}
        >
          Try again
        </Button>
      )}
    </section>
  );
}

function Capacity({ limit, send }: { limit: number; send: SingleReskinImage }) {
  const one = limit === 1;
  return (
    <output className="reskin-capacity">
      {(!one || send === "character") && <i data-role="character" />}
      {(!one || send === "motion") && <i data-role="motion" />}
      {one ? 1 : 2} of {limit} {one ? "image" : "images"}
    </output>
  );
}

function ReskinImages({
  draft,
  source,
  target,
  limit,
  name,
  frames,
  disabled,
  onSource,
  onFrame,
  onSend,
  onClearTarget,
  selected,
  revisionNumber,
  sourceImage,
  frame,
}: StageProps & {
  target: ComposerReference;
  selected: NonNullable<ReskinSource["selected"]>;
  revisionNumber: number;
  sourceImage: string;
  frame: number;
}) {
  const character = target.name;
  const mover = selected.character ?? selected.name;
  const action = selected.action.toLocaleLowerCase();
  const one = limit === 1;
  const motion = `${selected.name}, frame ${frame}`;
  const send = singleImage(draft);
  const revision = `${shortId("A", selected.clip.assetId)}/R${revisionNumber}`;
  return (
    <section
      className="reskin-stage"
      aria-label="Animation reskin"
      data-one={one}
    >
      <div className="reskin-composition">
        <header className="reskin-heading">
          <div>
            <h2>
              {one
                ? "Codex takes 1 image this time. Which one goes?"
                : `${character} ${action === "walk" ? "walks" : "moves"} like ${mover}`}
            </h2>
            <p>
              {one
                ? "The other image stays on this device."
                : "Two images and your description go to Codex."}
            </p>
          </div>
          <Capacity limit={limit} send={send} />
        </header>
        <div className="reskin-cards">
          <InputCard
            name={character}
            picture={target.data}
            revision={target.detail?.split(" · ")[0]}
            role="character"
            chosen={one && send === "character"}
            disabled={disabled}
            onRemove={one ? undefined : onClearTarget}
          >
            {one ? (
              <Choice
                keep={`Keeps ${character} the same`}
                lose="The step comes from your words"
                label={`Send ${character}`}
                suggested
                chosen={send === "character"}
                disabled={disabled}
                onSend={() => {
                  onSend("character");
                }}
              />
            ) : (
              <p>
                Who will {action === "walk" ? "walk" : "move"}. Keeps this look.
              </p>
            )}
          </InputCard>
          <div className="reskin-join" aria-hidden="true">
            {one ? "or" : <Plus size={28} />}
          </div>
          <InputCard
            name={motion}
            picture={sourceImage}
            revision={revision}
            role="motion"
            chosen={one && send === "motion"}
            disabled={disabled}
            onRemove={
              one
                ? undefined
                : () => {
                    onSource("");
                  }
            }
            picker={
              <FrameMenu
                source={source}
                selected={frame}
                disabled={disabled}
                onFrame={onFrame}
              />
            }
          >
            {one ? (
              <Choice
                keep={`The step matches ${mover}`}
                lose={`${character}’s look comes from your words`}
                label="Send this step"
                chosen={send === "motion"}
                disabled={disabled}
                onSend={() => {
                  onSend("motion");
                }}
              />
            ) : (
              <p>How to step. Uses this frame.</p>
            )}
          </InputCard>
          {!one && (
            <>
              <div className="reskin-join" aria-hidden="true">
                <ArrowRight size={28} />
              </div>
              <figure className="reskin-input">
                <div className="reskin-well">
                  <ol className="reskin-output" aria-label="New clip frames">
                    {Array.from({ length: frames }, (_, index) => (
                      <li key={index}>{index + 1}</li>
                    ))}
                  </ol>
                </div>
                <figcaption>
                  <strong>New {name}</strong>
                </figcaption>
                <p>{selected.name} stays as it is.</p>
              </figure>
            </>
          )}
        </div>
        {!one && (
          <Frames
            source={source}
            selected={frame}
            disabled={disabled}
            onFrame={onFrame}
          />
        )}
      </div>
    </section>
  );
}

export function ReskinStage(props: StageProps) {
  const { draft, source, target } = props;
  const { selected, track, sourceImage } = source;
  const frame = draft.frame?.frame;
  if (
    !selected ||
    !track?.revision ||
    frame === undefined ||
    sourceImage === undefined ||
    target?.data === undefined
  ) {
    return <SourceSetup {...props} />;
  }
  return (
    <ReskinImages
      {...props}
      selected={selected}
      revisionNumber={track.revision.number}
      sourceImage={sourceImage}
      frame={frame}
      target={target}
    />
  );
}
