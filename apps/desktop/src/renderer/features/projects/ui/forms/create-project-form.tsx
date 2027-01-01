import { projectErrorSchema, projectErrors } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Field,
  FieldError,
  FieldLabel,
} from "@gameartcraft/ui/components/field";
import { Input } from "@gameartcraft/ui/components/input";
import { Spinner } from "@gameartcraft/ui/components/spinner";
import { formatPath } from "@gameartcraft/ui/lib/data-format";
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
import { Fragment, useLayoutEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { z } from "zod";

import type { ProjectsQueryUtils } from "../use-set-current-project";
import { useSetCurrentProject } from "../use-set-current-project";

// Paper 10.2: Create stays enabled; blur and submit explain what is missing.
const nameSchema = z.string().trim().min(1, "Enter a project name.");
const folderSchema = z.string().min(1, "Choose a project folder.");

const unrecoverableOpen = new Set([
  "MANIFEST_MISSING",
  "UNSUPPORTED_VERSION",
  "FOLDER_REQUIRED",
]);

function keepsSummary(entries: number | undefined) {
  if (entries === undefined) {
    return "Keeps all existing files";
  }
  if (entries === 0) {
    return "Folder is empty";
  }
  return entries === 1
    ? "Keeps the 1 existing file"
    : `Keeps all ${entries} existing files`;
}

export function projectError(error: unknown, fallback: string) {
  const code = projectErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? projectErrors[code.data].message : fallback;
}

export function useProjectLauncher(
  projects: ProjectsQueryUtils,
  chooseFolder: () => Promise<string | null>,
  /** Reselects a folder the user picked or opened before, without a dialog. */
  selectFolder?: (folder: string) => Promise<string | null>
) {
  const activate = useSetCurrentProject(projects);
  const [creating, setCreating] = useState(false);
  // Mutation status reaches React on a later timer, after the chosen folder is
  // already in the form. Render the lock immediately and reject reentry before
  // React has committed the disabled controls.
  const [choosing, setChoosing] = useState(false);
  const choiceInProgress = useRef(false);
  const createButton = useRef<HTMLButtonElement>(null);
  const openButton = useRef<HTMLButtonElement>(null);
  const returnFocus = useRef<"create" | "open" | null>(null);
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
    onSubmit: ({ value }) => {
      open.reset();
      create.mutate({ name: value.name });
    },
  });
  const chooser = useMutation({
    networkMode: "always",
    mutationFn: async ({
      action,
      known,
    }: {
      action: "select" | "open";
      known?: string;
    }) => {
      const folder = await (known === undefined
        ? chooseFolder()
        : selectFolder?.(known));
      if (folder === null || folder === undefined) {
        return;
      }
      if (action === "open") {
        setCreating(false);
        form.reset();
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
  const choose = (action: "select" | "open", known?: string) => {
    if (choiceInProgress.current) {
      return;
    }
    choiceInProgress.current = true;
    setChoosing(true);
    chooser.mutate({ action, known });
  };
  const blocked = [create.error, open.error].some(
    (error) => error instanceof ORPCError && error.code === "OWNERSHIP_BLOCKED"
  );
  const pending = create.isPending || open.isPending || choosing;
  const showStart =
    !creating &&
    !open.isPending &&
    !open.isError &&
    !chooser.isError &&
    !inspect.isPending;
  // Mutation resets can remount the launcher later than the next frame.
  useLayoutEffect(() => {
    if (returnFocus.current === null || pending || !showStart) {
      return;
    }
    const button = returnFocus.current === "create" ? createButton : openButton;
    if (button.current) {
      returnFocus.current = null;
      if (document.activeElement === document.body) {
        button.current.focus();
      }
    }
  }, [pending, showStart]);
  const reset = () => {
    setCreating(false);
    create.reset();
    open.reset();
    inspect.reset();
    chooser.reset();
    form.reset();
  };
  return {
    showStart,
    createButton,
    openButton,
    creating,
    create,
    open,
    chooser,
    inspect,
    form,
    pending,
    blocked,
    handleReset: reset,
    handleCancel: () => {
      returnFocus.current = creating ? "create" : "open";
      reset();
    },
    handleChooseFolder: choose,
    handleStartCreate: () => {
      // The shortcut also works inside the form it opens; keep what is typed.
      if (!creating) {
        reset();
        setCreating(true);
      }
    },
    handleOpenExisting: () => {
      create.reset();
      setCreating(false);
      open.mutate();
    },
    handleStartOpen: () => {
      choose("open");
    },
    handleOpenKnown: (folder: string) => {
      choose("open", folder);
    },
    /** The real path of a readable project, asked while another one is still
     * open. Only opening it decides who owns it. */
    findProject: async (folder: string) => {
      const selected = await selectFolder?.(folder);
      if (selected === null || selected === undefined) {
        return null;
      }
      const found = await projects.inspectFolder.call();
      return found.projectName === null ? null : found.folder;
    },
  };
}

type Launcher = ReturnType<typeof useProjectLauncher>;

/** A full path that wraps only after "/" instead of mid-word. */
function BreakablePath({ path }: { path: string }) {
  const parts = formatPath(path, Infinity).split("/");
  return parts.map((part, index) => (
    // oxlint-disable-next-line react/no-array-index-key -- Path segments can repeat; their order is the identity.
    <Fragment key={index}>
      {part}
      {index < parts.length - 1 && (
        <>
          /<wbr />
        </>
      )}
    </Fragment>
  ));
}

function ProjectIdentity({
  launcher,
  loading = false,
}: {
  launcher: Launcher;
  loading?: boolean;
}) {
  const selected = launcher.inspect.data;
  const name =
    selected?.projectName ??
    (launcher.creating
      ? launcher.form.state.values.name
      : "Selected project folder");
  return (
    <div className="project-folder-identity">
      <strong
        className={loading ? "block truncate" : undefined}
        title={loading ? name : undefined}
      >
        {name}
      </strong>
      <p
        className="font-mono"
        title={selected?.folder ?? launcher.form.state.values.folder}
      >
        <BreakablePath
          path={selected?.folder ?? launcher.form.state.values.folder}
        />
      </p>
    </div>
  );
}

function CreateProjectForm({ launcher }: { launcher: Launcher }) {
  const { create, open, chooser, inspect, form, pending } = launcher;
  const error = create.error ?? open.error ?? chooser.error;
  const exists =
    create.error instanceof ORPCError && create.error.code === "PROJECT_EXISTS";
  const nameInput = useRef<HTMLInputElement>(null);
  const folderButton = useRef<HTMLButtonElement>(null);
  const createButton = useRef<HTMLButtonElement>(null);
  /** The folder before the dialog opened, until the answer moved the focus. */
  const choosingFrom = useRef<string | null>(null);
  const handleChangeFolder = () => {
    choosingFrom.current = form.state.values.folder;
    launcher.handleChooseFolder("select");
  };
  // A chosen folder leaves one thing to do: name the project, or create it.
  useLayoutEffect(() => {
    if (pending || choosingFrom.current === null) {
      return;
    }
    const { name, folder } = form.state.values;
    const chosen = folder !== choosingFrom.current;
    choosingFrom.current = null;
    if (chosen && document.activeElement === folderButton.current) {
      (name.trim() === "" ? nameInput : createButton).current?.focus();
    }
  }, [form, pending]);
  const submit = async () => {
    // handleSubmit returns early while a blur error shows; mark every gap.
    await form.validateAllFields("submit");
    await form.handleSubmit();
    if (form.getFieldMeta("name")?.isValid === false) {
      nameInput.current?.focus();
    } else if (form.getFieldMeta("folder")?.isValid === false) {
      folderButton.current?.focus();
    }
  };
  return (
    <form
      className="contents"
      noValidate
      onSubmit={(event) => {
        event.preventDefault();
        if (!pending) {
          void submit();
        }
      }}
    >
      <h1>Create project</h1>
      <div className="space-y-4">
        <form.Field
          name="name"
          validators={{ onBlur: nameSchema, onSubmit: nameSchema }}
        >
          {(field) => {
            const invalid = !field.state.meta.isValid;
            return (
              <Field data-invalid={invalid || undefined}>
                <FieldLabel htmlFor={field.name}>Project name</FieldLabel>
                <Input
                  ref={nameInput}
                  id={field.name}
                  value={field.state.value}
                  onBlur={() => {
                    // A closing dialog takes the focus back for a moment.
                    if (
                      document.querySelector('[role="alertdialog"]') === null
                    ) {
                      field.handleBlur();
                    }
                  }}
                  onChange={(event) => {
                    field.handleChange(event.target.value);
                    // Once an error shows, clear it as soon as the name is valid.
                    if (invalid) {
                      void field.validate("blur");
                    }
                  }}
                  disabled={pending}
                  aria-invalid={invalid || undefined}
                  aria-describedby={invalid ? "project-name-error" : undefined}
                  autoFocus
                />
                <FieldError
                  id="project-name-error"
                  errors={field.state.meta.errors}
                />
              </Field>
            );
          }}
        </form.Field>
        <form.Field name="folder" validators={{ onSubmit: folderSchema }}>
          {(field) => {
            const invalid = !field.state.meta.isValid;
            return (
              <div className="space-y-1.5">
                <div className="text-label flex justify-between gap-2">
                  <strong id="project-folder-label">Project folder</strong>
                  <span className="text-workbench-muted-text">
                    {field.state.value ? "Selected folder" : ""}
                  </span>
                </div>
                <div className="flex gap-2">
                  <output
                    className="project-folder-path"
                    aria-labelledby="project-folder-label"
                    data-invalid={invalid || undefined}
                  >
                    <FolderIcon
                      size={16}
                      className="text-workbench-link shrink-0"
                    />
                    <span title={field.state.value}>
                      {field.state.value
                        ? formatPath(field.state.value, 38)
                        : "No folder selected"}
                    </span>
                  </output>
                  <Button
                    ref={folderButton}
                    type="button"
                    variant="secondary"
                    disabled={pending}
                    focusableWhenDisabled
                    onClick={handleChangeFolder}
                    aria-invalid={invalid || undefined}
                    aria-describedby={
                      invalid ? "project-folder-error" : undefined
                    }
                  >
                    {field.state.value ? "Change…" : "Choose folder"}
                  </Button>
                </div>
                <FieldError
                  id="project-folder-error"
                  errors={field.state.meta.errors}
                />
              </div>
            );
          }}
        </form.Field>
      </div>
      <div className="project-folder-summary">
        <p>
          <CheckIcon className="text-workbench-success" size={17} />
          <strong>{keepsSummary(inspect.data?.existingEntries)}</strong>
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
      {exists && (
        <Button
          variant="secondary"
          onClick={launcher.handleOpenExisting}
          disabled={pending}
        >
          Open project…
        </Button>
      )}
      <div className="project-form-actions">
        <p className="text-caption text-workbench-muted-text mr-auto">
          Stored locally · Works offline
        </p>
        <Button
          type="button"
          variant="secondary"
          onClick={launcher.handleCancel}
          disabled={pending}
        >
          Cancel
        </Button>
        <Button ref={createButton} type="submit" disabled={pending || exists}>
          Create project
        </Button>
      </div>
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
          <strong>Another GameArtCraft window owns this folder.</strong>
          <p>Close the project in that window, then retry here.</p>
        </div>
        <div className="project-form-actions">
          <Button
            variant="secondary"
            onClick={launcher.handleCancel}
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
        <ProjectIdentity launcher={launcher} loading />
        {!creating && (
          <p
            className="text-workbench-success flex min-h-6 items-center gap-2"
            style={{
              visibility:
                typeof inspect.data?.projectName === "string"
                  ? "visible"
                  : "hidden",
            }}
          >
            <CheckIcon size={16} /> Project manifest found
          </p>
        )}
        <output className="text-workbench-data flex items-center gap-2">
          <Spinner />
          {inspect.isPending
            ? "Reading project folder…"
            : "Checking write ownership…"}
        </output>
        <p className="text-workbench-muted-text text-data min-h-10">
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
  // A folder without a usable manifest will not open on retry.
  const retryable =
    open.isError &&
    !(
      open.error instanceof ORPCError &&
      unrecoverableOpen.has(String(open.error.code))
    );
  return (
    <>
      <h1>Couldn’t open project</h1>
      <ProjectIdentity launcher={launcher} />
      <p role="alert" className="project-ownership-notice">
        {projectError(error, "Could not open the project. Try again.")}
      </p>
      <div className="project-form-actions">
        <Button
          variant="secondary"
          onClick={launcher.handleCancel}
          disabled={pending}
        >
          Cancel
        </Button>
        <Button
          variant={retryable ? "secondary" : "default"}
          onClick={handleChangeFolder}
          disabled={pending}
        >
          Choose another folder…
        </Button>
        {retryable && (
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
  recent,
}: {
  launcher: Launcher;
  offline: boolean;
  recent?: ReactNode;
}) {
  const { showStart, pending } = launcher;
  if (showStart) {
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
              ref={launcher.createButton}
              onClick={launcher.handleStartCreate}
              disabled={pending}
            >
              <FolderPlusIcon />
              Create project
            </Button>
            <Button
              className="text-subhead h-[52px] flex-1"
              variant="secondary"
              ref={launcher.openButton}
              onClick={launcher.handleStartOpen}
              disabled={pending}
            >
              <FolderOpenIcon />
              Open project…
            </Button>
          </div>
          {recent}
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
