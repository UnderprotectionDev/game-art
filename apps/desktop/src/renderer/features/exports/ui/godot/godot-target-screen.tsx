import {
  godotTargetErrors,
  godotTargetErrorSchema,
} from "@gameartcraft/contracts";
import type {
  GodotFolder,
  GodotTarget,
  GodotTargetInspection,
  Project,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { formatPath } from "@gameartcraft/ui/lib/data-format";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../../ipc/client";
import { errorCode } from "../export-flow";
import {
  DeliveryScreen,
  EmptyPathWell,
  PathWell,
  RailActions,
  RailNote,
  RailSection,
  ViewerPanel,
} from "./delivery-parts";
import {
  FolderExample,
  FolderTree,
  TargetChecks,
  TargetEvidence,
  folderName,
  parentFolder,
} from "./godot-target-evidence";

import "./godot-target-screen.css";

type TargetQueries = Pick<
  CoreQueryUtils["exports"],
  "godotTarget" | "inspectGodotTarget" | "saveGodotTarget"
>;
type GodotTargetError = keyof typeof godotTargetErrors;

interface Props {
  exports: TargetQueries;
  project: Project;
  trail: readonly [string, ...string[]];
  onLeave: () => void;
  onReady: () => void;
  chooseGodotRoot: () => Promise<string | null>;
  saved?: boolean;
}

function problemMessage(error: unknown, fallback: GodotTargetError) {
  const code = godotTargetErrorSchema.safeParse(errorCode(error));
  return godotTargetErrors[code.success ? code.data : fallback].message;
}

function saveProblem(error: unknown, target: GodotTarget | undefined) {
  if (error !== null) {
    return problemMessage(error, "TARGET_NOT_SAVED");
  }
  if (target?.status === "unavailable") {
    return godotTargetErrors[target.reason].message;
  }
  return target?.status === "unset"
    ? godotTargetErrors.TARGET_NOT_SAVED.message
    : undefined;
}

const refusals: Partial<
  Record<GodotTargetError, { heading: string; summary?: string; path?: string }>
> = {
  NOT_GODOT_PROJECT: {
    heading: "Not a Godot project",
    path: "No project.godot in this folder",
  },
  GODOT_ROOT_NOT_WRITABLE: {
    heading: "Folder is read only",
    summary: "We cannot write to this folder",
    path: "We could not write here",
  },
  UNSUPPORTED_GODOT_VERSION: {
    heading: "Godot version is not supported",
    summary: "This Godot version is not supported · nothing written",
    path: "This app needs Godot 4",
  },
  GODOT_ROOT_MISSING: { heading: "Folder is unavailable" },
  GODOT_ROOT_INSIDE_PROJECT: {
    heading: "Choose a folder outside GameArtCraft",
  },
  DELIVERY_FOLDER_CONFLICT: { heading: "Delivery folder cannot be used" },
  DELIVERY_FOLDER_IGNORED: { heading: "Delivery folder is ignored" },
  WORKING_FILES_EXPOSED: { heading: "Working files could not be excluded" },
};

function folderState(inspection: GodotTargetInspection) {
  const { problem, godotVersion, resFolder } = inspection;
  if (problem === null) {
    return {
      heading: "Use this Godot project?",
      summary: `Ready · deliveries go to ${resFolder.replace(/\/?$/u, "/")}`,
      path: "Godot project · writable",
    };
  }
  const refusal = refusals[problem];
  return {
    heading:
      problem === "UNSUPPORTED_GODOT_VERSION" && godotVersion !== null
        ? `Godot ${godotVersion} is not supported`
        : (refusal?.heading ?? "This folder cannot be used"),
    summary: refusal?.summary ?? "This folder cannot be used · nothing written",
    path: refusal?.path ?? "Check the folder before using it",
  };
}

function useTargetSelection({
  exports,
  project,
  chooseGodotRoot,
  saved,
  onReady,
}: Props) {
  const projectId = project.id;
  const client = useQueryClient();
  const targetKey = exports.godotTarget.queryKey({ input: { projectId } });
  const inspect = useMutation({
    mutationFn: async (folder: GodotFolder) => ({
      inspection: await exports.inspectGodotTarget.call({ folder, projectId }),
      checkedAt: Date.now(),
    }),
    networkMode: "always",
    gcTime: 0,
  });
  const savedInspection = useQuery(
    exports.inspectGodotTarget.queryOptions({
      input: { projectId, folder: "saved" },
      enabled: saved === true && inspect.isIdle,
      networkMode: "always",
      retry: false,
      gcTime: 0,
      refetchOnWindowFocus: false,
      refetchOnReconnect: false,
      refetchOnMount: "always",
    })
  );
  const folder = inspect.variables ?? "saved";
  const save = useMutation({
    networkMode: "always",
    gcTime: 0,
    mutationFn: async () => {
      const target =
        folder === "saved"
          ? await exports.godotTarget.call({ projectId })
          : await exports.saveGodotTarget.call({ projectId, folder });
      if (target.status !== "ready") {
        await client.invalidateQueries({ queryKey: targetKey, exact: true });
        return target;
      }
      await client.cancelQueries({ queryKey: targetKey, exact: true });
      client.setQueryData(targetKey, target);
      return target;
    },
  });
  const check = (next: GodotFolder) => {
    save.reset();
    inspect.mutate(next);
  };
  const picker = useMutation({
    networkMode: "always",
    gcTime: 0,
    mutationFn: chooseGodotRoot,
  });
  const handleChoose = () => {
    picker.mutate(undefined, {
      onSuccess: (path) => {
        if (path !== null) {
          check("picked");
        }
      },
    });
  };
  const waitingForSaved = saved === true && inspect.isIdle;
  const inspection = waitingForSaved
    ? savedInspection.data
    : inspect.data?.inspection;
  const checking =
    inspect.isPending || (waitingForSaved && savedInspection.isFetching);
  const inspectError = waitingForSaved ? savedInspection.error : inspect.error;
  const error = inspectError ?? picker.error;
  return {
    inspection,
    checkedAt: waitingForSaved
      ? savedInspection.dataUpdatedAt
      : inspect.data?.checkedAt,
    checking,
    busy: checking || picker.isPending || save.isPending,
    inspectFailed: inspectError !== null,
    error:
      error === null
        ? undefined
        : problemMessage(
            error,
            picker.isError ? "GODOT_ROOT_REQUIRED" : "TARGET_UNREADABLE"
          ),
    saveError: saveProblem(save.error, save.data),
    cancelled: picker.isSuccess && picker.data === null,
    handleChoose,
    handleCheckInside: () => {
      check("inside");
    },
    handleRetry: () => {
      check(folder);
    },
    handleConfirm: () => {
      save.mutate(undefined, {
        onSuccess: (target) => {
          if (target.status === "ready") {
            onReady();
          }
        },
      });
    },
    saving: save.isPending,
  };
}

function ConnectNote({ cancelled }: { cancelled: boolean }) {
  return cancelled ? (
    <RailNote title="Still no folder">
      Nothing was read or written. You can choose a folder now or come back
      later.
    </RailNote>
  ) : (
    <RailNote title="You choose once">
      Later deliveries go to the same folder, so paths in your scenes stay the
      same.
    </RailNote>
  );
}

type Selection = ReturnType<typeof useTargetSelection>;
interface RailProps {
  state: Selection;
  initial: boolean;
  onLeave: () => void;
}
type FolderDetails = ReturnType<typeof folderState>;

function TargetActions({ state, initial, onLeave }: RailProps) {
  const { inspection, saveError, busy } = state;
  const ready = inspection?.problem === null;
  const canSave = ready && saveError === undefined;
  const inside =
    inspection?.problem === "NOT_GODOT_PROJECT" ? inspection.inside : null;
  let note;
  if (initial) {
    note = "PNG export works without a Godot project.";
  } else if (ready) {
    note = "No art is written in this step.";
  }
  return (
    <RailActions note={note}>
      {saveError !== undefined && (
        <RailNote tone="danger" title="Could not save the folder">
          {saveError}
        </RailNote>
      )}
      {canSave && (
        <Button disabled={busy} onClick={state.handleConfirm}>
          {state.saving ? "Saving…" : "Use this project"}
        </Button>
      )}
      {inside !== null && (
        <Button disabled={busy} onClick={state.handleCheckInside}>
          Use {folderName(inside)} instead
        </Button>
      )}
      {!initial && !ready && inside === null && (
        <Button disabled={busy} onClick={state.handleRetry}>
          Check again
        </Button>
      )}
      <Button
        variant={initial || saveError !== undefined ? "default" : "secondary"}
        disabled={busy}
        onClick={state.handleChoose}
      >
        {initial ? "Choose folder…" : "Choose another folder…"}
      </Button>
      {!canSave && (
        <Button variant="secondary" onClick={onLeave}>
          {initial ? "Not now" : "Cancel"}
        </Button>
      )}
    </RailActions>
  );
}

function TargetRail({
  state,
  details,
  initial,
  onLeave,
}: RailProps & { details?: FolderDetails }) {
  const { inspection, checking, cancelled, error } = state;
  const ready = inspection?.problem === null;
  return (
    <div className="godot-target-rail" aria-busy={state.busy}>
      <RailSection heading={details?.heading ?? "Connect Godot"}>
        {inspection === undefined ? (
          <EmptyPathWell>
            {checking ? "Inspection in progress" : "No folder chosen"}
          </EmptyPathWell>
        ) : (
          <PathWell
            file={folderName(inspection.root)}
            folder={parentFolder(inspection.root)}
            status={details?.path}
            tone={ready ? "success" : "danger"}
          />
        )}
        {error === undefined ? (
          initial && <ConnectNote cancelled={cancelled} />
        ) : (
          <RailNote tone="danger" title="Could not check the folder">
            {error}
          </RailNote>
        )}
      </RailSection>
      {ready ? (
        <RailSection overline="Delivery folder" grow>
          <PathWell
            file={inspection.resFolder.replace(/\/?$/u, "/")}
            folder={formatPath(inspection.deliveryFolder, 64).replace(
              /\/?$/u,
              "/"
            )}
          />
          <p>
            It stays the same for every delivery. Moving it later would break
            paths your scenes already use.
          </p>
        </RailSection>
      ) : (
        <RailSection grow />
      )}
      <TargetActions state={state} initial={initial} onLeave={onLeave} />
    </div>
  );
}

export function GodotTargetScreen(props: Props) {
  const { project, trail, onLeave } = props;
  const state = useTargetSelection(props);
  const { inspection, checking, cancelled } = state;
  const details =
    inspection === undefined ? undefined : folderState(inspection);
  const initial = inspection === undefined && !state.inspectFailed && !checking;
  let summary =
    details?.summary ?? "Once for this project · used by every delivery";
  if (checking) {
    summary = "Checking the folder…";
  } else if (state.error !== undefined && !state.cancelled) {
    summary = "Could not check the folder";
  } else if (cancelled) {
    summary = "You closed the folder window · nothing changed";
  }
  return (
    <DeliveryScreen
      label="Godot target"
      trail={trail}
      onLeave={onLeave}
      title={initial ? "Choose the Godot project" : "Godot project"}
      focusKey={summary}
      summary={summary}
      viewer={
        <ViewerPanel
          label="Godot project folder"
          toolbar={<h2>Godot project folder</h2>}
          hint={inspection === undefined ? undefined : "What is on disk"}
        >
          {inspection === undefined ? (
            <FolderExample />
          ) : (
            <FolderTree
              inspection={inspection}
              projectFolder={project.folder}
            />
          )}
        </ViewerPanel>
      }
      evidence={
        <TargetEvidence
          inspection={inspection}
          projectFolder={project.folder}
        />
      }
      ledger={
        <TargetChecks inspection={inspection} checkedAt={state.checkedAt} />
      }
      rail={<TargetRail {...{ state, details, initial, onLeave }} />}
    />
  );
}
