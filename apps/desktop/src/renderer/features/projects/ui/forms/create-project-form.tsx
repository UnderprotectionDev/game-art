import {
  createProjectInputSchema,
  projectErrorSchema,
  projectErrors,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Field, FieldLabel } from "@gameartcraft/ui/components/field";
import { Input } from "@gameartcraft/ui/components/input";
import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useMutation } from "@tanstack/react-query";
import { z } from "zod";

import type { ProjectsQueryUtils } from "../use-set-current-project";
import { useSetCurrentProject } from "../use-set-current-project";

interface Props {
  projects: ProjectsQueryUtils;
  chooseFolder: () => Promise<string | null>;
}

const createProjectFormSchema = z.object({
  name: createProjectInputSchema.shape.name,
  folder: z.string().min(1),
});

function isOwnershipBlocked(error: unknown) {
  return error instanceof ORPCError && error.code === "OWNERSHIP_BLOCKED";
}

function projectError(error: unknown, action: string) {
  const code = projectErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  if (!code.success) {
    return `Could not ${action} the project. Retry.`;
  }
  return projectErrors[code.data].message;
}

export function CreateProjectForm({ projects, chooseFolder }: Props) {
  const activate = useSetCurrentProject(projects);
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
  const form = useForm({
    defaultValues: { name: "", folder: "" },
    validators: {
      onMount: createProjectFormSchema,
      onChange: createProjectFormSchema,
    },
    onSubmit: ({ value }) => {
      open.reset();
      create.mutate({ name: value.name });
    },
  });
  const chooser = useMutation({
    networkMode: "always",
    mutationFn: async (action: "select" | "open") => ({
      action,
      folder: await chooseFolder(),
    }),
    onError: () => {
      form.setFieldValue("folder", "");
    },
    onSuccess: ({ action, folder }) => {
      if (folder !== null) {
        form.setFieldValue("folder", folder);
        create.reset();
        open.reset();
        if (action === "open") {
          open.mutate();
        }
      }
    },
  });
  const pending = create.isPending || open.isPending || chooser.isPending;
  const createBlocked = isOwnershipBlocked(create.error);
  const openBlocked = isOwnershipBlocked(open.error);
  const createLabel = createBlocked ? "Retry" : "Create Project";
  const openLabel = openBlocked ? "Retry" : "Open Project";
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (!pending) {
          void form.handleSubmit();
        }
      }}
    >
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
            />
          </Field>
        )}
      </form.Field>
      <form.Field name="folder">
        {(field) => (
          <div className="flex flex-col gap-2">
            <p className="text-data">Project folder</p>
            <p className="text-caption text-workbench-muted-text font-mono break-all">
              {field.state.value || "No folder selected"}
            </p>
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => {
                chooser.mutate("select");
              }}
            >
              {createBlocked || openBlocked
                ? "Choose another folder"
                : "Choose folder"}
            </Button>
          </div>
        )}
      </form.Field>
      <p className="text-caption text-workbench-muted-text">
        Each project has its own folder. Choose or create a dedicated folder for
        a new project; existing files are preserved. To open a project, select
        the folder containing gameartcraft.json.
      </p>
      {chooser.isError && (
        <p role="alert">Could not select a folder. Try again.</p>
      )}
      {create.isError && (
        <p role="alert">{projectError(create.error, "create")}</p>
      )}
      {open.isError && <p role="alert">{projectError(open.error, "open")}</p>}
      <form.Subscribe
        selector={(state) => [state.values.folder, state.canSubmit] as const}
      >
        {([folder, canSubmit]) => (
          <div className="flex flex-wrap gap-2">
            <Button type="submit" disabled={pending || !canSubmit}>
              {create.isPending ? "Creating project…" : createLabel}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => {
                if (folder) {
                  create.reset();
                  open.mutate();
                } else {
                  chooser.mutate("open");
                }
              }}
            >
              {open.isPending ? "Opening and checking ownership…" : openLabel}
            </Button>
          </div>
        )}
      </form.Subscribe>
    </form>
  );
}
