import {
  createProjectInputSchema,
  projectErrorSchema,
  projectErrors,
} from "@gameartcraft/contracts";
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

function creationError(error: unknown) {
  const code = projectErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  if (!code.success) {
    return "Could not create the project. Retry.";
  }
  return projectErrors[code.data].message;
}

function CreateProjectForm({ projects, chooseFolder }: Props) {
  const queryClient = useQueryClient();
  const create = useMutation(
    projects.create.mutationOptions({
      networkMode: "always",
      onSuccess: async (project) => {
        const { queryKey } = projects.current.queryOptions();
        await queryClient.cancelQueries({ queryKey });
        queryClient.setQueryData(queryKey, project);
      },
    })
  );
  const form = useForm({
    defaultValues: { name: "", folder: "" },
    onSubmit: ({ value }) => {
      const input = createProjectInputSchema.safeParse({ name: value.name });
      if (input.success && value.folder) {
        create.mutate(input.data);
      }
    },
  });
  const chooser = useMutation({
    networkMode: "always",
    mutationFn: chooseFolder,
    onError: () => {
      form.setFieldValue("folder", "");
    },
    onSuccess: (folder) => {
      if (folder !== null) {
        form.setFieldValue("folder", folder);
        create.reset();
      }
    },
  });
  const pending = create.isPending || chooser.isPending;
  const ownershipBlocked =
    create.error instanceof ORPCError &&
    create.error.code === "OWNERSHIP_BLOCKED";
  const submitLabel = ownershipBlocked ? "Retry" : "Create Project";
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
                chooser.mutate();
              }}
            >
              {ownershipBlocked ? "Choose another folder" : "Choose folder"}
            </Button>
          </div>
        )}
      </form.Field>
      <p className="text-caption text-workbench-muted-text">
        Existing files in the selected folder will be preserved.
      </p>
      {chooser.isError && (
        <p role="alert">Could not select a folder. Try again.</p>
      )}
      {create.isError && <p role="alert">{creationError(create.error)}</p>}
      <form.Subscribe selector={(state) => state.values}>
        {(values) => (
          <Button
            type="submit"
            disabled={
              pending ||
              !values.folder ||
              !createProjectInputSchema.safeParse({ name: values.name }).success
            }
          >
            {create.isPending ? "Creating project…" : submitLabel}
          </Button>
        )}
      </form.Subscribe>
    </form>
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
            <div className="flex flex-col gap-2">
              <output>Project created</output>
              <p>{current.data.name}</p>
              <p className="text-caption text-workbench-muted-text font-mono break-all">
                {current.data.folder}
              </p>
            </div>
          ) : (
            <CreateProjectForm {...props} />
          ))}
      </CardContent>
    </Card>
  );
}
