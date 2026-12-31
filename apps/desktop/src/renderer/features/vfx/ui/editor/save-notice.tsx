import { Button } from "@gameartcraft/ui/components/button";

import {
  InspectorSection,
  Notice,
} from "../../../editor/ui/workspace/inspector-kit";
import { useEffectEditor } from "./effect-editor-env";

/** What failed, next to the settings that are still there. */
export function SaveNotice() {
  const { saving, preview } = useEffectEditor();
  const unsaved = saving.error !== undefined;
  if (!unsaved && preview.state !== "failed") {
    return null;
  }
  return (
    <InspectorSection>
      <Notice
        tone="danger"
        role="alert"
        title={unsaved ? "Not saved" : "No preview"}
        action={
          <Button
            size="compact"
            variant="secondary"
            onClick={() => {
              (unsaved ? saving.save : preview.retry)();
            }}
          >
            Try again
          </Button>
        }
      >
        {unsaved ? saving.error : preview.error}
      </Notice>
    </InspectorSection>
  );
}
