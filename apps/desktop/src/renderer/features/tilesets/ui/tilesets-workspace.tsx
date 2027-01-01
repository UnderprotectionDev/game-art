import type {
  Candidate,
  CodexDiagnosis,
  Project,
  Tileset,
  TilesetCover,
} from "@gameartcraft/contracts";
import { TERRAIN_TILES } from "@gameartcraft/contracts";
import { useForm } from "@tanstack/react-form";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";
import { useEffect, useState } from "react";
import type { ReactElement, ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import type { EditorOrigin } from "../../editor/ui/workspace/editor-env";
import { useGenerationGate } from "../../jobs/ui/generation-gate";
import { JournalNotice } from "../../jobs/ui/journal-notice";
import { UsageLimitNotice } from "../../jobs/ui/usage-limit-notice";
import type { ChangeSetAside } from "../../library/ui/set-aside";
import type { ExampleView } from "./components/example-area";
import { OpenedTileset } from "./opened-tileset";
import type { RenderGodot, TilesetPlace } from "./sent-tilesets";
import { BuildingTerrain } from "./terrain/building-terrain";
import { terrainName } from "./terrain/new-terrain-model";
import {
  railOrder,
  terrainCoverResult,
  terrainRailItem,
} from "./terrain/new-terrain-rail";
import { OpenedTerrain } from "./terrain/opened-terrain";
import { splitTilesets } from "./terrain/terrain-models";
import type { TerrainEntry, TerrainPlan } from "./terrain/terrain-models";
import { useNewTerrain } from "./terrain/use-new-terrain";
import type { NewTerrain } from "./terrain/use-new-terrain";
import {
  coverOptions,
  inspectOptions,
  tilesetListOptions,
} from "./tileset-data";
import {
  draftJob,
  draftName,
  draftProblem,
  draftTileEdge,
  newDraft,
  styleOptions,
} from "./tileset-draft";
import { openedIn, tilesetEntries } from "./tileset-entries";
import type { TilesetEntry, TilesetOpenRequest } from "./tileset-entries";
import { buildTiles } from "./tileset-models";
import type {
  RailItem,
  RailModel,
  SubmitState,
  TilesetDraft,
} from "./tileset-models";
import { coverResult, railItem } from "./tileset-view";
import type { ResultRead } from "./tileset-view";
import { NewTileset, TilesetsArea } from "./tilesets-area";
import {
  generationBlock,
  useSavedStyle,
  useStartTileset,
} from "./use-tileset-requests";
import type { GenerationBlock } from "./use-tileset-requests";

/** A tileset picture in the image editor. */
export interface TilesetEditing {
  input: Candidate;
  hd: boolean;
  origin: Omit<EditorOrigin, "onBack">;
  /** Goes back to the checks. */
  checkLabel: string;
}

export interface TilesetsWorkspaceProps {
  orpc: Pick<
    CoreQueryUtils,
    "tilesets" | "jobs" | "styles" | "library" | "projects" | "exports"
  >;
  project: Project;
  /** The tab is on screen. A hidden one reads nothing. */
  active: boolean;
  diagnosis?: CodexDiagnosis;
  codexEnabled?: boolean;
  codexChecking?: boolean;
  request?: TilesetOpenRequest;
  setAside: ReadonlySet<string>;
  changeSetAside: ChangeSetAside;
  openConnection: () => void;
  renderEditor: (
    editing: TilesetEditing & { origin: EditorOrigin }
  ) => ReactNode;
  renderGodot: RenderGodot;
  /** Delivers an approved texture to Godot as one picture. */
  deliverPicture: (revisionId: string) => void;
}

const draftId = "draft";

function draftItem(draft: TilesetDraft, name: string): RailItem {
  const base = {
    id: draftId,
    name,
    thumbnail: null,
    status: { state: "draft" },
  } as const;
  if (draft.kind === "terrain") {
    return { ...base, kind: "terrain", tiles: TERRAIN_TILES };
  }
  const edge = draftTileEdge(draft.output) ?? 0;
  return draft.kind === "texture"
    ? { ...base, kind: "texture", size: { width: edge, height: edge } }
    : { ...base, kind: "platform", tiles: buildTiles[draft.platform.build] };
}

/** The draft in the list, once it has a name. */
function draftItems(draft: TilesetDraft, name: string | null): RailItem[] {
  return name === null ? [] : [draftItem(draft, name)];
}

/** Reads the saved tilesets, and again when a job, a set-aside or an approval
 * changed what they hold. */
function useTilesets(
  orpc: TilesetsWorkspaceProps["orpc"],
  project: Project,
  jobs: ReturnType<typeof useGenerationGate>["journal"]["listing"],
  setAside: ReadonlySet<string>,
  active: boolean
) {
  const queries = useQueryClient();
  const saved = useQuery({
    ...tilesetListOptions(orpc.tilesets, project.id),
    enabled: active,
  });
  const changes = [
    ...(jobs.data ?? []).flatMap((job) =>
      job.request.tileset === undefined
        ? []
        : job.slots.flatMap(({ attempts }) =>
            attempts.flatMap(({ candidate }) => candidate?.resultId ?? [])
          )
    ),
    ...setAside,
    ...project.generationRecords.map(({ resultId }) => resultId),
  ].join(",");
  useEffect(() => {
    if (changes !== "") {
      void queries.invalidateQueries({
        queryKey: orpc.tilesets.list.queryKey({
          input: { projectId: project.id },
        }),
      });
    }
  }, [changes, orpc, project.id, queries]);
  const { generated, terrains } = splitTilesets(saved.data ?? []);
  return {
    saved,
    // One that was set aside before its approval has nothing left to show.
    terrains: terrains.filter(({ head, revision }) => head ?? revision),
    entries: tilesetEntries(jobs.data ?? [], generated, setAside),
  };
}

function useReads(
  tilesets: CoreQueryUtils["tilesets"],
  projectId: string,
  opened: TilesetEntry | undefined,
  enabled: boolean
): ReadonlyMap<string, ResultRead> {
  const ids = [
    ...new Set(
      [
        ...[...(opened?.slots ?? []), ...(opened?.others ?? [])].map(
          ({ head }) => head?.resultId
        ),
        opened?.revision?.result.resultId,
      ].filter((id) => id !== undefined)
    ),
  ];
  const results = useQueries({
    queries: ids.map((id) => ({
      ...inspectOptions(tilesets, projectId, id),
      enabled,
    })),
  });
  return new Map(
    ids.flatMap((id, index) => {
      const read = results[index];
      return read === undefined ? [] : [[id, read] as const];
    })
  );
}

function submitState(
  pending: boolean,
  blocked: GenerationBlock | undefined,
  openConnection: () => void
): SubmitState {
  if (pending) {
    return { state: "sending" };
  }
  return blocked === undefined
    ? { state: "ready" }
    : {
        state: "blocked",
        reason: `${blocked.reason} Your draft stays here.`,
        ...(blocked.connection && { openConnection }),
      };
}

/** The words that were sent are used up; the settings stay for the next one. */
function withoutSentWords(draft: TilesetDraft): TilesetDraft {
  if (draft.kind === "terrain") {
    return { ...draft, terrain: newDraft.terrain };
  }
  return draft.kind === "platform"
    ? { ...draft, platform: { ...draft.platform, surface: "", inside: "" } }
    : { ...draft, texture: { ...draft.texture, ground: "" } };
}

const validateDraft = ({ value }: { value: TilesetDraft }) =>
  draftProblem(value);

function useDraft(
  { orpc, project, active, openConnection }: TilesetsWorkspaceProps,
  blocked: GenerationBlock | undefined,
  onStarted: (tilesetId: string) => void
) {
  const form = useForm({
    defaultValues: newDraft,
    validators: { onMount: validateDraft, onChange: validateDraft },
    onSubmit: ({ value }) => {
      const input = draftJob(value, styleId === "" ? undefined : styleId);
      if (input !== null) {
        start.send(input, (job) => {
          change(withoutSentWords(value));
          onStarted(job.id);
        });
      }
    },
  });
  const typed = useSelector(form.store, ({ values }) => values);
  const problem = useSelector(
    form.store,
    ({ errorMap }) => errorMap.onChange ?? errorMap.onMount
  );
  const saved = useSavedStyle(orpc.styles, project.id, active);
  const start = useStartTileset(orpc.jobs, project.id);
  const [example, setExample] = useState<ExampleView>("example");
  const styles = styleOptions({
    profile: saved.profile,
    palettes: saved.palettes,
    records: project.generationRecords,
    artType: typed.output.artType,
    kind: typed.kind,
  });
  // A style that is gone or made for the other art type is not sent.
  const styleId = styles.some(({ id }) => id === typed.output.styleId)
    ? typed.output.styleId
    : "";
  const draft = { ...typed, output: { ...typed.output, styleId } };
  const change = (next: TilesetDraft) => {
    form.setFieldValue("kind", next.kind);
    form.setFieldValue("platform", next.platform);
    form.setFieldValue("texture", next.texture);
    form.setFieldValue("terrain", next.terrain);
    form.setFieldValue("output", next.output);
  };
  return {
    draft,
    /** The two textures were used; the next terrain starts fresh. */
    clear: () => {
      change(withoutSentWords(draft));
    },
    /** A terrain with this texture on top; the form finds one to go below. */
    startTerrain: (upper: string) => {
      change({ ...draft, kind: "terrain", terrain: { upper, lower: "" } });
    },
    startPlatform: () => {
      change({ ...draft, kind: "platform" });
    },
    savedStyleId:
      saved.loading || saved.failed ? undefined : (saved.profile?.id ?? null),
    requestId: start.variables?.requestId,
    screen: (
      accepted: boolean,
      terrain: NewTerrain,
      {
        handleBuild,
        handleReview,
      }: {
        handleBuild: (plan: TerrainPlan) => void;
        handleReview: (tilesetId: string) => void;
      }
    ) => (
      <NewTileset
        draft={draft}
        terrain={terrain}
        problem={problem}
        styles={styles}
        onReadStyles={saved.failed ? saved.retry : undefined}
        submit={submitState(start.pending, blocked, openConnection)}
        error={accepted ? undefined : start.error}
        example={example}
        onExample={setExample}
        onChange={change}
        onSubmit={() => {
          if (draft.kind !== "terrain") {
            void form.handleSubmit();
          } else if (terrain.model.plan !== undefined) {
            handleBuild(terrain.model.plan);
          }
        }}
        onReview={handleReview}
      />
    ),
  };
}

/** A terrain draft stands in the list while it is open or once the user picked
 * its textures. */
function shownDraftName(
  draft: TilesetDraft,
  { model }: NewTerrain,
  open: boolean
) {
  if (draft.kind !== "terrain") {
    return draftName(draft);
  }
  const { upper, lower } = draft.terrain;
  const picked = upper !== "" || lower !== "";
  return model.upper && model.lower && (open || picked)
    ? terrainName(model.upper, model.lower)
    : null;
}

function railModel(
  saved: ReturnType<typeof useTilesets>["saved"],
  loading: boolean,
  ready: Pick<Extract<RailModel, { state: "ready" }>, "items" | "selectedId">
): RailModel {
  if (saved.isError && saved.data === undefined) {
    return {
      state: "failed",
      onRetry: () => {
        void saved.refetch();
      },
    };
  }
  return loading ? { state: "loading" } : { state: "ready", ...ready };
}

/** Saved work may still be on its way, so an unknown tileset is not gone yet. */
function shownPlace(
  opened: Opened | undefined,
  found: { id: string } | undefined,
  loading: boolean,
  fetching: boolean
) {
  const waiting =
    opened !== undefined &&
    found === undefined &&
    (loading || (opened.justBuilt === true && fetching));
  return { waiting, drafting: found === undefined && !waiting };
}

type Opened = TilesetOpenRequest & { justBuilt?: true };
type SentPlace = Omit<TilesetPlace, "onLeave" | "onBack">;

/** Only an approved one can be sent. */
function sentPlace({
  revision: approved,
  artType,
}: TilesetEntry | TerrainEntry): SentPlace | undefined {
  if (approved === undefined) {
    return undefined;
  }
  const { name, number, result, revision } = approved;
  return {
    assetId: revision.assetId,
    revision: { revisionId: revision.revisionId, number },
    name,
    resultId: result.resultId,
    pixelArt: artType === "pixelArt",
  };
}

/** What is open instead of the draft. A request from another tab wins. */
function useOpened(request: TilesetOpenRequest | undefined) {
  const [opened, setOpened] = useState<Opened>();
  const [handled, setHandled] = useState<TilesetOpenRequest>();
  const [editing, setEditing] = useState<TilesetEditing>();
  const [building, setBuilding] = useState<TerrainPlan>();
  const [sending, setSending] = useState<SentPlace>();
  if (request !== handled) {
    setHandled(request);
    if (request !== undefined) {
      setOpened(request);
      setEditing(undefined);
      setBuilding(undefined);
      setSending(undefined);
    }
  }
  return {
    opened,
    setOpened,
    editing,
    setEditing,
    building,
    setBuilding,
    sending,
    setSending,
  };
}

/** The saved tilesets and terrains in the list, with their covers. */
function useSavedRows(
  tilesets: CoreQueryUtils["tilesets"],
  projectId: string,
  active: boolean,
  {
    saved,
    entries,
    terrains,
  }: {
    saved: readonly Tileset[];
    entries: readonly TilesetEntry[];
    terrains: readonly TerrainEntry[];
  }
) {
  const rows = [
    ...entries.map((entry) => ({
      id: entry.id,
      resultId: coverResult(entry),
      item: (cover?: TilesetCover) => railItem(entry, cover),
    })),
    ...terrains.map((terrain) => ({
      id: terrain.id,
      resultId: terrainCoverResult(terrain),
      item: (cover?: TilesetCover) => terrainRailItem(terrain, cover),
    })),
  ];
  const reads = useQueries({
    queries: rows.map(({ resultId }) => ({
      ...coverOptions(tilesets, projectId, resultId ?? ""),
      enabled: active && resultId !== undefined,
    })),
  });
  const covers = new Map(
    rows.flatMap(({ id }, index) => {
      const cover = reads[index]?.data;
      return cover === undefined ? [] : [[id, cover] as const];
    })
  );
  const items = new Map(
    rows.map(({ id, item }) => [id, item(covers.get(id))] as const)
  );
  return {
    covers: new Map([...covers].map(([id, { image }]) => [id, image])),
    items: railOrder(
      entries.map(({ id }) => id),
      terrains,
      saved
    ).flatMap((id) => items.get(id) ?? []),
  };
}

function Notices({
  orpc,
  projectId,
  gate: { journal, canGenerate },
}: Pick<TilesetsWorkspaceProps, "orpc"> & {
  projectId: string;
  gate: ReturnType<typeof useGenerationGate>;
}) {
  return (
    <>
      <JournalNotice
        jobs={orpc.jobs}
        projectId={projectId}
        status={journal.status}
      />
      <UsageLimitNotice
        jobs={orpc.jobs}
        projectId={projectId}
        status={journal.usage}
        listing={journal.listing.data}
        canGenerate={canGenerate}
      />
    </>
  );
}

/** The Editor or the Godot delivery, which stand in for the whole tab. */
function fullScreen(
  { renderEditor, renderGodot }: TilesetsWorkspaceProps,
  { editing, sending }: { editing?: TilesetEditing; sending?: SentPlace },
  close: (leaves: boolean) => void
): ReactElement | undefined {
  const onBack = () => {
    close(false);
  };
  if (editing !== undefined) {
    return (
      <>{renderEditor({ ...editing, origin: { ...editing.origin, onBack } })}</>
    );
  }
  return (
    sending && (
      <>
        {renderGodot({
          ...sending,
          onBack,
          onLeave: () => {
            close(true);
          },
        })}
      </>
    )
  );
}

/** The Tilesets tab: the saved tilesets, the unsent draft and whatever is
 * open. */
export function TilesetsWorkspace(props: TilesetsWorkspaceProps) {
  const { orpc, project, active, request, setAside } = props;
  const projectId = project.id;
  const gate = useGenerationGate({
    ...props,
    jobs: orpc.jobs,
    projectId,
    enabled: active,
  });
  const { journal } = gate;
  const jobs = journal.listing.data ?? [];
  const { saved, entries, terrains } = useTilesets(
    orpc,
    project,
    journal.listing,
    setAside,
    active
  );
  const {
    opened,
    setOpened,
    editing,
    setEditing,
    building,
    setBuilding,
    sending,
    setSending,
  } = useOpened(request);
  const entry = openedIn(entries, opened);
  const terrain = openedIn(terrains, opened);
  const reads = useReads(orpc.tilesets, projectId, entry, active);
  const savedRows = useSavedRows(orpc.tilesets, projectId, active, {
    saved: saved.data ?? [],
    entries,
    terrains,
  });
  const blocked = generationBlock(gate, jobs);
  const draft = useDraft(props, blocked, (tilesetId) => {
    setOpened({ tilesetId, screen: "progress" });
  });
  const loading =
    saved.isPending || (journal.listing.isPending && !journal.unavailable);
  const { waiting, drafting } = shownPlace(
    opened,
    entry ?? terrain,
    loading,
    saved.isFetching
  );
  const joining = draft.draft.kind === "terrain";
  const newTerrain = useNewTerrain({
    orpc,
    projectId,
    enabled: active && joining && drafting,
    draft: draft.draft.terrain,
    saved,
    entries,
    covers: savedRows.covers,
    onEdit: (tilesetId, next) => {
      setOpened({ tilesetId, screen: "review" });
      setEditing(next);
    },
  });
  const rail = railModel(saved, loading, {
    items: [
      ...draftItems(
        draft.draft,
        shownDraftName(draft.draft, newTerrain, drafting)
      ),
      ...savedRows.items,
    ],
    selectedId: entry?.id ?? draftId,
  });

  const full = fullScreen(props, { editing, sending }, (leaves) => {
    setEditing(undefined);
    setSending(undefined);
    if (leaves) {
      setOpened(undefined);
    }
    // A picture or a source may have changed meanwhile.
    void saved.refetch();
  });
  if (full !== undefined) {
    return <div className="tilesets-editor-surface">{full}</div>;
  }
  // The other tabs show the same notices, so a hidden tab shows none.
  const notices = active && (
    <Notices orpc={orpc} projectId={projectId} gate={gate} />
  );
  const whole = building ? (
    <BuildingTerrain
      orpc={orpc}
      projectId={projectId}
      plan={building}
      onStop={() => {
        setBuilding(undefined);
      }}
      onBuilt={(tilesetId) => {
        setBuilding(undefined);
        draft.clear();
        void saved.refetch();
        setOpened({ tilesetId, screen: "review", justBuilt: true });
      }}
    />
  ) : (
    terrain && (
      <OpenedTerrain
        key={terrain.id}
        orpc={orpc}
        projectId={projectId}
        entry={terrain}
        terrains={terrains}
        active={active}
        changeSetAside={props.changeSetAside}
        onClose={() => {
          setOpened(undefined);
        }}
        onEdit={setEditing}
        onSend={() => {
          setSending(sentPlace(terrain));
        }}
        onMakePlatform={() => {
          draft.startPlatform();
          setOpened(undefined);
        }}
      />
    )
  );
  if (whole !== undefined) {
    return (
      <div className="tilesets-workspace">
        {notices}
        <div className="tilesets-area">{whole}</div>
      </div>
    );
  }
  let screen = draft.screen(
    jobs.some((job) => job.request.requestId === draft.requestId),
    newTerrain,
    {
      handleBuild: setBuilding,
      handleReview: (tilesetId) => {
        setOpened({ tilesetId, screen: "review" });
      },
    }
  );
  if (waiting) {
    screen = <output className="tilesets-waiting">Opening the tileset…</output>;
  } else if (entry && opened) {
    screen = (
      <OpenedTileset
        key={entry.id}
        orpc={orpc}
        project={project}
        entry={entry}
        slotId={opened.slotId}
        screen={opened.screen}
        reads={reads}
        setAside={setAside}
        changeSetAside={props.changeSetAside}
        usage={journal.usage?.state}
        aiUnavailable={blocked?.reason}
        savedStyleId={draft.savedStyleId}
        onOpen={(next) => {
          setOpened({ ...opened, ...next });
        }}
        onEdit={setEditing}
        onSend={() => {
          if (entry.content.kind === "texture" && entry.revision) {
            props.deliverPicture(entry.revision.revision.revisionId);
          } else {
            setSending(sentPlace(entry));
          }
        }}
        onJoin={() => {
          draft.startTerrain(entry.id);
          setOpened(undefined);
        }}
      />
    );
  }
  return (
    <div className="tilesets-workspace">
      {notices}
      <TilesetsArea
        rail={rail}
        drafting={drafting}
        onSelect={(id) => {
          if (id === draftId) {
            setOpened(undefined);
            return;
          }
          const next = entries.find((item) => item.id === id);
          setOpened({
            tilesetId: id,
            screen:
              next?.slots.some(({ working }) => working) === true
                ? "progress"
                : "review",
          });
        }}
        onCreate={() => {
          setOpened(undefined);
        }}
      >
        {screen}
      </TilesetsArea>
    </div>
  );
}
