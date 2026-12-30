import { Button } from "@gameartcraft/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@gameartcraft/ui/components/dropdown-menu";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";
import {
  ArrowRight,
  Check,
  ChevronDown,
  Plus,
  TriangleAlert,
  X,
} from "lucide-react";
import type { ReactNode } from "react";

import { approvedLabel } from "../../../animations/ui/approved-clip";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import type { ComposerReference } from "../components/generation-reference";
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
}

function SourceSetup({
  draft,
  source,
  target,
  disabled,
  onSource,
}: StageProps) {
  const { retry } = source;
  return (
    <section
      className="reskin-stage reskin-setup"
      aria-label="Animation reskin"
    >
      <h2>Choose an approved source clip</h2>
      <p>
        {target?.name ?? "Choose a character"} will use the motion from this
        clip.
      </p>
      {target?.data === undefined && (
        <output>Choose an available Character Revision in the sidebar.</output>
      )}
      <NativeSelect
        aria-label="Approved source clip"
        value={draft.frame?.assetId ?? ""}
        disabled={disabled}
        onChange={(event) => {
          onSource(event.currentTarget.value);
        }}
      >
        <NativeSelectOption value="">Choose a clip</NativeSelectOption>
        {source.options.map(({ clip, name: clipName }) => (
          <NativeSelectOption key={clip.assetId} value={clip.assetId}>
            {clipName} · {approvedLabel(clip)}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {source.problem !== null && (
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

function Capacity({
  limit,
  send,
}: {
  limit: number;
  send?: SingleReskinImage;
}) {
  const one = limit === 1;
  const count = one ? Number(send !== undefined) : 2;
  return (
    <output className="reskin-capacity">
      {(!one || send !== "motion") && (
        <i data-role="character" data-empty={count === 0} />
      )}
      {(!one || send === "motion") && <i data-role="motion" />}
      {count} of {limit} {one ? "image" : "images"}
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
  const oneCopy = draft.send
    ? "The other image stays on this Mac."
    : "Nothing is picked for you. The other one stays on this Mac.";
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
              {one ? oneCopy : "Two images and your description go to Codex."}
            </p>
          </div>
          <Capacity limit={limit} send={draft.send} />
        </header>
        <div className="reskin-cards">
          <InputCard
            name={character}
            picture={target.data}
            revision={target.detail?.split(" · ")[0]}
            role="character"
            chosen={one && draft.send === "character"}
            disabled={disabled}
            onRemove={one ? undefined : onClearTarget}
          >
            {one ? (
              <Choice
                keep={`Keeps ${character} the same`}
                lose="The step comes from your words"
                label={`Send ${character}`}
                suggested
                chosen={draft.send === "character"}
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
            chosen={one && draft.send === "motion"}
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
                chosen={draft.send === "motion"}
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
