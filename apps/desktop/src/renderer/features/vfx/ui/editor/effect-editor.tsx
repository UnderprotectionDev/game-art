import type { VfxEffect, VfxRecipe } from "@gameartcraft/contracts";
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
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useLayoutEffect, useRef } from "react";

import { submitAction } from "../../../../ipc/action-id";
import { acceptsShortcuts, editorShortcuts } from "../../../../shortcuts";
import { useDraftBoundary } from "../../../editor/ui/workspace/draft-guard";
import { shortId } from "../../../editor/ui/workspace/editor-env";
import { shortCandidateId } from "../../../jobs/ui/job-view-model";
import type { DetailProps } from "../../../jobs/ui/workspace/job-detail";
import { emptyDraft, isDirty, shownRecipe } from "../../store/draft";
import { openedEditor } from "../../store/editor";
import type { EffectEditorState, EffectEditorStore } from "../../store/editor";
import { sameRecipe } from "../../store/effect";
import { candidatesOptions, effectOptions } from "../effect-queries";
import type { VfxQueryUtils } from "../effect-queries";
import type { Opening } from "../effect-surface";
import { sceneVariables } from "../ground-pane";
import { AlphaPage } from "./alpha-page";
import { EffectEditorProvider, useEffectPreview } from "./effect-editor-env";
import { EffectHeader } from "./effect-header";
import { useEffectRecipeForm } from "./effect-recipe-form";
import type { EffectRecipeForm } from "./effect-recipe-form";
import { SavedPage } from "./saved-page";
import { SourcePage } from "./source-page";
import { VariantPage } from "./variant-page";

interface EditorProps {
  vfx: VfxQueryUtils;
  detail: DetailProps;
  opening: Opening;
  onOpen: (opening: Opening) => void;
  onReview: () => void;
}

/** One save for each edit: trying again after an error can't save it twice. */
function useSaveEdit(
  { vfx, detail: { ctx }, onOpen }: EditorProps,
  { jobId, resultId }: VfxEffect
) {
  const queries = useQueryClient();
  const mutation = useMutation({
    networkMode: "always",
    mutationFn: async (recipe: VfxRecipe) => {
      const input = { projectId: ctx.projectId, jobId, resultId, recipe };
      return await submitAction(
        ["vfx", "saveEdit"],
        input,
        async (operationId) =>
          await vfx.saveEdit.call({ ...input, operationId })
      );
    },
    onSuccess: async (candidate) => {
      await queries.invalidateQueries({
        queryKey: candidatesOptions(vfx, ctx.projectId, jobId).queryKey,
      });
      onOpen({ resultId: candidate.resultId, tool: "inspect" });
    },
  });
  return mutation;
}

