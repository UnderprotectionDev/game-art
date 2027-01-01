import type { Facing } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Toolbar, ToolbarButton } from "@ui-sdk/react/toolbar";
import { PlusIcon } from "lucide-react";
import type { ComponentProps, ReactNode } from "react";

import type { RevisionEntry } from "../../candidates/ui/import-session";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { moveByRow, useCharacter } from "./character-env";
import type { CharacterAsset, CharacterLinked } from "./character-model";
import { linksOf } from "./character-model";
import { CharacterPicture, ClipPicture } from "./character-picture";
import type { LinkRequest } from "./link-dialog";
import { facingWords } from "./views/view-words";

/** How many directions have their picture. */
export interface ApprovedViews {
  approved: number;
  of: number;
}

/** The approved picture of one direction. */
export interface FacingView {
  facing: Facing;
  asset: CharacterAsset;
}

export interface OverviewActions {
  onShow: (assetId: string) => void;
  onInspect: (assetId: string) => void;
  /** Missing while the card can't take links. */
  onLink?: (request: LinkRequest) => void;
  onNewAnimation: () => void;
  onOpenViews: () => void;
  onReview: (jobId: string) => void;
}

function NeedsYou({ onReview }: Pick<OverviewActions, "onReview">) {
  const { waiting } = useCharacter().model;
  const next = waiting.at(0);
  if (next === undefined) {
    return null;
  }
  const others = waiting.length - 1;
  return (
    <section
      className="character-panel character-needs-you"
      aria-label="Needs you"
    >
      <div>
        <span className="character-checker">
          <CharacterPicture
            entry={next.reference}
            box={{ width: 50, height: 50 }}
          />
        </span>
        <div>
          <h2 title={next.name}>{next.name} waits for approval</h2>
          <p>
            {others === 0
              ? "It joins the card once you approve it."
              : `${others} more ${others === 1 ? "clip waits" : "clips wait"} after it.`}
          </p>
        </div>
      </div>
      <Button
        className="character-button"
        size="compact"
        onClick={() => {
          onReview(next.jobId);
        }}
      >
        <span className="truncate">Review {next.name}</span>
      </Button>
    </section>
  );
}

function Cell({
  label,
  entry,
  shown,
  children,
  ...button
}: ComponentProps<typeof Button> & {
  label: string;
  entry?: RevisionEntry;
  shown: boolean;
}) {
  return (
    <Button
      {...button}
      className="character-cell"
      variant="ghost"
      size={null}
      aria-label={label}
      title={label}
      aria-pressed={shown}
    >
      {children ?? (
        <CharacterPicture entry={entry} box={{ width: 48, height: 48 }} />
      )}
    </Button>
  );
}

function MovesAndViews({
  shownId,
  facings,
  onShow,
  onInspect,
}: Pick<OverviewActions, "onShow" | "onInspect"> & {
  shownId?: string;
  facings: readonly FacingView[];
}) {
  const { model } = useCharacter();
  const { subject, animations } = model;
  const views = linksOf(model, "view");
  return (
    <section className="character-moves" aria-label="Moves and views">
      <header>
        <h2>Moves and views</h2>
        <small>Click to show</small>
      </header>
      <header>
        <h3>Views</h3>
        <small>{views.length + facings.length + 1}</small>
      </header>
      <Toolbar aria-label="Views" onKeyDown={moveByRow}>
        <ToolbarButton
          render={
            <Cell
              label={`Show ${subject.name}, ${subject.label}`}
              entry={subject.entry}
              shown={shownId === subject.assetId}
            />
          }
          onClick={() => {
            onShow(subject.assetId);
          }}
        />
        {facings.map(({ facing, asset }) => (
          <ToolbarButton
            key={asset.assetId}
            render={
              <Cell
                label={`Show ${facingWords[facing].name.toLowerCase()} view, ${asset.label}`}
                entry={asset.entry}
                shown={shownId === asset.assetId}
              />
            }
            onClick={() => {
              onShow(asset.assetId);
            }}
          />
        ))}
        {views.map(({ link: { assetId }, asset }) => (
          <ToolbarButton
            key={assetId}
            render={
              <Cell
                label={
                  asset
                    ? `Show ${asset.name}, ${asset.label}`
                    : `${shortId("A", assetId)} can’t be read`
                }
                entry={asset?.entry}
                shown={shownId === assetId}
              />
            }
            onClick={() => {
              if (asset) {
                onShow(assetId);
              } else {
                onInspect(assetId);
              }
            }}
          />
        ))}
      </Toolbar>
      {animations.map(({ clip, name }) => (
        <div key={clip.assetId} className="character-move">
          <header>
            <h3 title={name}>{name}</h3>
            <small>
              {clip.active.frames}{" "}
              {clip.active.frames === 1 ? "frame" : "frames"}
            </small>
          </header>
          <Cell
            label={`Show ${name}, ${shortId("A", clip.assetId)}/R${clip.active.number}`}
            shown={shownId === clip.assetId}
            onClick={() => {
              onShow(clip.assetId);
            }}
          >
            <ClipPicture clip={clip} size={48} />
          </Cell>
        </div>
      ))}
    </section>
  );
}

