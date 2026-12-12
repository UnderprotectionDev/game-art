import {
  MAX_ASSET_TAG_LENGTH,
  MAX_ASSET_TAGS,
  saveAssetTagsErrors,
  saveAssetTagsInputSchema,
} from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import { Button } from "@gameartcraft/ui/components/button";
import { Input } from "@gameartcraft/ui/components/input";
import {
  Popover,
  PopoverContent,
  PopoverTitle,
  PopoverTrigger,
} from "@gameartcraft/ui/components/popover";
import { ORPCError } from "@orpc/client";
import { useForm, useSelector } from "@tanstack/react-form";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { XIcon } from "lucide-react";
import { useRef, useState } from "react";
import type { RefObject } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";

const emptyTags: string[] = [];
const tagsSchema = saveAssetTagsInputSchema.shape.tags;

// The core treats tags that differ only in case as one tag.
function hasTag(tags: string[], tag: string) {
  return tags.some((saved) => saved.toLowerCase() === tag.toLowerCase());
}

export function AssetTagList({ tags }: { tags?: string[] | null }) {
  return tags && tags.length > 0 ? (
    <span className="flex flex-wrap gap-1">
      {tags.map((tag) => (
        <Badge className="max-w-full truncate" key={tag} variant="outline">
          {tag}
        </Badge>
      ))}
    </span>
  ) : null;
}

function AssetTagForm({
  tags,
  inputRef,
  saving,
  error,
  onSave,
  onCancel,
}: {
  tags: string[];
  inputRef: RefObject<HTMLInputElement | null>;
  saving: boolean;
  error: unknown;
  onSave: (tags: string[]) => Promise<void>;
  onCancel: () => void;
}) {
  const form = useForm({
    defaultValues: { tags, draft: "" },
    onSubmit: async ({ value }) => {
      const pending = value.draft.trim();
      const next =
        pending && !hasTag(value.tags, pending)
          ? [...value.tags, pending]
          : value.tags;
      const validated = tagsSchema.safeParse(next);
      if (validated.success) {
        await onSave(validated.data);
      }
    },
  });
  const values = useSelector(form.store, (state) => state.values);
  const draft = values.draft.trim();
  const atLimit = values.tags.length >= MAX_ASSET_TAGS;
  const validTag = tagsSchema.element.safeParse(draft).success;
  const add = () => {
    if (saving || atLimit || !validTag) {
      return;
    }
    if (!hasTag(values.tags, draft)) {
      form.pushFieldValue("tags", draft);
    }
    form.setFieldValue("draft", "");
    inputRef.current?.focus();
  };
  const code: unknown = error instanceof ORPCError ? error.code : undefined;
  const message = Object.entries(saveAssetTagsErrors).find(
    ([key]) => key === code
  )?.[1].message;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      {values.tags.length > 0 && (
        <div className="flex flex-wrap gap-1">
          {values.tags.map((tag, index) => (
            <Badge className="max-w-full gap-1" key={tag} variant="outline">
              <span className="truncate">{tag}</span>
              <Button
                type="button"
                size="icon-sm"
                variant="ghost"
                aria-label={`Remove tag ${tag}`}
                disabled={saving}
                onClick={() => {
                  void form.removeFieldValue("tags", index);
                }}
              >
                <XIcon />
              </Button>
            </Badge>
          ))}
        </div>
      )}
      <div className="flex gap-2">
        <Input
          aria-label="New tag"
          aria-invalid={draft.length > 0 && !validTag}
          ref={inputRef}
          placeholder="New tag"
          maxLength={MAX_ASSET_TAG_LENGTH}
          value={values.draft}
          disabled={saving || atLimit}
          onChange={(event) => {
            form.setFieldValue("draft", event.target.value);
          }}
          onKeyDown={(event) => {
            if (event.key === "Enter") {
              event.preventDefault();
              if (!event.nativeEvent.isComposing) {
                add();
              }
            }
          }}
        />
        <Button
          type="button"
          variant="secondary"
          disabled={saving || atLimit || !validTag}
          onClick={add}
        >
          Add
        </Button>
      </div>
      {atLimit && (
        <p className="text-caption">Maximum {MAX_ASSET_TAGS} tags per Asset.</p>
      )}
      {error !== null && error !== undefined && (
        <p role="alert">{message ?? "Could not save tags. Try again."}</p>
      )}
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="ghost"
          disabled={saving}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          disabled={saving || (draft.length > 0 && !validTag)}
        >
          {saving ? "Saving tags…" : "Save tags"}
        </Button>
      </div>
    </form>
  );
}

export function AssetTagEditor({
  catalog,
  projectId,
  assetId,
  tags = emptyTags,
}: {
  catalog: CoreQueryUtils["library"];
  projectId: string;
  assetId: string;
  tags?: string[] | null;
}) {
  const [open, setOpen] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const queries = useQueryClient();
  const save = useMutation(
    catalog.saveAssetTags.mutationOptions({
      networkMode: "always",
      onSuccess: async () => {
        await queries.invalidateQueries({
          queryKey: catalog.list.queryKey({ input: { projectId } }),
        });
      },
    })
  );
  if (tags === null) {
    return <output>Tags unavailable. Check the project files.</output>;
  }
  return (
    <section aria-label="Asset tags" className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-label font-medium">Tags</h3>
        <Popover
          open={open}
          onOpenChange={(next, event) => {
            if (save.isPending) {
              event.cancel();
              return;
            }
            if (next) {
              save.reset();
            }
            setOpen(next);
          }}
        >
          <PopoverTrigger
            render={<Button type="button" variant="secondary" size="sm" />}
          >
            Edit tags
          </PopoverTrigger>
          <PopoverContent initialFocus={inputRef}>
            <PopoverTitle>Edit tags</PopoverTitle>
            {open && (
              <AssetTagForm
                tags={tags}
                inputRef={inputRef}
                saving={save.isPending}
                error={save.error}
                onCancel={() => {
                  setOpen(false);
                }}
                onSave={async (next) => {
                  try {
                    await save.mutateAsync({ projectId, assetId, tags: next });
                    setOpen(false);
                  } catch {
                    // The mutation exposes the error while the form keeps the draft.
                  }
                }}
              />
            )}
          </PopoverContent>
        </Popover>
      </div>
      <AssetTagList tags={tags} />
    </section>
  );
}
