import {
  REFERENCE_SET_NAME_MAX_LENGTH,
  referenceErrors,
  saveReferenceSetInputSchema,
} from "@gameartcraft/contracts";
import type { ReferenceSet } from "@gameartcraft/contracts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@gameartcraft/ui/components/alert-dialog";
import { Button } from "@gameartcraft/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@gameartcraft/ui/components/dropdown-menu";
import { Input } from "@gameartcraft/ui/components/input";
import { useForm } from "@tanstack/react-form";
import { EllipsisIcon, FileWarningIcon, PlusIcon } from "lucide-react";
import { useRef, useState } from "react";

import { shortId } from "../../../editor/ui/workspace/editor-env";
import { referenceErrorMessage } from "../reference-sets";
import type { ReferenceSetsModel } from "../reference-sets";

const nameSchema = saveReferenceSetInputSchema.shape.name;

function SetNameForm({
  label,
  action,
  initial = "",
  saving,
  error,
  onSave,
  onCancel,
}: {
  label: string;
  action: string;
  initial?: string;
  saving: boolean;
  error: Error | null;
  onSave: (name: string) => void;
  onCancel: () => void;
}) {
  const form = useForm({
    defaultValues: { name: initial },
    onSubmit: ({ value }) => {
      const name = nameSchema.parse(value.name);
      if (name === initial) {
        onCancel();
      } else {
        onSave(name);
      }
    },
  });
  return (
    <form
      className="flex flex-col gap-2 py-0.5"
      onSubmit={(event) => {
        event.preventDefault();
        if (!saving) {
          void form.handleSubmit();
        }
      }}
    >
      <form.Field
        name="name"
        validators={{
          onSubmit: ({ value }) =>
            nameSchema.safeParse(value).success
              ? undefined
              : referenceErrors.INVALID_NAME.message,
        }}
      >
        {(field) => {
          const problem =
            field.state.meta.errors[0] ??
            (error === null ? undefined : referenceErrorMessage(error));
          return (
            <>
              <Input
                // oxlint-disable-next-line jsx-a11y/no-autofocus -- The field replaces the control the user just used.
                autoFocus
                size="compact"
                aria-label={label}
                aria-invalid={problem !== undefined || undefined}
                placeholder="Set name"
                maxLength={REFERENCE_SET_NAME_MAX_LENGTH}
                value={field.state.value}
                readOnly={saving}
                onFocus={(event) => {
                  event.target.select();
                }}
                onChange={(event) => {
                  field.handleChange(event.target.value);
                }}
                onKeyDown={(event) => {
                  if (event.key === "Escape" && !saving) {
                    event.preventDefault();
                    event.stopPropagation();
                    onCancel();
                  }
                }}
              />
              {problem !== undefined && (
                <p
                  role="alert"
                  className="text-caption text-workbench-danger-soft leading-4"
                >
                  {problem}
                </p>
              )}
            </>
          );
        }}
      </form.Field>
      <div className="flex gap-2">
        <Button type="submit" size="sm" disabled={saving} focusableWhenDisabled>
          {saving ? "Saving…" : action}
        </Button>
        <Button
          type="button"
          size="sm"
          variant="secondary"
          disabled={saving}
          onClick={onCancel}
        >
          Cancel
        </Button>
      </div>
    </form>
  );
}

function SetRow({
  set,
  open,
  onOpen,
  onRename,
  onDelete,
}: {
  set: ReferenceSet;
  open: boolean;
  onOpen: () => void;
  onRename: () => void;
  onDelete: () => void;
}) {
  return (
    <li className="group/set relative flex">
      <Button
        id={`reference-set-${set.id}`}
        variant="ghost"
        size={null}
        className="library-nav-row w-full"
        title={set.name}
        aria-pressed={open}
        onClick={onOpen}
      >
        <span>{set.name}</span>{" "}
        <small className="group-focus-within/set:opacity-0 group-hover/set:opacity-0 group-has-data-popup-open/set:opacity-0">
          {set.items.length}
        </small>
      </Button>
      <DropdownMenu>
        <DropdownMenuTrigger
          render={
            <Button
              variant="ghost"
              size={null}
              className="text-workbench-muted-text rounded-control absolute top-[5px] right-[3px] size-6 opacity-0 group-focus-within/set:opacity-100 group-hover/set:opacity-100 data-popup-open:opacity-100"
              aria-label={`Actions for ${set.name}`}
            />
          }
        >
          <EllipsisIcon className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-40">
          <DropdownMenuItem onClick={onRename}>Rename…</DropdownMenuItem>
          <DropdownMenuItem variant="destructive" onClick={onDelete}>
            Delete…
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
    </li>
  );
}

function picturesStay(count: number) {
  if (count === 0) {
    return "It holds no images.";
  }
  return count === 1
    ? "Its image stays in your project."
    : `Its ${count} images stay in your project.`;
}

