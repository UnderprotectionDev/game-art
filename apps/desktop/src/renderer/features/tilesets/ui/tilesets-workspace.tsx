import type {
  Candidate,
  CodexDiagnosis,
  Project,
} from "@gameartcraft/contracts";
import { useForm } from "@tanstack/react-form";
import { useQueries, useQuery, useQueryClient } from "@tanstack/react-query";
import { useSelector } from "@tanstack/react-store";
import { useEffect, useState } from "react";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import type { EditorOrigin } from "../../editor/ui/workspace/editor-env";
import { useGenerationGate } from "../../jobs/ui/generation-gate";
import { JournalNotice } from "../../jobs/ui/journal-notice";
import { UsageLimitNotice } from "../../jobs/ui/usage-limit-notice";
import type { ChangeSetAside } from "../../library/ui/set-aside";
import type { ExampleView } from "./components/example-area";
import { OpenedTileset } from "./opened-tileset";
import { splitTilesets } from "./terrain/terrain-models";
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
import { tilesetEntries } from "./tileset-entries";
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
    "tilesets" | "jobs" | "styles" | "library" | "projects"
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
}

const draftId = "draft";

function draftItem(draft: TilesetDraft, name: string): RailItem {
  const base = {
    id: draftId,
    name,
    thumbnail: null,
    status: { state: "draft" },
  } as const;
  const edge = draftTileEdge(draft.output) ?? 0;
  return draft.kind === "texture"
    ? { ...base, kind: "texture", size: { width: edge, height: edge } }
    : { ...base, kind: "platform", tiles: buildTiles[draft.platform.build] };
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
  const { generated } = splitTilesets(saved.data ?? []);
  return {
    saved,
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
        ...(opened?.slots ?? []).map(({ head }) => head?.resultId),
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
    form.setFieldValue("output", next.output);
  };
  return {
    draft,
    savedStyleId:
      saved.loading || saved.failed ? undefined : (saved.profile?.id ?? null),
    requestId: start.variables?.requestId,
    screen: (accepted: boolean) => (
      <NewTileset
        draft={draft}
        problem={problem}
        styles={styles}
        onReadStyles={saved.failed ? saved.retry : undefined}
        submit={submitState(start.pending, blocked, openConnection)}
        error={accepted ? undefined : start.error}
        example={example}
        onExample={setExample}
        onChange={change}
        onSubmit={() => {
          void form.handleSubmit();
        }}
      />
    ),
  };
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
  const { saved, entries } = useTilesets(
    orpc,
    project,
    journal.listing,
    setAside,
    active
  );
  const [opened, setOpened] = useState<TilesetOpenRequest>();
  const [handled, setHandled] = useState<TilesetOpenRequest>();
  const [editing, setEditing] = useState<TilesetEditing>();
  if (request !== handled) {
    setHandled(request);
    if (request !== undefined) {
      setOpened(request);
      setEditing(undefined);
    }
  }
  const entry = entries.find(({ id }) => id === opened?.tilesetId);
  const reads = useReads(orpc.tilesets, projectId, entry, active);
  const covers = useQueries({
    queries: entries.map((item) => {
      const id = coverResult(item);
      return {
        ...coverOptions(orpc.tilesets, projectId, id ?? ""),
        enabled: active && id !== undefined,
      };
    }),
  });
  const blocked = generationBlock(gate, jobs);
  const draft = useDraft(props, blocked, (tilesetId) => {
    setOpened({ tilesetId, screen: "progress" });
  });
  const name = draftName(draft.draft);
  const loading =
    saved.isPending || (journal.listing.isPending && !journal.unavailable);
  // Saved work may still be on its way, so an unknown tileset is not gone yet.
  const waiting = opened !== undefined && entry === undefined && loading;
  const drafting = entry === undefined && !waiting;

  const items = entries.map((item, index) =>
    railItem(item, covers[index]?.data)
  );
  const rail = railModel(saved, loading, {
    items: name === null ? items : [draftItem(draft.draft, name), ...items],
    selectedId: entry?.id ?? draftId,
  });

  if (editing !== undefined) {
    return (
      <div className="tilesets-editor-surface">
        {props.renderEditor({
          ...editing,
          origin: {
            ...editing.origin,
            onBack: () => {
              setEditing(undefined);
              void saved.refetch();
            },
          },
        })}
      </div>
    );
  }
  let screen = draft.screen(
    jobs.some((job) => job.request.requestId === draft.requestId)
  );
  if (waiting) {
    screen = <output className="tilesets-waiting">Opening the tileset…</output>;
  } else if (entry !== undefined && opened !== undefined) {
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
      />
    );
  }
  return (
    <div className="tilesets-workspace">
      {/* The other tabs show the same notices, so a hidden tab shows none. */}
      {active && (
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
            canGenerate={gate.canGenerate}
          />
        </>
      )}
      <TilesetsArea
        rail={rail}
        drafting={drafting}
        onSelect={(id) => {
          const next = entries.find((item) => item.id === id);
          setOpened(
            next && {
              tilesetId: id,
              screen: next.slots.some(({ working }) => working)
                ? "progress"
                : "review",
            }
          );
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
