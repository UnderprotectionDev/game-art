import { Button } from "@gameartcraft/ui/components/button";
import { TabsContent } from "@gameartcraft/ui/components/tabs";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useMutation } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { ReactNode } from "react";

import { acceptsShortcuts } from "../../../../shortcuts";
import { stageScale } from "../../../animations/store/clip-editor-store";
import { initialSheet } from "../../../animations/store/sheet-store";
import type { SheetState } from "../../../animations/store/sheet-store";
import { ClipZoom } from "../../../animations/ui/clip-editor/clip-editor-shell";
import { zoomHotkeys } from "../../../animations/ui/clip-editor/clip-keys";
import { GroundChoice } from "../../../animations/ui/sprite-sheet/ground-choice";
import type { StageZoom } from "../../../editor/store/editor-store";
import { useCandidateImage } from "../../../generation/ui/components/generation-stage-preview";
import { usePixelRatio } from "../../../image-viewer/ui/preview-scale";
import type { KitCandidate } from "../../../ui-kits/ui/kit-library";
import type {
  Content,
  Delivery,
  DeliveryFile,
  KitPicture,
  LeftOnDisk,
} from "./delivery-kind";
import { FileText, ResultBadge } from "./delivery-parts";
import { ViewerTabs } from "./delivery-viewer";
import { deliveryName } from "./delivery-words";
import { useApprovedPicture, useUiKit } from "./ui-kit-env";
import {
  heldText,
  inOrder,
  kitOf,
  pictureSource,
  pieceName,
  pieceState,
  renewed,
  sortPieces,
  updatesOf,
} from "./ui-kit-words";
import type { PieceState, Update } from "./ui-kit-words";

const manifestTab = "Manifest file";
/** The box of a picture in a row. */
export const rowBox = { width: 144, height: 48 };

/** Whole steps while the picture is smaller than its box. */
export function fitIn(
  { width, height }: Pick<KitPicture, "width" | "height">,
  box: { width: number; height: number }
) {
  const scale = Math.min(box.width / width, box.height / height);
  return scale < 1 ? scale : Math.floor(scale);
}

export function ApprovedPicture({
  picture: { revision, width, height },
  name,
  scale,
  ground,
}: {
  picture: Pick<KitPicture, "revision" | "width" | "height">;
  name: string;
  /** CSS px for one picture pixel. */
  scale: number;
  ground?: string;
}) {
  const { data, isError } = useApprovedPicture(revision.revisionId);
  return (
    <div
      className="godot-kit-picture"
      data-ground={ground}
      data-smooth={scale < 1 || undefined}
      style={{ width: width * scale, height: height * scale }}
    >
      {data !== undefined && <img src={data} alt={name} draggable={false} />}
      {isError && <p role="alert">Can’t be read</p>}
    </div>
  );
}

/** The picture that waits for the user's review. */
function CandidatePicture({
  name,
  candidate: { jobId, result },
}: {
  name: string;
  candidate: KitCandidate;
}) {
  const { orpc, projectId } = useUiKit();
  const { data } = useCandidateImage(orpc.jobs, projectId, jobId, result);
  const { width, height } = result;
  const scale = fitIn(result, rowBox);
  return data === undefined ? (
    <i aria-hidden="true" />
  ) : (
    <div
      className="godot-kit-picture"
      data-smooth={scale < 1 || undefined}
      style={{ width: width * scale, height: height * scale }}
    >
      <img src={data} alt={`${name}, not approved yet`} draggable={false} />
    </div>
  );
}