/** Asks before edits that were never saved are lost. */
function LeaveDialog({
  store,
  recipeForm,
  saving,
}: {
  store: EffectEditorStore;
  recipeForm: EffectRecipeForm;
  saving: boolean;
}) {
  const boundary = useDraftBoundary();
  const dirty = useSelector(recipeForm.store, ({ values }) =>
    isDirty(values.draft)
  );
  const leave = useSelector(store, (state) => state.leave);
  useLayoutEffect(
    () =>
      dirty
        ? boundary.register((proceed) => {
            store.setState((state) => ({ ...state, leave: proceed }));
          }, "jobs")
        : undefined,
    [boundary, dirty, store]
  );
  const close = () => {
    store.setState((state) => ({ ...state, leave: undefined }));
  };
  return (
    <AlertDialog
      open={leave !== undefined}
      onOpenChange={(open) => {
        if (!open) {
          close();
        }
      }}
    >
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Leave without saving the draft?</AlertDialogTitle>
          <AlertDialogDescription>
            Leaving discards your edits. The Candidate you started from does not
            change.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep editing</AlertDialogCancel>
          <AlertDialogAction
            disabled={saving}
            onClick={() => {
              store.setState((state) => ({
                ...state,
                leave: undefined,
              }));
              recipeForm.setFieldValue("draft", emptyDraft);
              leave?.();
            }}
          >
            Discard draft
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

function OpenEffect({ effect, ...props }: EditorProps & { effect: VfxEffect }) {
  const { vfx, detail, opening, onOpen, onReview } = props;
  const { ctx, job, back } = detail;
  const surface = useRef<HTMLElement>(null);
  const boundary = useDraftBoundary();
  const store = useCreateStore<EffectEditorState>(openedEditor(opening.tool));
  const tool = useSelector(store, (state) => state.tool);
  const save = useSaveEdit(props, effect);
  const recipeForm = useEffectRecipeForm(opening.recipe, async (recipe) => {
    await save.mutateAsync(recipe).catch(() => null);
  });
  const asked = useSelector(recipeForm.store, ({ values }) =>
    shownRecipe(values.draft)
  );
  const preview = useEffectPreview(vfx, ctx.projectId, effect, asked);
  const { recipe } = effect.lineage.at(-1) ?? {};
  const leave = (proceed: () => void) => () => {
    if (!save.isPending) {
      boundary.request(proceed, "jobs");
    }
  };
  useHotkeys([{ hotkey: editorShortcuts.back, callback: leave(onReview) }], {
    enabled: () => acceptsShortcuts(surface.current),
    ignoreInputs: true,
    ignoreDefaultPrevented: true,
    conflictBehavior: "allow",
  });
  const edited = useSelector(recipeForm.store, ({ values }) =>
    isDirty(values.draft)
  );
  const saved =
    tool === "inspect" && recipe !== null && recipe !== undefined && !edited;
  const pages = {
    inspect: recipe ? <SavedPage recipe={recipe} /> : <SourcePage />,
    alpha: <AlphaPage />,
    variant: <VariantPage />,
  };
  return (
    <EffectEditorProvider
      value={{
        ctx,
        vfx,
        job,
        effect,
        store,
        recipeForm,
        surface,
        preview,
        base: shortCandidateId(effect),
        source: shortId("SRC", effect.source.resultId),
        saving: {
          pending: save.isPending,
          error:
            save.isError && sameRecipe(save.variables, preview.asked)
              ? save.error.message
              : undefined,
          save: () => {
            void recipeForm.handleSubmit();
          },
        },
        onOpen: (next) => {
          leave(() => {
            onOpen(next);
          })();
        },
      }}
    >
      <section
        ref={surface}
        className="vfx-editor"
        aria-label="Effect editor"
        style={sceneVariables}
      >
        <EffectHeader
          saved={saved}
          onJobs={leave(back)}
          onReview={leave(onReview)}
        />
        {pages[tool]}
        <LeaveDialog
          store={store}
          recipeForm={recipeForm}
          saving={save.isPending}
        />
      </section>
    </EffectEditorProvider>
  );
}

/** One Candidate of an effect: look at it, clean it, or make a variant. */
export function EffectEditor(props: EditorProps) {
  const { vfx, detail, opening, onReview } = props;
  const name = shortCandidateId(opening);
  const opened = useQuery(
    effectOptions(vfx, {
      projectId: detail.ctx.projectId,
      jobId: detail.job.id,
      resultId: opening.resultId,
    })
  );
  if (opened.data) {
    return <OpenEffect {...props} effect={opened.data} />;
  }
  return (
    <section className="vfx-editor" aria-label="Effect editor">
      <div className="vfx-message">
        {opened.isError ? (
          <div className="editor-notice" data-tone="danger" role="alert">
            <strong>{name} can’t be read</strong>
            <p>{opened.error.message}</p>
            <div>
              <Button
                size="compact"
                onClick={() => {
                  void opened.refetch();
                }}
              >
                Try again
              </Button>
              <Button size="compact" variant="secondary" onClick={onReview}>
                Back to the Candidates
              </Button>
            </div>
          </div>
        ) : (
          <output>Reading {name}…</output>
        )}
      </div>
    </section>
  );
}
