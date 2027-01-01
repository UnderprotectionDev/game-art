import { trimUnicodeWhitespace } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@gameartcraft/ui/components/dialog";
import { useForm, useSelector } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useRef } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { AssetNameField } from "../../candidates/ui/asset-name-field";
import { nameProblem } from "./asset-name";
import { noteErrorMessage } from "./set-aside";

export interface RenameTarget {
  assetId: string;
  name: string;
}

function RenameForm({
  target,
  saving,
  error,
  onSave,
}: {
  target: RenameTarget;
  saving: boolean;
  error: unknown;
  onSave: (name: string) => void;
}) {
  const input = useRef<HTMLInputElement>(null);
  const form = useForm({
    defaultValues: { name: target.name },
    onSubmitInvalid: () => {
      input.current?.focus();
    },
    onSubmit: ({ value }) => {
      onSave(trimUnicodeWhitespace(value.name));
    },
  });
  const name = useSelector(form.store, (state) => state.values.name);
  const problem = nameProblem(name);
  const unchanged = trimUnicodeWhitespace(name) === target.name;
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (problem === null && !unchanged) {
          void form.handleSubmit();
        }
      }}
    >
      <AssetNameField
        value={name}
        inputRef={input}
        disabled={saving}
        error={problem ?? undefined}
        onChange={(next) => {
          form.setFieldValue("name", next);
        }}
      />
      {error !== null && error !== undefined && (
        <p role="alert" className="text-label">
          {noteErrorMessage(error)}
        </p>
      )}
      <DialogFooter>
        <DialogClose
          render={
            <Button type="button" variant="secondary" disabled={saving} />
          }
        >
          Cancel
        </DialogClose>
        <Button
          type="submit"
          disabled={saving || problem !== null || unchanged}
        >
          {saving ? "Renaming…" : "Rename"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** One dialog for every place that renames an Asset. */
export function RenameAssetDialog({
  orpc,
  projectId,
  target,
  onClose,
}: {
  orpc: Pick<CoreQueryUtils, "libraryNotes" | "library" | "projects" | "clips">;
  projectId: string;
  target: RenameTarget | undefined;
  onClose: () => void;
}) {
  const queries = useQueryClient();
  const rename = useMutation(
    orpc.libraryNotes.renameAsset.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        // Every list that shows the name reads one of these.
        await Promise.all([
          queries.invalidateQueries({ queryKey: orpc.library.list.key() }),
          queries.invalidateQueries({ queryKey: orpc.clips.key() }),
          queries.invalidateQueries({
            queryKey: orpc.projects.current.queryOptions().queryKey,
          }),
        ]);
      },
    })
  );
  const close = () => {
    rename.reset();
    onClose();
  };
  return (
    <Dialog
      open={target !== undefined}
      onOpenChange={(open) => {
        if (!open && !rename.isPending) {
          close();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Rename Asset</DialogTitle>
          <DialogDescription>
            All Revisions share this name. Exported files keep theirs.
          </DialogDescription>
        </DialogHeader>
        {target && (
          <RenameForm
            key={target.assetId}
            target={target}
            saving={rename.isPending}
            error={rename.error}
            onSave={(name) => {
              rename.mutate(
                { projectId, assetId: target.assetId, name },
                { onSuccess: close }
              );
            }}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}
