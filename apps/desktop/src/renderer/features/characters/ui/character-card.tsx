import type {
  ClipTarget,
  GenerationJob,
  Project,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";

import { useEscapeBack } from "../../../shared/escape-back";
import { clipListQuery } from "../../animations/ui/clip-editor/use-clip-document";
import type { RevisionEntry } from "../../candidates/ui/import-session";
import { useGalleryThumbnail } from "../../library/ui/gallery-preview";
import { CharacterAnimations } from "./character-animations";
import {
  characterCardsQuery,
  CharacterProvider,
  useCharacter,
} from "./character-env";
import type { CharacterQueries } from "./character-env";
import {
  characterModel,
  characterSections,
  clipLabel,
  linksOf,
} from "./character-model";
import type {
  CharacterAnimation,
  CharacterAsset,
  CharacterModel,
  SectionId,
} from "./character-model";
import { CharacterOverview } from "./character-overview";
import { CharacterRail } from "./character-rail";
import { LinkDialog } from "./link-dialog";
import type { LinkRequest } from "./link-dialog";
import { focusPicked, LinkedInspection } from "./linked-inspection";
import { CharacterStage } from "./stage/character-stage";

import "./character-card.css";

interface CharacterCardActions {
  /** Opens a clip in the clip editor. */
  openClip: (target: ClipTarget) => void;
  openSheet: (target: ClipTarget) => void;
  /** Opens the Godot page of an approved clip. */
  openGodot: (target: ClipTarget) => void;
  onNewAnimation: (revisionId: string) => void;
  /** Opens a generated clip in clip review, by its Job. */
  onReview: (jobId: string) => void;
  /** Opens a linked Asset's own page. */
  onOpenAsset: (entry: RevisionEntry) => void;
  onBack: () => void;
}

function ReadFailed({
  children,
  retrying,
  onRetry,
}: {
  children: ReactNode;
  retrying: boolean;
  onRetry: () => void;
}) {
  return (
    <div className="character-panel character-notice" role="alert">
      <p>{children}</p>
      <Button
        size="sm"
        variant="secondary"
        disabled={retrying}
        focusableWhenDisabled
        onClick={onRetry}
      >
        {retrying ? "Reading…" : "Retry"}
      </Button>
    </div>
  );
}

/** What the stage shows: a clip, the character or one of its views. */
function shownOn(model: CharacterModel, shownId: string | undefined) {
  const clip = model.animations.find(
    (animation) => animation.clip.assetId === shownId
  );
  if (clip) {
    return { animation: clip };
  }
  if (shownId === model.subject.assetId) {
    return { asset: model.subject };
  }
  const view = linksOf(model, "view").find(
    ({ asset }) => asset?.assetId === shownId
  );
  if (view?.asset) {
    return { asset: view.asset };
  }
  const first = model.animations.at(0);
  return first ? { animation: first } : { asset: model.subject };
}

function ImageStage({
  asset,
  alone,
}: {
  asset: CharacterAsset;
  alone: boolean;
}) {
  const { orpc, projectId } = useCharacter();
  const image = asset.entry.revisionResult;
  const { data, isError } = useGalleryThumbnail(orpc.library, projectId, image);
  return (
    <CharacterStage
      clips={orpc.clips}
      projectId={projectId}
      label={alone ? `${asset.name}, one approved image` : asset.name}
      subject={{
        kind: "image",
        png: data,
        width: image.width,
        height: image.height,
        failed: isError && data === undefined,
      }}
    />
  );
}

function Stage({ shown }: { shown: ReturnType<typeof shownOn> }) {
  const { orpc, projectId, model } = useCharacter();
  return shown.animation ? (
    <CharacterStage
      clips={orpc.clips}
      projectId={projectId}
      label={clipLabel(model, shown.animation)}
      subject={{ kind: "clip", asset: shown.animation.clip }}
    />
  ) : (
    <ImageStage
      asset={shown.asset}
      alone={
        model.card === "read" &&
        model.clipsRead &&
        model.links.length + model.animations.length === 0
      }
    />
  );
}

function CharacterSurface({
  onTurn,
  project,
  notices,
  openClip,
  openSheet,
  openGodot,
  onNewAnimation,
  onReview,
  onOpenAsset,
  onBack,
}: CharacterCardActions & {
  /** Another part of the card takes the place of the shown one. */
  onTurn: () => void;
  project: Pick<Project, "generationRecords">;
  notices: ReactNode;
}) {
  const { model } = useCharacter();
  const [section, setSection] = useState<SectionId>("overview");
  // The linked Assets take the overview's place while one is inspected.
  const [inspecting, setInspecting] = useState(false);
  const [pickedId, setPickedId] = useState<string>();
  const [shownId, setShownId] = useState<string>();
  const [request, setRequest] = useState<LinkRequest>();
  const { subject } = model;
  const shown = shownOn(model, shownId);
  const current = characterSections.find(({ id }) => id === section);
  const kind = current?.kind;
  const link = model.card === "read" ? setRequest : undefined;
  // Views are looked at on the stage and in their own section.
  const inspected = linksOf(model, "portrait", "pose", "equipment");
  const showingInspection =
    section === "overview" && inspecting && inspected.length > 0;
  const wasInspecting = useRef(false);
  useEffect(() => {
    if (
      wasInspecting.current &&
      !showingInspection &&
      section === "overview" &&
      document.activeElement === document.body
    ) {
      document
        .querySelector<HTMLElement>(
          '.character-card:not([hidden]) .character-nav[aria-current="page"]'
        )
        ?.focus();
    }
    wasInspecting.current = showingInspection;
  }, [section, showingInspection]);
  const handleNewAnimation = () => {
    onNewAnimation(subject.entry.approvedRevision.revisionId);
  };
  const inspection = {
    pickedId,
    onPick: setPickedId,
    onOpenAsset,
    notices,
  };
  let content: ReactNode;
  let staged: CharacterAnimation | undefined;
  if (kind !== undefined) {
    content = (
      <LinkedInspection
        key={section}
        title={`${current?.label ?? ""} of ${subject.name}`}
        links={linksOf(model, kind)}
        empty={current?.empty}
        onLink={
          link &&
          ((next) => {
            link({ kind, ...next });
          })
        }
        {...inspection}
      />
    );
  } else if (section === "animations") {
    staged = shown.animation ?? model.animations.at(0);
    content = (
      <>
        <Stage shown={staged ? { animation: staged } : { asset: subject }} />
        <CharacterAnimations
          shownId={staged?.clip.assetId}
          onShow={setShownId}
          onNewAnimation={handleNewAnimation}
          openClip={openClip}
          openSheet={openSheet}
          notices={notices}
        />
      </>
    );
  } else if (showingInspection) {
    content = (
      <LinkedInspection
        title={`Linked to ${subject.name}`}
        links={inspected}
        onLink={link}
        {...inspection}
      />
    );
  } else {
    staged = shown.animation;
    content = (
      <>
        <Stage shown={shown} />
        <CharacterOverview
          shownId={shown.animation?.clip.assetId ?? shown.asset?.assetId}
          notices={notices}
          onShow={setShownId}
          onInspect={(assetId) => {
            setPickedId(assetId);
            if (inspected.some((item) => item.link.assetId === assetId)) {
              setInspecting(true);
            } else {
              setSection("views");
            }
            onTurn();
            focusPicked();
          }}
          onLink={link}
          onNewAnimation={handleNewAnimation}
          onReview={onReview}
        />
      </>
    );
  }
  return (
    <>
      <CharacterRail
        section={section}
        onSection={(next) => {
          setSection(next);
          setInspecting(false);
          onTurn();
        }}
        staged={staged}
        onExport={(assetId) => {
          openGodot({ kind: "asset", assetId });
        }}
        onBack={onBack}
      />
      {content}
      <LinkDialog
        request={request}
        records={project.generationRecords}
        onClose={() => {
          setRequest(undefined);
        }}
        onLinked={({ assetId }) => {
          setPickedId(assetId);
        }}
      />
    </>
  );
}

/** Keeps the keyboard where it was while another page covers the card. */
function useCardRoot(hidden: boolean) {
  const root = useRef<HTMLElement>(null);
  const last = useRef<HTMLElement>(undefined);
  useEffect(() => {
    const card = root.current;
    const remember = ({ target }: FocusEvent) => {
      if (target instanceof HTMLElement) {
        last.current = target;
      }
    };
    card?.addEventListener("focusin", remember);
    return () => {
      card?.removeEventListener("focusin", remember);
    };
  }, []);
  useEffect(() => {
    if (!hidden) {
      const target =
        last.current?.isConnected === true ? last.current : root.current;
      target?.focus({ preventScroll: true });
    }
  }, [hidden]);
  // The whole card scrolls in small windows.
  const toTop = () => {
    if (root.current) {
      root.current.scrollTop = 0;
    }
  };
  return { root, toTop };
}

/** One character with everything the project links to it. */
export function CharacterCardSurface({
  orpc,
  project,
  assetId,
  hidden,
  jobs,
  setAside,
  ...actions
}: CharacterCardActions & {
  orpc: CharacterQueries;
  project: Pick<Project, "id" | "generationRecords">;
  assetId: string;
  /** Another page covers the card. */
  hidden: boolean;
  jobs?: readonly GenerationJob[];
  /** Results taken out of review. */
  setAside?: ReadonlySet<string>;
}) {
  const { id: projectId, generationRecords: records } = project;
  const cards = useQuery(characterCardsQuery(orpc.characters, projectId));
  const clips = useQuery(clipListQuery(orpc.clips, projectId));
  const model = useMemo(
    () =>
      characterModel({
        records,
        assetId,
        cards: cards.data,
        clips: clips.data,
        jobs,
        setAside,
      }),
    [records, assetId, cards.data, clips.data, jobs, setAside]
  );
  const env = useMemo(
    () => model && { orpc, projectId, model },
    [orpc, projectId, model]
  );
  const { root, toTop } = useCardRoot(hidden);
  const handleBack = () => {
    actions.onBack();
  };
  useEscapeBack(".character-card", handleBack);
  const reading = cards.isPending || clips.isPending;
  const notices = (
    <>
      {reading && (
        <output className="character-reading">
          Reading the character card…
        </output>
      )}
      {model?.card === "damaged" && (
        <div className="character-panel character-notice" role="alert">
          <p>
            The saved character card can’t be read, so its links aren’t shown
            and nothing can be linked. Its file is kept as it is.
          </p>
        </div>
      )}
      {cards.isError && (
        <ReadFailed
          retrying={cards.isFetching}
          onRetry={() => {
            void cards.refetch();
          }}
        >
          The linked Assets can’t be listed right now. Nothing in the project
          changed.
        </ReadFailed>
      )}
      {clips.isError && (
        <ReadFailed
          retrying={clips.isFetching}
          onRetry={() => {
            void clips.refetch();
          }}
        >
          Approved clips can’t be listed right now. Nothing in the project
          changed.
        </ReadFailed>
      )}
    </>
  );
  return (
    <section
      ref={root}
      className="character-card"
      aria-label="Character Card"
      tabIndex={-1}
      hidden={hidden}
    >
      {env ? (
        <CharacterProvider value={env}>
          <CharacterSurface
            onTurn={toTop}
            project={project}
            notices={notices}
            {...actions}
          />
        </CharacterProvider>
      ) : (
        <div className="character-nothing">
          <h1>This character can’t be read</h1>
          <p>Its approved image is missing from the project’s records.</p>
          <Button variant="secondary" size="compact" onClick={handleBack}>
            All assets
          </Button>
        </div>
      )}
    </section>
  );
}
