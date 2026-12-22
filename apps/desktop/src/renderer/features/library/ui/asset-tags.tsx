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
import { CircleSlashIcon, XIcon } from "lucide-react";
import { useRef, useState } from "react";
import type { RefObject } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";

const emptyTags: string[] = [];
const tagsSchema = saveAssetTagsInputSchema.shape.tags;

// The core treats tags that differ only in case as one tag.
function hasTag(tags: string[], tag: string) {
  return tags.some((saved) => saved.toLowerCase() === tag.toLowerCase());
}

function saveLabel(saving: boolean, failed: boolean) {
  if (saving) {
    return "Saving tags…";
  }
  return failed ? "Retry save" : "Save tags";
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
      // A pending draft joins the list, so a failed save keeps it visible.
      if (next !== value.tags) {
        form.setFieldValue("tags", next);
        form.setFieldValue("draft", "");
      }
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
  const failed = error !== null && error !== undefined;
  return (
    <form
      className="flex flex-col gap-3"
      onSubmit={(event) => {
        event.preventDefault();
        void form.handleSubmit();
      }}
    >
      <div className="library-tag-draft-list">
        {values.tags.map((tag, index) => (
          <Badge
            className="library-tag-token max-w-full gap-1"
            key={tag}
            variant="outline"
          >
            <span className="truncate">{tag}</span>
            <Button
              type="button"
              size={null}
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
      {!failed && (
        <div className="flex">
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
        </div>
      )}
      {!failed && (
        <p className="library-tag-hint">Enter to add · Esc to close</p>
      )}
      {atLimit && (
        <p className="text-caption">Maximum {MAX_ASSET_TAGS} tags per Asset.</p>
      )}
      {failed && (
        <div className="library-tag-error" role="alert">
          <CircleSlashIcon aria-hidden="true" />
          <div>
            <strong>Tags could not be saved</strong>
            <p>
              {message ?? "Could not save tags. Try again."} The original tags
              are unchanged; your edits are retained.
            </p>
            {typeof code === "string" && <code>{code}</code>}
          </div>
        </div>
      )}
      <div className="flex justify-end gap-2">
        <Button
          type="button"
          variant="secondary"
          size="compact"
          disabled={saving}
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button
          type="submit"
          size="compact"
          disabled={saving || (draft.length > 0 && !validTag)}
        >
          {saveLabel(saving, failed)}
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
  tagOptions,
  inline = false,
  subtitle,
}: {
  catalog: CoreQueryUtils["library"];
  projectId: string;
  assetId: string;
  tags?: string[] | null;
  tagOptions?: readonly string[];
  inline?: boolean;
  /** Names the Asset whose Revisions share these tags. */
  subtitle?: string;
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
    const message = "Tags unavailable. Check the project files.";
    if (inline) {
      return (
        <output className="library-tags-unavailable" title={message}>
          {message}
        </output>
      );
    }
    return (
      <section aria-label="Asset tags" className="library-inspector-tags">
        <h3 className="library-inspector-heading">Tags</h3>
        <output className="library-inspector-note">{message}</output>
      </section>
    );
  }
  return (
    <section
      aria-label="Asset tags"
      className={inline ? "library-inline-tags" : "library-inspector-tags"}
    >
      {!inline && <h3 className="library-inspector-heading">Tags</h3>}
      <div className="library-tag-row">
        {tags.map((tag) => {
          const label =
            tagOptions?.find(
              (option) => option.toLowerCase() === tag.toLowerCase()
            ) ?? tag;
          return (
            <span key={tag} className="library-tag-chip" title={label}>
              <span className="truncate">{label}</span>
            </span>
          );
        })}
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
          {/* The name starts with the visible label for speech input. */}
          <PopoverTrigger
            render={
              <Button
                type="button"
                variant="ghost"
                size={null}
                className="library-tag-add"
              />
            }
          >
            + Tag<span className="sr-only"> · Edit tags</span>
          </PopoverTrigger>
          <PopoverContent
            className="library-tag-popover"
            align="start"
            initialFocus={inputRef}
          >
            <PopoverTitle>Edit Asset tags</PopoverTitle>
            {subtitle !== undefined && (
              <p className="library-tag-subtitle">{subtitle}</p>
            )}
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
    </section>
  );
}