function DeleteSetDialog({
  set,
  projectId,
  remove,
  onClose,
  onDeleted,
}: {
  set: ReferenceSet | undefined;
  projectId: string;
  remove: ReferenceSetsModel["remove"];
  onClose: () => void;
  onDeleted: (setId: string) => void;
}) {
  const close = () => {
    remove.reset();
    onClose();
  };
  return (
    <AlertDialog
      open={set !== undefined}
      onOpenChange={(open) => {
        if (!open && !remove.isPending) {
          close();
        }
      }}
    >
      <AlertDialogContent>
        {set && (
          <>
            <AlertDialogHeader>
              <AlertDialogTitle>Delete {set.name}?</AlertDialogTitle>
              <AlertDialogDescription>
                {picturesStay(set.items.length)} Only the set and its purposes
                are deleted.
              </AlertDialogDescription>
            </AlertDialogHeader>
            {remove.isError && (
              <p
                role="alert"
                className="text-label text-workbench-danger-soft leading-[18px]"
              >
                {referenceErrorMessage(remove.error)}
              </p>
            )}
            <AlertDialogFooter>
              <AlertDialogCancel disabled={remove.isPending}>
                Cancel
              </AlertDialogCancel>
              <AlertDialogAction
                disabled={remove.isPending}
                focusableWhenDisabled
                onClick={() => {
                  remove.mutate(
                    { projectId, setId: set.id },
                    {
                      onSuccess: () => {
                        close();
                        onDeleted(set.id);
                      },
                    }
                  );
                }}
              >
                {remove.isPending ? "Deleting…" : "Delete set"}
              </AlertDialogAction>
            </AlertDialogFooter>
          </>
        )}
      </AlertDialogContent>
    </AlertDialog>
  );
}

function focusRow(setId: string) {
  requestAnimationFrame(() => {
    document.querySelector<HTMLElement>(`#reference-set-${setId}`)?.focus();
  });
}

/** The Library sidebar's list of Reference Sets. */
export function ReferenceSetSidebar({
  model,
  projectId,
  openId,
  onOpen,
  onDeleted,
}: {
  model: ReferenceSetsModel;
  projectId: string;
  openId: string | undefined;
  onOpen: (setId: string) => void;
  onDeleted: (setId: string) => void;
}) {
  const { list, sets, naming, create, rename } = model;
  const [form, setForm] = useState<"new" | { setId: string }>();
  const [deletingId, setDeletingId] = useState<string>();
  const newButton = useRef<HTMLButtonElement>(null);
  const closeForm = () => {
    setForm(undefined);
    naming.reset();
  };
  const showForm = (next: "new" | { setId: string }) => {
    naming.reset();
    setForm(next);
  };
  const renamingId = typeof form === "object" ? form.setId : undefined;
  return (
    <nav className="library-sidebar-group" aria-label="Reference Sets">
      <div className="library-sidebar-heading">
        <p>Reference Sets</p>
        <Button
          ref={newButton}
          variant="ghost"
          size={null}
          className="text-workbench-muted-text hover:text-workbench-text relative before:absolute before:-inset-2.5 disabled:bg-transparent data-disabled:bg-transparent"
          aria-label="New Reference Set"
          title="New Reference Set"
          disabled={sets === undefined}
          onClick={() => {
            showForm("new");
          }}
        >
          <PlusIcon className="size-[15px]" />
        </Button>
      </div>
      {form === "new" && (
        <SetNameForm
          label="New set name"
          action="Create"
          saving={naming.isPending}
          error={naming.error}
          onSave={(name) => {
            create(name, ({ id }) => {
              closeForm();
              onOpen(id);
              focusRow(id);
            });
          }}
          onCancel={() => {
            closeForm();
            newButton.current?.focus();
          }}
        />
      )}
      {list.isPending && (
        <output className="library-sidebar-note">Reading sets…</output>
      )}
      {list.isError && sets === undefined && (
        <div role="alert" className="library-sidebar-note">
          <p>{referenceErrors.READ_FAILED.message}</p>
          <Button
            size="sm"
            variant="secondary"
            className="mt-2"
            onClick={() => {
              void list.refetch();
            }}
          >
            Try again
          </Button>
        </div>
      )}
      {sets?.length === 0 &&
        list.data?.damaged.length === 0 &&
        form === undefined && (
          <p className="library-sidebar-note">
            Keep images you like and say what each one is for.
          </p>
        )}
      {sets !== undefined && sets.length > 0 && (
        <ul className="flex flex-col gap-0.5">
          {sets.map((set) =>
            set.id === renamingId ? (
              <li key={set.id}>
                <SetNameForm
                  label={`New name for ${set.name}`}
                  action="Rename"
                  initial={set.name}
                  saving={naming.isPending}
                  error={naming.error}
                  onSave={(name) => {
                    rename(set.id, name, () => {
                      closeForm();
                      focusRow(set.id);
                    });
                  }}
                  onCancel={() => {
                    closeForm();
                    focusRow(set.id);
                  }}
                />
              </li>
            ) : (
              <SetRow
                key={set.id}
                set={set}
                open={set.id === openId}
                onOpen={() => {
                  onOpen(set.id);
                }}
                onRename={() => {
                  showForm({ setId: set.id });
                }}
                onDelete={() => {
                  setDeletingId(set.id);
                }}
              />
            )
          )}
        </ul>
      )}
      {list.data !== undefined && list.data.damaged.length > 0 && (
        <ul aria-label="Damaged Reference Sets" className="flex flex-col gap-2">
          {list.data.damaged.map((id) => (
            <li key={id} className="library-sidebar-damaged" title={id}>
              <FileWarningIcon aria-hidden="true" />
              <div>
                <strong>Damaged set {shortId("S", id)}</strong>
                <p>Its file can’t be read. It stays unchanged.</p>
              </div>
            </li>
          ))}
        </ul>
      )}
      <DeleteSetDialog
        set={sets?.find(({ id }) => id === deletingId)}
        projectId={projectId}
        remove={model.remove}
        onClose={() => {
          setDeletingId(undefined);
        }}
        onDeleted={(setId) => {
          onDeleted(setId);
          requestAnimationFrame(() => {
            newButton.current?.focus();
          });
        }}
      />
    </nav>
  );
}
