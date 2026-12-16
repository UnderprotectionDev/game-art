import {
  createProjectInputSchema,
  projectErrorSchema,
  projectErrors,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Field, FieldLabel } from "@gameartcraft/ui/components/field";
import { Input } from "@gameartcraft/ui/components/input";
import { Spinner } from "@gameartcraft/ui/components/spinner";
import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import {
  FolderIcon,
  FolderOpenIcon,
  FolderPlusIcon,
  CheckIcon,
  PlusIcon,
} from "lucide-react";
import { useRef, useState } from "react";
import { z } from "zod";

import type { ProjectsQueryUtils } from "../use-set-current-project";
import { useSetCurrentProject } from "../use-set-current-project";

const schema = createProjectInputSchema.extend({ folder: z.string().min(1) });

export function projectError(error: unknown, fallback: string) {
  const code = projectErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? projectErrors[code.data].message : fallback;
}

export function useProjectLauncher(
  projects: ProjectsQueryUtils,
  chooseFolder: () => Promise<string | null>
) {
  const activate = useSetCurrentProject(projects);
  const [creating, setCreating] = useState(false);
  // Mutation status reaches React on a later timer, after the chosen folder is
  // already in the form. Render the lock immediately and reject reentry before
  // React has committed the disabled controls.
  const [choosing, setChoosing] = useState(false);
  const choiceInProgress = useRef(false);
  const create = useMutation(
    projects.create.mutationOptions({
      networkMode: "always",
      onSuccess: activate,
    })
  );
  const open = useMutation(
    projects.open.mutationOptions({
      networkMode: "always",
      onSuccess: activate,
    })
  );
  const inspect = useMutation({
    networkMode: "always",
    mutationFn: async () => await projects.inspectFolder.call(),
  });
  const form = useForm({
    defaultValues: { name: "", folder: "" },
    validators: { onMount: schema, onChange: schema },
    onSubmit: ({ value }) => {
      open.reset();
      create.mutate({ name: value.name });
    },
  });
  const chooser = useMutation({
    networkMode: "always",
    mutationFn: async (action: "select" | "open") => {
      const folder = await chooseFolder();
      if (folder === null) {
        return;
      }
      form.setFieldValue("folder", folder);
      create.reset();
      open.reset();
      inspect.reset();
      // A read-only inspection may fail; the core's open/create command is the
      // authoritative outcome, including invalid manifest and ownership errors.
      try {
        await inspect.mutateAsync();
      } catch {
        // Do not claim a manifest or file count without an inspection result.
      }
      if (action === "open") {
        try {
          await open.mutateAsync();
        } catch {
          // The open mutation publishes its own error on the folder card.
        }
      }
    },
    // Option callbacks run when the mutation function settles, not on the
    // delayed observer notification.
    onSettled: () => {
      choiceInProgress.current = false;
      setChoosing(false);
    },
  });
  const choose = (action: "select" | "open") => {
    if (choiceInProgress.current) {
      return;
    }
    choiceInProgress.current = true;
    setChoosing(true);
    chooser.mutate(action);
  };
  const blocked = [create.error, open.error].some(
    (error) => error instanceof ORPCError && error.code === "OWNERSHIP_BLOCKED"
  );
  const pending = create.isPending || open.isPending || choosing;
  const reset = () => {
    setCreating(false);
    create.reset();
    open.reset();
    inspect.reset();
    chooser.reset();
    form.reset();
  };
  return {
    creating,
    create,
    open,
    chooser,
    inspect,
    form,
    pending,
    blocked,
    handleReset: reset,
    handleChooseFolder: choose,
    handleStartCreate: () => {
      reset();
      setCreating(true);
    },
    handleOpenExisting: () => {
      create.reset();
      setCreating(false);
      open.mutate();
    },
    handleStartOpen: () => {
      reset();
      choose("open");
    },
  };
}

type Launcher = ReturnType<typeof useProjectLauncher>;

function ProjectIdentity({ launcher }: { launcher: Launcher }) {
  const selected = launcher.inspect.data;
  return (
    <div className="project-folder-identity">
      <strong>
        {selected?.projectName ??
          (launcher.creating
            ? launcher.form.state.values.name
            : "Selected project folder")}
      </strong>
      <p className="font-mono break-all">
        {selected?.folder ?? launcher.form.state.values.folder}
      </p>
    </div>
  );
}