function KitRow({
  name,
  picture,
  candidate,
  faded = false,
  children,
  action,
}: {
  name: string;
  /** None while nothing is approved. */
  picture: Pick<KitPicture, "revision" | "width" | "height"> | null;
  /** The one that waits for the review then. */
  candidate?: KitCandidate | null;
  faded?: boolean;
  children: ReactNode;
  action?: ReactNode;
}) {
  return (
    <li>
      <div className="godot-kit-box" data-faded={faded || undefined}>
        {picture !== null && (
          <ApprovedPicture
            {...{ name, picture }}
            scale={fitIn(picture, rowBox)}
          />
        )}
        {picture === null && candidate && (
          <CandidatePicture {...{ name, candidate }} />
        )}
        {picture === null && !candidate && <i aria-hidden="true" />}
      </div>
      <div>
        <strong>{name}</strong>
        {children}
      </div>
      {action}
    </li>
  );
}

type Piece = ReturnType<typeof sortPieces>["all"][number];

/** "A-31/R1 · E-19", or what stands between the piece and its file. */
function fileLine({ approved, delivered }: Piece, state: PieceState) {
  if (delivered === null) {
    return approved === null
      ? "not approved yet"
      : `${pictureSource(approved)} · approved, not delivered`;
  }
  const held = `${pictureSource(delivered)} · ${deliveryName(delivered)}`;
  if (state === "changed" && approved !== null) {
    return `${held} · ${pictureSource(approved)} is approved`;
  }
  return (
    {
      missing: `${held} · file is missing`,
      edited: `${held} · edited since`,
      resliced: `${held} · new margins`,
    }[state as string] ?? held
  );
}

function PieceRow({ piece, choice }: { piece: Piece; choice: boolean }) {
  const { projectId, view, place, openPicture, lookAgain, ask } = useUiKit();
  const name = pieceName(piece);
  const state = pieceState(piece);
  const { approved, delivered } = piece;
  const open = useMutation({
    networkMode: "always",
    mutationFn: async () => {
      const input = { projectId, kitId: view.kitId, piece: piece.piece };
      if (!(await openPicture(input))) {
        throw new Error("The file didn't open");
      }
    },
    onError: lookAgain,
  });
  const there =
    state === "found" || state === "changed" || state === "resliced";
  return (
    <KitRow
      name={name}
      picture={delivered ?? approved}
      candidate={place.candidate(piece.piece)}
      faded={!there}
      action={
        <>
          {choice && piece.due && (
            <Button
              variant="secondary"
              size="sm"
              aria-label={`${piece.before === "edited" ? "Replace" : "Deliver"} only ${name}`}
              onClick={() => {
                ask([piece.piece]);
              }}
            >
              {piece.before === "edited" ? "Replace" : "Deliver"} only this
            </Button>
          )}
          {there && (
            <Button
              variant="secondary"
              size="sm"
              aria-label={`Open file ${piece.name}`}
              disabled={open.isPending}
              focusableWhenDisabled
              onClick={() => {
                open.mutate();
              }}
            >
              Open file
            </Button>
          )}
        </>
      }
    >
      <span data-tone={state === "found" ? undefined : "warning"}>
        {fileLine(piece, state)}
      </span>
      {open.isError && (
        <span role="alert" data-tone="danger">
          <FileText
            text={`${piece.name} didn’t open. It may have changed or moved.`}
          />
        </span>
      )}
    </KitRow>
  );
}

function ManifestText() {
  const { name, text, onDisk } = useUiKit().view.manifest;
  if (text !== null) {
    return (
      <pre
        className="godot-manifest-text"
        // oxlint-disable-next-line jsx-a11y/no-noninteractive-tabindex -- Arrow keys scroll the text.
        tabIndex={0}
        aria-label={name}
      >
        {text}
      </pre>
    );
  }
  let told = `${name} can’t be read as text.`;
  if (onDisk === null) {
    told = `There is no ${name} yet. The first delivery writes it.`;
  } else if (onDisk === "missing") {
    told = `${name} is not there any more.`;
  }
  return (
    <p className="godot-manifest-none">
      <FileText text={told} />
    </p>
  );
}

