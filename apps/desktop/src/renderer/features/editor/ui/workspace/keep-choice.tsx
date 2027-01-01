import type { Candidate } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Popover,
  PopoverClose,
  PopoverContent,
  PopoverDescription,
  PopoverHeader,
  PopoverTitle,
  PopoverTrigger,
} from "@gameartcraft/ui/components/popover";
import { useSelector } from "@tanstack/react-store";
import type { ReactNode } from "react";

import { keepResult } from "../../store/editor-store";
import { dims, shortId, useEditorEnv } from "./editor-env";
import type { EditorApprovalOptions, PendingChange } from "./editor-env";

function question(name: string, pending: PendingChange) {
  if (pending.kind === "preview") {
    return `The canvas shows ${pending.label}. ${name} still has its saved pixels.`;
  }
  const shown = shortId("C", pending.result.resultId);
  return pending.show
    ? `The canvas shows ${shown}. The latest result is ${name}.`
    : `The canvas shows the approved image this edit started from. The latest result is ${name}.`;
}

export function KeepQuestion({
  result,
  pending,
  approved = false,
}: {
  result: Candidate;
  pending: PendingChange;
  /** The saved result is approved already, so only the preview can be kept. */
  approved?: boolean;
}) {
  const { store } = useEditorEnv();
  const name = shortId("C", result.resultId);
  const shown =
    pending.kind === "saved" && pending.show ? pending.result : undefined;
  const keep = (resultId: string) => {
    store.setState((state) => keepResult(state, resultId));
  };
  const handleApply = async () => {
    if (pending.kind === "preview" && (await pending.apply())) {
      store.setState((state) => ({
        ...state,
        keep: state.steps.at(-1)?.result.resultId,
      }));
    }
  };
  return (
    <Popover>
      {/* The tool's own Apply is the next step while its preview is unsaved. */}
      <PopoverTrigger
        render={
          <Button
            size="compact"
            variant={pending.kind === "preview" ? "secondary" : "default"}
          />
        }
      >
        {approved ? "Keep" : `Keep ${name}`}
      </PopoverTrigger>
      <PopoverContent align="end" className="w-[320px]">
        <PopoverHeader>
          <PopoverTitle>
            {pending.kind === "preview"
              ? "This preview isn’t applied yet"
              : "The canvas shows another result"}
          </PopoverTitle>
          <PopoverDescription>
            {approved && pending.kind === "preview"
              ? `The canvas shows ${pending.label}. Apply it to approve it.`
              : question(name, pending)}
          </PopoverDescription>
        </PopoverHeader>
        <div className="editor-keep-actions">
          {shown && (
            <PopoverClose
              render={<Button size="compact" />}
              onClick={() => {
                if (pending.kind === "saved") {
                  pending.show?.();
                }
                keep(shown.resultId);
              }}
            >
              Keep {shortId("C", shown.resultId)} · {dims(shown)}
            </PopoverClose>
          )}
          {pending.kind === "preview" && (
            <Button
              size="compact"
              disabled={!pending.ready}
              onClick={() => {
                void handleApply();
              }}
            >
              Apply and keep
            </Button>
          )}
          {!approved && (
            <PopoverClose
              render={<Button size="compact" variant="secondary" />}
              onClick={() => {
                keep(result.resultId);
              }}
            >
              {pending.kind === "saved"
                ? `Keep ${name} · ${dims(result)}`
                : `Keep ${name} without it`}
            </PopoverClose>
          )}
        </div>
      </PopoverContent>
    </Popover>
  );
}

/** Never approves an image other than the one on screen without asking. */
export function KeepChoice({
  active,
  result,
  pending,
  loading,
  children,
}: {
  active: boolean;
  result: Candidate;
  pending: PendingChange | undefined;
  loading: boolean;
  children: (request: EditorApprovalOptions) => ReactNode;
}) {
  const { store } = useEditorEnv();
  const chosen = useSelector(store, (state) => state.keep === result.resultId);
  const asking = pending !== undefined;
  return (
    <>
      {asking && <KeepQuestion result={result} pending={pending} />}
      <div className={asking ? undefined : "contents"} hidden={asking}>
        {children({
          openRequested: active && chosen && !asking && !loading,
          onOpened: () => {
            store.setState((state) =>
              state.keep === result.resultId
                ? { ...state, keep: undefined }
                : state
            );
          },
        })}
      </div>
    </>
  );
}
