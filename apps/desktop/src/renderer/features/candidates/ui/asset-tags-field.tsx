import { MAX_ASSET_TAG_LENGTH, MAX_ASSET_TAGS } from "@gameartcraft/contracts";
import { useId } from "react";
import type { ComponentProps } from "react";

import { AssetTagInput, tagsWithDraft } from "../../library/ui/asset-tag-input";

type AssetTagsFieldProps = Pick<
  ComponentProps<typeof AssetTagInput>,
  "value" | "onChange" | "disabled" | "inputRef"
>;

/** Optional tags saved in the same step as the new Asset. */
export function AssetTagsField(props: AssetTagsFieldProps) {
  const id = useId();
  const noteId = `${id}-note`;
  const invalid = tagsWithDraft(props.value) === undefined;
  let note = "Optional. Press Enter to add a tag.";
  if (invalid) {
    note = `Use at most ${MAX_ASSET_TAG_LENGTH} characters without control characters.`;
  } else if (props.value.tags.length >= MAX_ASSET_TAGS) {
    note = `Maximum ${MAX_ASSET_TAGS} tags per Asset.`;
  }
  return (
    <div className="approval-field">
      <label htmlFor={id}>Tags</label>
      <AssetTagInput {...props} id={id} describedBy={noteId} submitWhenEmpty />
      <p
        id={noteId}
        data-tone={invalid ? "error" : undefined}
        role={invalid ? "alert" : undefined}
      >
        {note}
      </p>
    </div>
  );
}