/** One view of the pictures, and the manifest as it is on disk. */
function KitTabs({ name, children }: { name: string; children: ReactNode }) {
  return (
    <ViewerTabs label="UI kit" names={[name, manifestTab]}>
      <TabsContent value={name} className="godot-kit-view">
        {children}
      </TabsContent>
      <TabsContent value={manifestTab} className="godot-kit-view">
        <ManifestText />
      </TabsContent>
    </ViewerTabs>
  );
}

/** Every piece of the kit with its file, or what it still waits for. */
export function StatesViewer() {
  const { shown, due } = sortPieces(useUiKit().view);
  return (
    <KitTabs name={shown.noun === "state" ? "States" : "Pictures"}>
      <ul className="godot-kit-rows">
        {shown.pieces.map((piece) => (
          <PieceRow key={piece.piece} piece={piece} choice={due.length > 1} />
        ))}
      </ul>
    </KitTabs>
  );
}

/** The pictures of a delivery that is on its way. */
export function KitContentViewer({ content }: { content: Content }) {
  return (
    <KitTabs name="Pictures">
      <ul className="godot-kit-rows">
        {inOrder(renewed(kitOf(content))).map((picture) => (
          <KitRow
            key={picture.piece}
            name={pieceName(picture)}
            picture={picture}
          >
            <span>{pictureSource(picture)}</span>
          </KitRow>
        ))}
      </ul>
    </KitTabs>
  );
}

/** The picture that really is at a path of a stopped or unfinished delivery. */
function leftPicture(
  { delivery, before, stopped = false }: LeftOnDisk,
  { piece, state, before: was }: DeliveryFile,
  { kind, label }: LeftOnDisk["states"][number]
) {
  const of = (each?: Delivery) =>
    each && kitOf(each.content).pictures.find((one) => one.piece === piece);
  const now = of(delivery);
  const old = was === "delivered" || was === "same" ? of(before) : undefined;
  if (!stopped && (kind === "pass" || kind === "same")) {
    return now && { picture: now, text: heldText(now), there: true };
  }
  if (old && (stopped ? state !== "left" : label === "Still old")) {
    return { picture: old, text: heldText(old), there: true };
  }
  return (
    now && {
      picture: now,
      text: `${pictureSource(now)} · not on disk`,
      there: false,
    }
  );
}

/** Where each picture of a stopped or unfinished delivery stands. */
export function LeftKitViewer(left: LeftOnDisk) {
  const { delivery, states, text } = left;
  const { resource } = delivery;
  return (
    <KitTabs name="Pictures">
      <p className="godot-kit-told">
        <FileText
          text={
            text ??
            (resource.before === "nothing"
              ? `The new picture is there, but ${resource.name} is not there yet.`
              : `The new picture is there, but ${resource.name} still describes the old one.`)
          }
        />
      </p>
      <ul className="godot-kit-rows">
        {delivery.pictures.map((file, index) => {
          const shown = leftPicture(left, file, states[index]);
          return (
            shown && (
              <KitRow
                key={file.name}
                name={pieceName(shown.picture)}
                picture={shown.picture}
                faded={!shown.there}
                action={
                  <ResultBadge
                    kind={states[index].kind}
                    label={states[index].label}
                  />
                }
              >
                <span>{shown.text}</span>
              </KitRow>
            )
          );
        })}
      </ul>
    </KitTabs>
  );
}

const grounds = ["checker", "dark", "light"] as const;

