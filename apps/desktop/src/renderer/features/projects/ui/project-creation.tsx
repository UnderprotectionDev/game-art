import {
  createProjectInputSchema,
  projectErrorSchema,
  projectErrors,
} from "@gameartcraft/contracts";
import type { projectSchema } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Card, CardContent } from "@gameartcraft/ui/components/card";
import { Field, FieldLabel } from "@gameartcraft/ui/components/field";
import { Input } from "@gameartcraft/ui/components/input";
import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";

interface Props {
  projects: CoreQueryUtils["projects"];
  chooseFolder: () => Promise<string | null>;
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

function CreateProjectForm({ projects, chooseFolder }: Props) {
  const queryClient = useQueryClient();
  const { queryKey } = projects.current.queryOptions();
  const activate = async (project: ReturnType<typeof projectSchema.parse>) => {
    await queryClient.cancelQueries({ queryKey });
    queryClient.setQueryData(queryKey, project);
  };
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
    onSubmit: ({ value }) => {
      const input = createProjectInputSchema.safeParse({ name: value.name });
      if (input.success && value.folder) {
        open.reset();
        create.mutate(input.data);
      }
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
  const createBlocked =
    create.error instanceof ORPCError &&
    create.error.code === "OWNERSHIP_BLOCKED";
  const openBlocked =
    open.error instanceof ORPCError && open.error.code === "OWNERSHIP_BLOCKED";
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
      <form.Subscribe selector={(state) => state.values}>
        {(values) => (
          <div className="flex flex-wrap gap-2">
            <Button
              type="submit"
              disabled={
                pending ||
                !values.folder ||
                !createProjectInputSchema.safeParse({ name: values.name })
                  .success
              }
            >
              {create.isPending ? "Creating project…" : createLabel}
            </Button>
            <Button
              type="button"
              variant="secondary"
              disabled={pending}
              onClick={() => {
                if (values.folder) {
                  create.reset();
                  open.mutate();
                } else {
                  chooser.mutate("open");
                }
              }}
            >
              {open.isPending ? "Opening project…" : openLabel}
            </Button>
          </div>
        )}
      </form.Subscribe>
    </form>
  );
}

function OpenProject({
  projects,
  project,
}: Pick<Props, "projects"> & {
  project: ReturnType<typeof projectSchema.parse>;
}) {
  const queryClient = useQueryClient();
  const close = useMutation(
    projects.close.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        const { queryKey } = projects.current.queryOptions();
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData(queryKey, null);
      },
    })
  );
  const count = project.savedResults.length;
  return (
    <div className="flex flex-col gap-2">
      <output>Project open</output>
      <p>{project.name}</p>
      <p className="text-caption text-workbench-muted-text font-mono break-all">
        {project.folder}
      </p>
      <p>
        {count} saved {count === 1 ? "result" : "results"} recovered
      </p>
      {close.isError && <p role="alert">Could not close the project. Retry.</p>}
      <Button
        variant="secondary"
        disabled={close.isPending}
        onClick={() => {
          close.mutate();
        }}
      >
        {close.isPending ? "Closing project…" : "Close Project"}
      </Button>
    </div>
  );
}

export function ProjectCreation(props: Props) {
  const current = useQuery(
    props.projects.current.queryOptions({ retry: false, networkMode: "always" })
  );
  return (
    <Card className="mb-3">
      <CardContent className="flex flex-col gap-3">
        <h2 className="text-subhead font-semibold">Project</h2>
        {current.isPending && <output>Checking project…</output>}
        {current.isError && (
          <p role="alert">
            Project state unavailable.{" "}
            <Button
              onClick={() => {
                void current.refetch();
              }}
            >
              Retry
            </Button>
          </p>
        )}
        {current.isSuccess &&
          (current.data ? (
            <OpenProject project={current.data} projects={props.projects} />
          ) : (
            <CreateProjectForm {...props} />
          ))}
      </CardContent>
    </Card>
  );
}
