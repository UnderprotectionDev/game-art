import {
  MAX_ASSET_TAG_LENGTH,
  MAX_ASSET_TAGS,
  saveAssetTagsInputSchema,
} from "@gameartcraft/contracts";
import { Badge } from "@gameartcraft/ui/components/badge";
import { Button } from "@gameartcraft/ui/components/button";
import { Input } from "@gameartcraft/ui/components/input";
import { XIcon } from "lucide-react";
import type { Ref } from "react";

const tagsSchema = saveAssetTagsInputSchema.shape.tags;

export interface TagDraft {
  tags: string[];
  /** The text still in the input; it counts as a tag when saving. */
  draft: string;
}

/** The tags with the pending draft added, or undefined when it is invalid. */
export function tagsWithDraft({ tags, draft }: TagDraft) {
  const pending = draft.trim();
  // The core treats tags that differ only in case as one tag.
  const saved = tags.some((tag) => tag.toLowerCase() === pending.toLowerCase());
  return tagsSchema.safeParse(
    pending === "" || saved ? tags : [...tags, pending]
  ).data;
}

/** Removable tags and the input that adds one with Enter. */
export function AssetTagInput({
  value,
  onChange,
  disabled,
  inputRef,
  id,
  describedBy,
  hideInput = false,
  submitWhenEmpty = false,
}: {
  value: TagDraft;
  onChange: (value: TagDraft) => void;
  disabled: boolean;
  inputRef?: Ref<HTMLInputElement>;
  /** Set when a visible label names the input. */
  id?: string;
  describedBy?: string;
  hideInput?: boolean;
  /** Enter without a draft submits the surrounding form. */
  submitWhenEmpty?: boolean;
}) {
  const { tags, draft } = value;
  const next = tagsWithDraft(value);
  const atLimit = tags.length >= MAX_ASSET_TAGS;
  return (
    <>
      <div className="library-tag-draft-list">
        {tags.map((tag) => (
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
              disabled={disabled}
              onClick={() => {
                onChange({ tags: tags.filter((kept) => kept !== tag), draft });
              }}
            >
              <XIcon />
            </Button>
          </Badge>
        ))}
      </div>
      {!hideInput && (
        <div className="flex">
          <Input
            id={id}
            aria-label={id === undefined ? "New tag" : undefined}
            aria-describedby={describedBy}
            aria-invalid={next === undefined}
            ref={inputRef}
            placeholder="New tag"
            autoComplete="off"
            maxLength={MAX_ASSET_TAG_LENGTH}
            value={draft}
            disabled={disabled || atLimit}
            onChange={(event) => {
              onChange({ tags, draft: event.target.value });
            }}
            onKeyDown={(event) => {
              if (event.key !== "Enter") {
                return;
              }
              const held = event.repeat || event.nativeEvent.isComposing;
              if (submitWhenEmpty && !held && draft.trim() === "") {
                return;
              }
              event.preventDefault();
              if (!held && next !== undefined) {
                onChange({ tags: next, draft: "" });
              }
            }}
          />
        </div>
      )}
    </>
  );
}

// Temporary: measures the short macOS CI scope.