/** The ground and the zoom of the pictures under one tab. */
export function usePictureZoom(
  /** CSS px for one picture pixel that fits `ratio` times the room. */
  fit: (ratio: number) => number,
  active: boolean
) {
  const surface = useCreateStore<HTMLElement | null>(null);
  // Paper's pictures stand on the panel itself, which is the dark ground.
  const store = useCreateStore<SheetState>({ ...initialSheet, ground: "dark" });
  const { zoom, stage, ground } = useSelector(store);
  const dpr = usePixelRatio();
  const scale =
    zoom === "fit"
      ? fit(dpr)
      : stageScale({ zoom, stage }, { width: 1, height: 1 }, dpr);
  const setZoom = (next: StageZoom) => {
    store.setState((state) => ({ ...state, zoom: next }));
  };
  useHotkeys(zoomHotkeys(scale, setZoom), {
    enabled: () => active && acceptsShortcuts(surface.get()),
    ignoreInputs: true,
    ignoreDefaultPrevented: true,
    conflictBehavior: "allow",
  });
  return {
    ref: (node: HTMLElement | null) => {
      surface.setState(() => node);
    },
    ground,
    scale: scale / dpr,
    zoomed: zoom !== "fit",
    controls: active && (
      <>
        <GroundChoice store={store} choices={grounds} />
        <ClipZoom zoom={zoom} scale={scale} onZoom={setZoom} />
      </>
    ),
  };
}

/** What one of two pictures gets beside the other. */
const compareBox = { width: 257, height: 240 };

/** One zoom for every picture that is compared. */
export const compareFit =
  (pairs: readonly { old: KitPicture; now: KitPicture }[]) => (ratio: number) =>
    Math.min(
      ...pairs.flatMap(({ old, now }) =>
        [old, now].map((picture) =>
          fitIn(picture, {
            width: compareBox.width * ratio,
            height: compareBox.height * ratio,
          })
        )
      )
    );

interface ComparedPicture {
  label: string;
  text: string;
  tone?: "success" | "info" | "warning";
  picture: KitPicture;
}

/** Two pictures of one piece beside each other. */
export function ComparePair({
  name,
  pictures,
  scale,
  ground,
}: {
  name: string;
  pictures: readonly [ComparedPicture, ComparedPicture];
  scale: number;
  ground: string;
}) {
  return (
    <div>
      {pictures.map(({ label, text, tone, picture }) => (
        <figure key={label}>
          <figcaption>
            <b>{label}</b>
            <span data-tone={tone}>{text}</span>
          </figcaption>
          <ApprovedPicture
            {...{ picture, scale, ground }}
            name={`${name} ${label.toLowerCase()}`}
          />
        </figure>
      ))}
    </div>
  );
}

const oldText = ({ old, file }: Update) => {
  const then = { edited: ", then edited", nothing: ", then deleted" };
  return `${heldText(old)}${file.before === "edited" || file.before === "nothing" ? then[file.before] : ""}`;
};

/** Each picture that a redelivery replaced, beside the new one. */
export function KitReceiptViewer({
  delivery,
  before,
}: {
  delivery: Delivery;
  before?: Delivery;
}) {
  const { pieces } = useUiKit().view;
  const updates = updatesOf(delivery, before);
  const picked = useCreateStore("Compare");
  const tab = useSelector(picked);
  const { ref, controls, scale, ground } = usePictureZoom(
    compareFit(updates),
    tab === "Compare"
  );
  /** Whether the file still holds what this delivery wrote. */
  const holds = ({ piece, now }: Update) =>
    pieces.some(
      (each) =>
        each.piece === piece &&
        each.onDisk === "same" &&
        each.delivered?.deliveryId === now.deliveryId
    );
  return (
    <ViewerTabs
      {...{ ref, tab, controls }}
      label="UI kit"
      names={["Compare", manifestTab]}
      onTab={(name) => {
        picked.setState(() => name);
      }}
    >
      <TabsContent value="Compare" className="godot-kit-view godot-kit-compare">
        {updates.map((update) => {
          const current = holds(update);
          return (
            <ComparePair
              key={update.piece}
              name={pieceName(update)}
              {...{ scale, ground }}
              pictures={[
                { label: "Before", text: oldText(update), picture: update.old },
                {
                  label: current ? "On disk now" : "As delivered",
                  text: heldText(update.now),
                  tone: current ? "success" : undefined,
                  picture: update.now,
                },
              ]}
            />
          );
        })}
      </TabsContent>
      <TabsContent value={manifestTab} className="godot-kit-view">
        <ManifestText />
      </TabsContent>
    </ViewerTabs>
  );
}