function CreateProjectForm({ launcher }: { launcher: Launcher }) {
  const { create, open, chooser, inspect, form, pending } = launcher;
  const error = create.error ?? open.error ?? chooser.error;
  const handleChangeFolder = () => {
    launcher.handleChooseFolder("select");
  };
  return (
    <form
      className="contents"
      onSubmit={(event) => {
        event.preventDefault();
        if (!pending) {
          void form.handleSubmit();
        }
      }}
    >
      <h1>Create project</h1>
      <div className="space-y-4">
        <form.Field name="name">
          {(field) => (
            <Field>
              <FieldLabel htmlFor={field.name}>Project name</FieldLabel>
              <Input
                id={field.name}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(event) => {
                  field.handleChange(event.target.value);
                }}
                disabled={pending}
                autoFocus
              />
            </Field>
          )}
        </form.Field>
        <form.Field name="folder">
          {(field) => (
            <div className="space-y-1.5">
              <div className="text-label flex justify-between gap-2">
                <strong>Project folder</strong>
                <span className="text-workbench-muted-text">
                  {field.state.value ? "Selected folder" : ""}
                </span>
              </div>
              <div className="flex gap-2">
                <div className="project-folder-path">
                  <FolderIcon
                    size={16}
                    className="text-workbench-link shrink-0"
                  />
                  <span title={field.state.value}>
                    {field.state.value || "No folder selected"}
                  </span>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={pending}
                  onClick={handleChangeFolder}
                >
                  {field.state.value ? "Change…" : "Choose folder"}
                </Button>
              </div>
            </div>
          )}
        </form.Field>
      </div>
      <div className="project-folder-summary">
        <p>
          <CheckIcon className="text-workbench-success" size={17} />
          <strong>
            {inspect.data
              ? `Keeps all ${inspect.data.existingEntries} existing folder entries`
              : "Keeps all existing files"}
          </strong>
        </p>
        <p>
          <PlusIcon className="text-workbench-action" size={17} />
          <span>
            <strong>Adds</strong> <code>gameartcraft.json</code> and project
            data as needed
          </span>
        </p>
      </div>
      {error !== null && (
        <p role="alert">
          {projectError(error, "Could not create the project. Try again.")}
        </p>
      )}
      {create.error instanceof ORPCError &&
        create.error.code === "PROJECT_EXISTS" && (
          <Button
            variant="secondary"
            onClick={launcher.handleOpenExisting}
            disabled={pending}
          >
            Open project…
          </Button>
        )}
      <form.Subscribe
        selector={(state) =>
          state.canSubmit && schema.safeParse(state.values).success
        }
      >
        {(canSubmit) => (
          <div className="project-form-actions">
            <p className="text-caption text-workbench-muted-text mr-auto">
              Stored locally · Works offline
            </p>
            <Button
              type="button"
              variant="secondary"
              onClick={launcher.handleReset}
              disabled={pending}
            >
              Cancel
            </Button>
            <Button type="submit" disabled={pending || !canSubmit}>
              Create project
            </Button>
          </div>
        )}
      </form.Subscribe>
    </form>
  );
}
function FolderCardContent({ launcher }: { launcher: Launcher }) {
  const { creating, create, open, chooser, inspect, form, pending, blocked } =
    launcher;
  const error = create.error ?? open.error ?? chooser.error;
  const handleChangeFolder = () => {
    launcher.handleChooseFolder(creating ? "select" : "open");
  };
  if (blocked) {
    return (
      <>
        <h1>Project already in use</h1>
        <ProjectIdentity launcher={launcher} />
        <div role="alert" className="project-ownership-notice">
          <strong>Another process owns this project folder.</strong>
          <p>Close it safely in the other window, then retry here.</p>
        </div>
        <div className="project-form-actions">
          <Button
            variant="secondary"
            onClick={launcher.handleReset}
            disabled={pending}
          >
            Cancel
          </Button>
          <Button
            variant="secondary"
            onClick={handleChangeFolder}
            disabled={pending}
          >
            Choose another folder…
          </Button>
          <Button
            disabled={pending}
            onClick={() => {
              if (creating) {
                void form.handleSubmit();
              } else {
                open.mutate();
              }
            }}
          >
            Retry
          </Button>
        </div>
      </>
    );
  }
  if (create.isPending || open.isPending || (!creating && inspect.isPending)) {
    return (
      <>
        <h1>{creating ? "Creating project…" : "Opening project…"}</h1>
        <ProjectIdentity launcher={launcher} />
        {inspect.data?.projectName !== null &&
          inspect.data?.projectName !== undefined && (
            <p className="text-workbench-success flex items-center gap-2">
              <CheckIcon size={16} /> Project manifest found
            </p>
          )}
        <output className="text-workbench-data flex items-center gap-2">
          <Spinner />
          {inspect.isPending
            ? "Reading project folder…"
            : "Checking write ownership…"}
        </output>
        <p className="text-workbench-muted-text text-data">
          {open.isPending
            ? "The local job journal is checked before the Library opens."
            : "Library opens when this folder is ready."}
        </p>
      </>
    );
  }
  if (creating) {
    return <CreateProjectForm launcher={launcher} />;
  }
  return (
    <>
      <h1>Couldn’t open project</h1>
      <ProjectIdentity launcher={launcher} />
      <p role="alert">
        {projectError(error, "Could not open the project. Try again.")}
      </p>
      <div className="project-form-actions">
        <Button
          variant="secondary"
          onClick={launcher.handleReset}
          disabled={pending}
        >
          Cancel
        </Button>
        <Button
          variant="secondary"
          onClick={handleChangeFolder}
          disabled={pending}
        >
          Choose another folder…
        </Button>
        {open.isError && (
          <Button
            disabled={pending}
            onClick={() => {
              open.mutate();
            }}
          >
            Retry
          </Button>
        )}
      </div>
    </>
  );
}
export function ProjectLauncher({
  launcher,
  offline,
}: {
  launcher: Launcher;
  offline: boolean;
}) {
  const { creating, open, chooser, inspect, pending } = launcher;
  if (
    !creating &&
    !open.isPending &&
    !open.isError &&
    !chooser.isError &&
    !inspect.isPending
  ) {
    return (
      <section aria-label="Project launcher" className="project-launcher">
        <div className="project-launcher-copy">
          <div className="space-y-4">
            <h1>Game Art Craft</h1>
            <p>
              {offline
                ? "You’re offline. Your local projects are available."
                : "Each project lives in a local folder."}
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Button
              className="text-subhead h-[52px] flex-1"
              onClick={launcher.handleStartCreate}
              disabled={pending}
            >
              <FolderPlusIcon />
              Create project
            </Button>
            <Button
              className="text-subhead h-[52px] flex-1"
              variant="secondary"
              onClick={launcher.handleStartOpen}
              disabled={pending}
            >
              <FolderOpenIcon />
              Open project…
            </Button>
          </div>
        </div>
      </section>
    );
  }
  return (
    <section aria-label="Project folder" className="project-folder-scene">
      <div className="project-folder-card">
        <FolderCardContent launcher={launcher} />
      </div>
      <div aria-hidden="true" className="project-folder-art" />
    </section>
  );
}
