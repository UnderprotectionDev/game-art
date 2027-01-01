import type {
  ClipTarget,
  GenerationJob,
  Project,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useMemo, useRef, useState } from "react";
import type { ComponentProps, ReactNode } from "react";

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
  findAsset,
  linksOf,
} from "./character-model";
import type {
  CharacterAnimation,
  CharacterAsset,
  CharacterModel,
  SectionId,
} from "./character-model";
import { CharacterOverview } from "./character-overview";
import type { FacingView } from "./character-overview";
import { CharacterRail } from "./character-rail";
import type { ClipLaunch } from "./clips/clip-launch";
import { ClipsSection, clipsOfViews } from "./clips/clips-section";
import type { ClipsPick } from "./clips/clips-section";
import { LinkDialog } from "./link-dialog";
import type { LinkRequest } from "./link-dialog";
import { focusPicked, LinkedInspection } from "./linked-inspection";
import { ClipPaletteMatch } from "./palette/clip-palette-match";
import { CharacterStage } from "./stage/character-stage";
import type { ViewLaunch } from "./views/view-launch";
import { facingsOf } from "./views/view-words";
import { useCharacterViews } from "./views/views-data";
import { ViewsSection } from "./views/views-section";

import "./character-card.css";

interface CharacterCardActions {
  /** Opens a clip in the clip editor. */
  openClip: (target: ClipTarget) => void;
  openSheet: (target: ClipTarget) => void;
  /** Opens the Godot page of an approved clip. */
  openGodot: (target: ClipTarget) => void;
  /** Opens the Godot page of one action in every direction. */
  openGodotSet?: (action: { characterAssetId: string; action: string }) => void;
  /** Open Generate for directions of the character. Nothing is sent yet. */
  onMakeViews: (launch: ViewLaunch) => void;
  onMakeClips: (launch: ClipLaunch) => void;
  /** Puts a result away that can't be reviewed on this computer. */
  onSetAside?: (resultId: string) => void;
  onNewAnimation: (revisionId: string) => void;
  onReskin?: (revisionId: string) => void;
  /** Opens a generated clip in clip review, by its Job. */
  onReview: (jobId: string, resultId?: string) => void;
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
function shownOn(
  model: CharacterModel,
  facings: readonly FacingView[],
  shownId: string | undefined
) {
  const clip = model.animations.find(
    (animation) => animation.clip.assetId === shownId
  );
  if (clip) {
    return { animation: clip };
  }
  if (shownId === model.subject.assetId) {
    return { asset: model.subject };
  }
  const view = [...facings, ...linksOf(model, "view")].find(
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

interface Notices {
  notices: ReactNode;
  /** The notices without the one that everything is still being read. */
  problems: ReactNode;
}

const playingOf = (
  animations: readonly CharacterAnimation[],
  shownId: string | undefined
) =>
  animations.find(({ clip }) => clip.assetId === shownId) ?? animations.at(0);

/** The actions by direction, the other clips, and the one that is exported. */
function animationsOf(
  { animations }: CharacterModel,
  picked: ClipsPick | undefined,
  shownId: string | undefined
) {
  const directed = animations.filter(({ facing }) => facing !== undefined);
  const others = animations.filter(({ facing }) => facing === undefined);
  const first = directed.at(0);
  const pick = picked ?? (first && { action: first.name });
  return {
    others,
    pick,
    staged:
      pick === "others" || pick === undefined
        ? playingOf(others, shownId)
        : (directed.find(({ name }) => name === pick.action) ?? first),
  };
}

/** The picked one of these clips, or the first. */
function PlayingClip({
  animations,
  shownId,
}: {
  animations: readonly CharacterAnimation[];
  shownId: string | undefined;
}) {
  const { model } = useCharacter();
  const animation = playingOf(animations, shownId);
  return (
    <Stage
      shown={animation === undefined ? { asset: model.subject } : { animation }}
    />
  );
}

type MatchedClip = Pick<
  ComponentProps<typeof ClipPaletteMatch>,
  "action" | "facing"
>;

/** The color match covers the directions, so they are as before after it. */
function useMatchFocus(matching: MatchedClip | undefined) {
  const openerRef = useRef<Element>(null);
  useEffect(() => {
    if (
      matching === undefined &&
      document.activeElement === document.body &&
      openerRef.current instanceof HTMLElement
    ) {
      openerRef.current.focus();
    }
  }, [matching]);
  return openerRef;
}

function Animations({
  others,
  pick,
  shownId,
  notices,
  problems,
  active,
  referenceLimit,
  onPick,
  onShow,
  onNewAnimation,
  openSheet,
  onReview,
  matching,
  onMatching,
  ...openers
}: Omit<ReturnType<typeof animationsOf>, "staged"> & {
  shownId?: string;
} & Pick<
    ComponentProps<typeof ClipsSection>,
    | "active"
    | "referenceLimit"
    | "onPick"
    | "openClip"
    | "onMakeClips"
    | "onOpenViews"
    | "onDeliver"
  > &
  Pick<
    ComponentProps<typeof CharacterAnimations>,
    "openSheet" | "onShow" | "onNewAnimation"
  > &
  Notices & {
    onReview: (jobId: string, resultId: string) => void;
    matching: MatchedClip | undefined;
    onMatching: (clip: MatchedClip | undefined) => void;
  }) {
  const { orpc, projectId, model } = useCharacter();
  const openerRef = useMatchFocus(matching);
  const list = {
    onShow,
    onNewAnimation,
    openClip: openers.openClip,
    openSheet,
  };
  return (
    <>
      {matching && (
        <ClipPaletteMatch
          {...matching}
          characterAssetId={model.subject.assetId}
          onBack={() => {
            onMatching(undefined);
          }}
          onReview={(jobId, resultId) => {
            onMatching(undefined);
            onReview(jobId, resultId);
          }}
        />
      )}
      <ClipsSection
        {...openers}
        onReview={onReview}
        onMatchColours={(clip) => {
          openerRef.current = document.activeElement;
          onMatching(clip);
        }}
        place={{ core: orpc, projectId }}
        assetId={model.subject.assetId}
        active={active && matching === undefined}
        others={{
          count: others.length,
          stage: <PlayingClip animations={others} shownId={shownId} />,
          list: (
            <CharacterAnimations
              {...list}
              animations={others}
              shownId={playingOf(others, shownId)?.clip.assetId}
              notices={null}
            />
          ),
        }}
        notices={problems}
        pick={pick}
        onPick={onPick}
        referenceLimit={referenceLimit}
        renderFallback={(problem) => (
          <>
            <PlayingClip animations={model.animations} shownId={shownId} />
            <CharacterAnimations
              {...list}
              animations={model.animations}
              shownId={playingOf(model.animations, shownId)?.clip.assetId}
              notices={
                <>
                  {notices}
                  {problem && (
                    <ReadFailed
                      retrying={problem.retrying}
                      onRetry={() => {
                        problem.retry();
                      }}
                    >
                      {problem.message}
                    </ReadFailed>
                  )}
                </>
              }
            />
          </>
        )}
      />
    </>
  );
}

/** Views by direction fill the Views section, unless the user linked views. */
function useFacingViews(
  active: boolean,
  records: Project["generationRecords"]
) {
  const { orpc, projectId, model } = useCharacter();
  const views = useCharacterViews(
    { core: orpc, projectId },
    model.subject.assetId,
    active
  );
  const linked = linksOf(model, "view").length > 0;
  const approved =
    views.state === "ready"
      ? facingsOf(views.startingCount).flatMap((facing) => {
          const tile = views.tiles.get(facing);
          return tile?.state === "approved" ? [tile] : [];
        })
      : [];
  return {
    fillSection:
      model.card === "read" && !linked && views.state !== "unsupported",
    /** Every approved direction, also while linked views fill the section. */
    facings: approved.flatMap(({ facing, revision }) => {
      const asset = findAsset(records, revision.assetId);
      return asset ? [{ facing, asset }] : [];
    }),
    approved:
      views.state === "ready" && !linked
        ? { approved: approved.length, of: views.startingCount }
        : undefined,
  };
}

function CharacterSurface({
  onTurn,
  project,
  notices,
  problems,
  startsOn,
  active,
  referenceLimit,
  openClip,
  openSheet,
  openGodot,
  openGodotSet,
  onMakeViews,
  onMakeClips,
  onSetAside,
  onNewAnimation,
  onReskin,
  onReview,
  onOpenAsset,
  onBack,
}: CharacterCardActions &
  Notices & {
    /** Another part of the card takes the place of the shown one. */
    onTurn: () => void;
    project: Pick<Project, "generationRecords">;
    startsOn: SectionId;
    active: boolean;
    referenceLimit?: number;
  }) {
  const { orpc, projectId, model } = useCharacter();
  const [section, setSection] = useState(startsOn);
  // The direction views, also while linked ones fill the section.
  const [facingViews, setFacingViews] = useState(false);
  const [clipsPick, setClipsPick] = useState<ClipsPick>();
  const [matching, setMatching] = useState<MatchedClip>();
  // The linked Assets take the overview's place while one is inspected.
  const [inspecting, setInspecting] = useState(false);
  const [pickedId, setPickedId] = useState<string>();
  const [shownId, setShownId] = useState<string>();
  const [request, setRequest] = useState<LinkRequest>();
  const { subject } = model;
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
  const place = { core: orpc, projectId };
  const views = useFacingViews(active, project.generationRecords);
  const shown = shownOn(model, views.facings, shownId);
  const showsFacingViews =
    section === "views" && (facingViews || views.fillSection);
  const handleReview = (jobId: string, resultId: string) => {
    onReview(jobId, resultId);
  };
  const inspection = {
    pickedId,
    onPick: setPickedId,
    onOpenAsset,
    notices,
  };
  let content: ReactNode;
  let staged: CharacterAnimation | undefined;
  if (showsFacingViews) {
    content = (
      <ViewsSection
        {...place}
        assetId={subject.assetId}
        active={active}
        onMake={onMakeViews}
        onOpenReview={onReview}
        onSetAside={onSetAside}
        onAnimations={() => {
          setClipsPick(clipsOfViews);
          setSection("animations");
        }}
      />
    );
  } else if (kind !== undefined) {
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
    const animations = animationsOf(model, clipsPick, shownId);
    ({ staged } = animations);
    content = (
      <Animations
        others={animations.others}
        pick={animations.pick}
        shownId={shownId}
        notices={notices}
        problems={problems}
        active={active}
        referenceLimit={referenceLimit}
        openClip={openClip}
        openSheet={openSheet}
        onMakeClips={onMakeClips}
        onDeliver={
          openGodotSet &&
          ((action) => {
            openGodotSet({ characterAssetId: subject.assetId, action });
          })
        }
        matching={matching}
        onMatching={setMatching}
        onPick={setClipsPick}
        onShow={setShownId}
        onNewAnimation={handleNewAnimation}
        onReview={handleReview}
        onOpenViews={() => {
          setFacingViews(true);
          setSection("views");
          onTurn();
        }}
      />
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
          views={views.approved}
          facings={views.facings}
          onLink={link}
          onNewAnimation={handleNewAnimation}
          onOpenViews={() => {
            setSection("views");
            onTurn();
          }}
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
          setFacingViews(false);
          setMatching(undefined);
          onTurn();
        }}
        views={views.approved}
        staged={staged}
        onReskin={
          onReskin &&
          (() => {
            onReskin(subject.entry.approvedRevision.revisionId);
          })
        }
        onExport={({ clip: { assetId }, name, facing }) => {
          if (facing !== undefined && openGodotSet) {
            openGodotSet({ characterAssetId: subject.assetId, action: name });
          } else {
            openGodot({ kind: "asset", assetId });
          }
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
        onLinked={(linked) => {
          setPickedId(linked.assetId);
          // The overview lists every link; another section only its own kind.
          if (section !== "overview" && kind !== linked.kind) {
            setSection(
              characterSections.find((item) => item.kind === linked.kind)?.id ??
                "overview"
            );
            onTurn();
          }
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
  section = "overview",
  hidden,
  jobs,
  setAside,
  referenceLimit,
  ...actions
}: CharacterCardActions & {
  orpc: CharacterQueries;
  project: Pick<Project, "id" | "generationRecords">;
  assetId: string;
  /** Where the card opens. */
  section?: SectionId;
  /** Another page covers the card. */
  hidden: boolean;
  jobs?: readonly GenerationJob[];
  /** Results taken out of review. */
  setAside?: ReadonlySet<string>;
  /** How many pictures one request can send, once that is known. */
  referenceLimit?: number;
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
  const problems = (
    <>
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
  const notices = (
    <>
      {reading && (
        <output className="character-reading">
          Reading the character card…
        </output>
      )}
      {problems}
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
            problems={problems}
            startsOn={section}
            active={!hidden}
            referenceLimit={referenceLimit}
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
