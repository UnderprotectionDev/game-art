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

import { AssetNameField } from "../../../candidates/ui/asset-name-field";
import { nameProblem } from "../../../library/ui/asset-name";

interface Request {
  name: string;
  /** What gets saved, faults included. */
  summary: string;
}

function NameForm({
  request,
  saving,
  error,
  duplicateOf,
  onApprove,
}: {
  request: Request;
  saving: boolean;
  error?: string;
  duplicateOf: (name: string) => string | undefined;
  onApprove: (name: string) => void;
}) {
  const form = useForm({
    defaultValues: { name: request.name },
    onSubmit: ({ value }) => {
      onApprove(trimUnicodeWhitespace(value.name));
    },
  });
  const name = useSelector(form.store, ({ values }) => values.name);
  const problem = nameProblem(name);
  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(event) => {
        event.preventDefault();
        if (problem === null && !saving) {
          void form.handleSubmit();
        }
      }}
    >
      <AssetNameField
        value={name}
        disabled={saving}
        error={problem ?? undefined}
        duplicateOf={duplicateOf(trimUnicodeWhitespace(name))}
        onChange={(next) => {
          form.setFieldValue("name", next);
        }}
      />
      {error !== undefined && (
        <p role="alert" className="text-label">
          {error}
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
        <Button type="submit" disabled={saving || problem !== null}>
          {saving ? "Approving…" : "Approve new Asset"}
        </Button>
      </DialogFooter>
    </form>
  );
}

/** Asks for the name of a tileset when it first becomes an Asset. */
export function ApproveTileset({
  request,
  onClose,
  ...props
}: Omit<Parameters<typeof NameForm>[0], "request"> & {
  request: Request | undefined;
  onClose: () => void;
}) {
  return (
    <Dialog
      open={request !== undefined}
      onOpenChange={(open) => {
        if (!open && !props.saving) {
          onClose();
        }
      }}
    >
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Name the new Asset</DialogTitle>
          <DialogDescription>{request?.summary}</DialogDescription>
        </DialogHeader>
        {request && <NameForm request={request} {...props} />}
      </DialogContent>
    </Dialog>
  );
}
