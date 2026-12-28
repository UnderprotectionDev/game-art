import { Button } from "@gameartcraft/ui/components/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from "@gameartcraft/ui/components/dropdown-menu";
import { useFormatForDisplay } from "@tanstack/react-hotkeys";
import { useSelector } from "@tanstack/react-store";

import { ariaShortcut, editorShortcuts } from "../../../../shortcuts";
import { editorHistory, goToStep } from "../../store/editor-store";
import { useEditorSaving } from "./editor-current";
import { dims, shortId, useEditorEnv } from "./editor-env";
import { RedoIcon, UndoIcon } from "./tool-icons";

export interface HistoryAction {
  label: string;
  disabled: boolean;
  handleClick: () => void;
}

/** Why the saved steps cannot change right now, if they cannot. */
function useStepBlocker() {
  const { store } = useEditorEnv();
  const saving = useEditorSaving();
  const drafting = useSelector(
    store,
    (state) => (state.drafts?.length ?? 0) > 0
  );
  if (saving) {
    return "Wait for the current save to finish.";
  }
  return drafting ? "Save or discard the draft first." : undefined;
}

function useStepHistory() {
  const { store } = useEditorEnv();
  const last = useSelector(store, (state) => state.steps.at(-1));
  const next = useSelector(store, (state) => state.undone.at(-1));
  const blocked = useStepBlocker() !== undefined;
  const move = (by: 1 | -1) => {
    store.setState((state) => goToStep(state, state.steps.length + by));
  };
  return {
    undo: {
      label: last === undefined ? "Undo" : `Undo ${last.label}`,
      disabled: blocked || last === undefined,
      handleClick: () => {
        move(-1);
      },
    },
    redo: {
      label: next === undefined ? "Redo" : `Redo ${next.label}`,
      disabled: blocked || next === undefined,
      handleClick: () => {
        move(1);
      },
    },
  };
}

/** Undo and Redo: the tool's own draft first, else this session's saved
 * steps. The buttons and the shortcuts run the same actions. */
export function useHistoryActions(draft: {
  undo?: HistoryAction;
  redo?: HistoryAction;
}) {
  const steps = useStepHistory();
  return { undo: draft.undo ?? steps.undo, redo: draft.redo ?? steps.redo };
}

export type HistoryActions = ReturnType<typeof useHistoryActions>;

export function HistoryButtons({ undo, redo }: HistoryActions) {
  const display = useFormatForDisplay();
  return (
    <span className="editor-capsule-history">
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={undo.label}
        aria-keyshortcuts={
          undo.disabled ? undefined : ariaShortcut(editorShortcuts.undo)
        }
        title={`${undo.label} (${display(editorShortcuts.undo)})`}
        disabled={undo.disabled}
        onClick={undo.handleClick}
      >
        <UndoIcon />
      </Button>
      <Button
        variant="ghost"
        size="icon-sm"
        aria-label={redo.label}
        aria-keyshortcuts={
          redo.disabled ? undefined : ariaShortcut(editorShortcuts.redo)
        }
        title={`${redo.label} (${display(editorShortcuts.redo)})`}
        disabled={redo.disabled}
        onClick={redo.handleClick}
      >
        <RedoIcon />
      </Button>
    </span>
  );
}

/** Returns the chip action that shows the result after `count` steps. */
export function useShowStep() {
  const { store } = useEditorEnv();
  const blocker = useStepBlocker();
  return {
    blocker,
    show: (count: number) => {
      store.setState((state) => ({
        ...goToStep(state, count),
        // Choosing a result means looking at it.
        compare: state.compare === "before" ? "after" : state.compare,
      }));
    },
  };
}

/** The result on screen, and every saved step of this session behind it. */
export function StepsChip() {
  const { store, input, identity } = useEditorEnv();
  const steps = useSelector(store, (state) => state.steps);
  const undone = useSelector(store, (state) => state.undone);
  const { blocker, show } = useShowStep();
  const history = editorHistory({ steps, undone });
  if (history.length === 0) {
    return null;
  }
  const last = steps.at(-1);
  const count = `${history.length} ${history.length === 1 ? "step" : "steps"}`;
  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        className="editor-chip"
        data-kind="steps"
        data-current={last !== undefined}
        disabled={blocker !== undefined}
        title={blocker ?? "Show another step"}
      >
        <span>
          <b>
            {last === undefined
              ? `${count} undone`
              : `${shortId("C", last.result.resultId)} · ${
                  undone.length === 0
                    ? count
                    : `step ${steps.length} of ${history.length}`
                }`}
          </b>
          <small>
            {last === undefined ? "Redo to return" : `${last.label} · saved`}
          </small>
        </span>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-[300px]">
        <DropdownMenuRadioGroup
          aria-label="Saved steps"
          value={String(steps.length)}
          onValueChange={(value) => {
            show(Number(value));
          }}
        >
          <DropdownMenuRadioItem value="0" closeOnClick>
            <span className="editor-step">
              <b>Opened image</b>
              <small>
                {identity.inputLabel} · {dims(input)}
              </small>
            </span>
          </DropdownMenuRadioItem>
          {history.map((step, index) => (
            <DropdownMenuRadioItem
              key={step.result.resultId}
              value={String(index + 1)}
              closeOnClick
            >
              <span className="editor-step">
                <b>{step.label}</b>
                <small>
                  {shortId("C", step.result.resultId)} · {dims(step.result)}
                  {index >= steps.length && " · undone"}
                </small>
              </span>
            </DropdownMenuRadioItem>
          ))}
        </DropdownMenuRadioGroup>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