function LinkedTile({
  linked: { link, asset },
  onInspect,
}: {
  linked: CharacterLinked;
  onInspect: (assetId: string) => void;
}) {
  const name = asset?.name ?? shortId("A", link.assetId);
  return (
    <ToolbarButton
      className="character-linked"
      render={<Button variant="ghost" size={null} />}
      aria-label={
        asset ? `Inspect ${name}, ${asset.label}` : `${name} can’t be read`
      }
      title={name}
      onClick={() => {
        onInspect(link.assetId);
      }}
    >
      <span className="character-well">
        {asset ? (
          <CharacterPicture
            entry={asset.entry}
            box={{ width: 74, height: 72 }}
            maxScale={2.5}
            fit="drawn"
          />
        ) : (
          <span className="character-picture-missing">Can’t be read</span>
        )}
      </span>
      <span>
        <b>{name}</b>
        <small>{asset?.revision}</small>
      </span>
    </ToolbarButton>
  );
}

function EmptyCard({
  title,
  text,
  status = "None yet",
  action,
  next = false,
  onClick,
}: {
  title: string;
  text: string;
  status?: string;
  action: string;
  /** What to do first on this card. */
  next?: boolean;
  onClick?: () => void;
}) {
  return (
    <section
      className="character-panel character-empty-card"
      aria-label={title}
    >
      <header>
        <h2>{title}</h2>
        <small>{status}</small>
      </header>
      <div>
        <p>{text}</p>
        <Button
          variant={next ? "default" : "secondary"}
          size="compact"
          disabled={onClick === undefined}
          onClick={onClick}
        >
          {action}
        </Button>
      </div>
    </section>
  );
}

function FirstSteps({
  views,
  onLink,
  onNewAnimation,
  onOpenViews,
}: Pick<OverviewActions, "onLink" | "onNewAnimation" | "onOpenViews"> & {
  views?: ApprovedViews;
}) {
  const drawn = views !== undefined && views.approved === views.of;
  return (
    <>
      {views && (
        <EmptyCard
          title="Views"
          text={
            drawn
              ? "Every direction is approved."
              : "The character from 4 or 8 sides."
          }
          status={`${views.approved} of ${views.of}`}
          action="Open views"
          next={!drawn}
          onClick={onOpenViews}
        />
      )}
      <EmptyCard
        title="Animations"
        text={
          drawn || views === undefined
            ? "Walk, attack and more."
            : "Works best after the views."
        }
        action="New animation"
        next={drawn || views === undefined}
        onClick={onNewAnimation}
      />
      <EmptyCard
        title="Portraits"
        text="For dialogue boxes."
        action="Add portrait"
        onClick={
          onLink &&
          (() => {
            onLink({ kind: "portrait" });
          })
        }
      />
      <EmptyCard
        title="Equipment"
        text="Link a sword you already have."
        action="Link an Asset"
        onClick={
          onLink &&
          (() => {
            onLink({ kind: "equipment" });
          })
        }
      />
    </>
  );
}

function CardActions({
  onLink,
  onNewAnimation,
}: Pick<OverviewActions, "onLink" | "onNewAnimation">) {
  return (
    <footer>
      <Button
        className="character-button"
        variant="secondary"
        size="compact"
        disabled={onLink === undefined}
        onClick={() => {
          onLink?.({});
        }}
      >
        <PlusIcon aria-hidden="true" />
        Link an Asset
      </Button>
      <Button
        className="character-button"
        variant="secondary"
        size="compact"
        onClick={onNewAnimation}
      >
        <PlusIcon aria-hidden="true" />
        New animation
      </Button>
    </footer>
  );
}

/** Everything on the card, beside the stage. */
export function CharacterOverview({
  shownId,
  notices,
  onShow,
  onInspect,
  views,
  facings,
  onLink,
  onNewAnimation,
  onOpenViews,
  onReview,
}: OverviewActions & {
  shownId?: string;
  views?: ApprovedViews;
  facings: readonly FacingView[];
  notices: ReactNode;
}) {
  const { model } = useCharacter();
  const linked = linksOf(model, "pose", "portrait", "equipment");
  const empty =
    model.card === "read" &&
    model.clipsRead &&
    model.links.length + model.animations.length + model.waiting.length === 0;
  return (
    <aside
      className="character-aside character-overview"
      aria-label={`Everything on ${model.subject.name}`}
    >
      <div>
        {notices}
        <NeedsYou onReview={onReview} />
        {empty ? (
          <FirstSteps
            views={views}
            onLink={onLink}
            onNewAnimation={onNewAnimation}
            onOpenViews={onOpenViews}
          />
        ) : (
          <>
            <MovesAndViews
              shownId={shownId}
              facings={facings}
              onShow={onShow}
              onInspect={onInspect}
            />
            {model.card === "read" && (
              <section
                className="character-linked-list"
                aria-label="Linked Assets"
              >
                <header>
                  <h2>Linked Assets</h2>
                  {linked.length === 0 && <small>None yet</small>}
                </header>
                <Toolbar aria-label="Linked Assets" onKeyDown={moveByRow}>
                  {linked.map((item) => (
                    <LinkedTile
                      key={item.link.assetId}
                      linked={item}
                      onInspect={onInspect}
                    />
                  ))}
                </Toolbar>
              </section>
            )}
          </>
        )}
      </div>
      {!empty && (
        <CardActions onLink={onLink} onNewAnimation={onNewAnimation} />
      )}
    </aside>
  );
}
