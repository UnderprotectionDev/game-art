import { clipErrors, trimUnicodeWhitespace } from "@gameartcraft/contracts";
import type { ApproveClipInput } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Spinner } from "@gameartcraft/ui/components/spinner";
import { Toggle } from "@gameartcraft/ui/components/toggle";
import { ORPCError } from "@orpc/client";
import { useForm, useSelector } from "@tanstack/react-form";
import { useHotkeys } from "@tanstack/react-hotkeys";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useId } from "react";
import type { RefObject } from "react";

import { acceptsShortcuts, editorShortcuts } from "../../../../shortcuts";
import { ApprovalOutcome } from "../../../candidates/ui/approval-panel";
import { AssetNameField } from "../../../candidates/ui/asset-name-field";
import { nameProblem, suggestedName } from "../../../library/ui/asset-name";
import {
  approvalFacts,
  changedFrame,
  reviewRow,
} from "../../store/clip-approval";
import { clipDisplayName } from "../motion-presets";
import { useReviewed } from "./approve-review";
import type { ReviewStore } from "./approve-review";
import { useClipEditor, useClipPlayback } from "./clip-editor-env";
import { CopyDetails } from "./copy-details";
import { clipQuery, targetId, useClipApproval } from "./use-clip-document";

type ClipError = keyof typeof clipErrors;

const isClipError = (code: string): code is ClipError =>
  Object.hasOwn(clipErrors, code);

/** The name when this approval asks for one, as an image's approval does. */
function focusOnOpen(panel: HTMLElement | null) {
  const name = panel?.querySelector("input");
  if (name) {
    name.focus();
    name.select();
  } else {
    panel?.querySelector("h2")?.focus({ preventScroll: true });
  }
}

/** Moves the focus out of the closing panel, back to the button that opened
 * it. */
function focusApprove() {
  requestAnimationFrame(() => {
    document
      .querySelector<HTMLElement>(
        ".clip-editor-header .clip-editor-primary button"
      )
      ?.focus();
  });
}

function errorCode(error: unknown): ClipError | undefined {
  const code: unknown = error instanceof ORPCError ? error.code : undefined;
  return typeof code === "string" && isClipError(code) ? code : undefined;
}

/** Errors that another try with the same version can't solve. */
const outdated = new Set<ClipError | undefined>([
  "EDIT_STALE",
  "NOTHING_TO_APPROVE",
]);

function useFailure(error: unknown) {
  const { document, names } = useClipEditor();
  if (error === null) {
    return null;
  }
  const code = errorCode(error);
  const kept =
    document.base.revision === null
      ? "Nothing was approved and your working edit is kept."
      : `${names.base} is still active and your working edit is kept.`;
  const failure = { code, title: `${names.next} wasn’t saved` };
  if (code === "EDIT_STALE") {
    return {
      ...failure,
      title: "The clip changed",
      detail: `It isn’t the version you reviewed any more. Load the latest version, check the changes, then approve. ${kept}`,
    };
  }
  if (code === "NOTHING_TO_APPROVE") {
    return {
      ...failure,
      title: "Nothing to approve",
      detail: `The clip is the same as ${names.base}. Load the latest version to see it.`,
    };
  }
  return {
    ...failure,
    detail:
      code === undefined
        ? `The approval couldn’t be confirmed. ${kept} Trying again never saves it twice.`
        : `${clipErrors[code].message.replace("can't", "can’t")} ${kept}`,
  };
}

/** Approves what is on screen. A repeated request keeps its operation, so
 * the core answers with the Revision an earlier attempt already saved. */
function useReviewApproval() {
  const { clips, projectId, opened, document, openTarget, store } =
    useClipEditor();
  const queries = useQueryClient();
  const close = () => {
    store.setState((state) => ({ ...state, approving: false }));
    focusApprove();
  };
  const { approval, approve } = useClipApproval({
    clips,
    projectId,
    opened,
    document,
    openTarget,
    // The approve button gives way to the delivery, which takes the focus.
    onApproved: () => {
      store.setState((state) => ({
        ...state,
        approving: false,
        justApproved: true,
      }));
    },
  });
  const reload = useMutation({
    networkMode: "always",
    mutationFn: async () => {
      await queries.refetchQueries(
        {
          queryKey: clipQuery(clips, projectId, opened).queryKey,
          exact: true,
        },
        { throwOnError: true }
      );
    },
    onSuccess: () => {
      approval.reset();
    },
  });
  const last = approval.variables;
  return {
    approval,
    reload,
    close,
    busy: approval.isPending || reload.isPending,
    submit: (as: ApproveClipInput["as"]) => {
      const same =
        last !== undefined &&
        last.version === document.version &&
        JSON.stringify(last.as) === JSON.stringify(as) &&
        targetId(last.target) === targetId(document.target);
      approve({
        as,
        operationId: same ? last.operationId : crypto.randomUUID(),
      });
    },
  };
}
type ReviewApproval = ReturnType<typeof useReviewApproval>;

/** Every change, as buttons that put its frame on both sides. */
function ChangeList({ review }: { review: ReviewStore }) {
  const { document, names } = useClipEditor();
  const { showFrame } = useClipPlayback();
  const { active } = useReviewed(review);
  const titleId = useId();
  const { changes, edit } = document;
  const count = changes.length;
  return (
    <section className="clip-review-section" aria-labelledby={titleId}>
      <h3 id={titleId}>
        {count === 0 ? "NO" : count} {count === 1 ? "CHANGE" : "CHANGES"} SINCE{" "}
        {names.base}
      </h3>
      {count > 0 && (
        <ul>
          {changes.map((change, index) => {
            const { frame, what, value } = reviewRow(change);
            return (
              <li key={`${change.type}-${frame ?? ""}`}>
                <Toggle
                  pressed={index === active}
                  onPressedChange={() => {
                    review.setState((state) => ({ ...state, picked: index }));
                    const id = changedFrame(change);
                    if (edit.frames.some((other) => other.id === id)) {
                      showFrame(id ?? 1);
                    }
                  }}
                >
                  {frame !== undefined && <b>F{frame}</b>}
                  <span>{what}</span>
                  <span>{value}</span>
                </Toggle>
              </li>
            );
          })}
        </ul>
      )}
      <p>
        {count > 0
          ? "Pick a change to see it on both sides."
          : `It plays as ${names.base} does.`}
      </p>
    </section>
  );
}

function Facts() {
  const { document, names } = useClipEditor();
  const titleId = useId();
  return (
    <section className="clip-review-section" aria-labelledby={titleId}>
      <h3 id={titleId}>{names.next} WILL HOLD</h3>
      <dl>
        {approvalFacts(document).map(({ label, value }) => (
          <div key={label}>
            <dt>{label}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

/** IDs and the error code; no names and no folders. */
function ApprovalDetails({
  approval: { variables, error },
}: {
  approval: ReviewApproval["approval"];
}) {
  const { projectId } = useClipEditor();
  return (
    <CopyDetails
      lines={[
        `Clip approval · ${errorCode(error) ?? "UNCONFIRMED"}`,
        `Project ${projectId}`,
        ...(variables === undefined
          ? []
          : [
              `Clip ${targetId(variables.target)}`,
              `Version ${variables.version}`,
              `Operation ${variables.operationId}`,
            ]),
      ]}
    />
  );
}

function PrimaryButton({
  label,
  state,
  disabled = false,
}: {
  label: string;
  state: ReviewApproval;
  disabled?: boolean;
}) {
  const { approval, reload, busy } = state;
  const code = errorCode(approval.error);
  let text = label;
  if (approval.isPending) {
    text = "Saving…";
  } else if (outdated.has(code)) {
    text = reload.isPending ? "Loading…" : "Load the latest version";
  } else if (approval.isError && code !== "NAME_INVALID") {
    text = "Try again";
  }
  return (
    <Button
      type="submit"
      disabled={busy || (disabled && !outdated.has(code))}
      focusableWhenDisabled
      data-saving={busy || undefined}
    >
      {busy && <Spinner aria-hidden="true" />}
      {text}
    </Button>
  );
}

function Consequence({ separate }: { separate: boolean }) {
  const { document, names } = useClipEditor();
  let text = `${names.next} becomes active. ${names.base} stays exactly as it is.`;
  if (separate) {
    text = `The new Asset starts at R1. ${names.clip} stays on ${names.base}, and this working edit moves to the new Asset.`;
  } else if (document.base.revision === null) {
    text = `${names.next} becomes the approved clip. ${names.base} stays as it was generated.`;
  }
  return (
    <p>
      {text} Nothing is sent to Godot yet.
      {document.unsaved !== null &&
        " Your last change isn’t on the disk yet; approving saves it too."}
    </p>
  );
}

/** Another way to approve, or the way back; details once a try failed. */
function OtherButtons({
  review,
  state,
  failed,
}: {
  review: ReviewStore;
  state: ReviewApproval;
  failed: boolean;
}) {
  const { document, names } = useClipEditor();
  const separate = useSelector(review, (current) => current.separate);
  const { approval, busy } = state;
  const setSeparate = (next: boolean) => {
    approval.reset();
    review.setState((current) => ({ ...current, separate: next }));
  };
  if (failed) {
    return <ApprovalDetails approval={approval} />;
  }
  if (separate) {
    return (
      <Button
        type="button"
        variant="secondary"
        disabled={busy}
        onClick={() => {
          setSeparate(false);
        }}
      >
        Back to {names.next}
      </Button>
    );
  }
  return document.base.revision === null ? null : (
    <>
      <Button
        type="button"
        variant="secondary"
        disabled={busy || document.changes.length === 0}
        focusableWhenDisabled
        onClick={() => {
          setSeparate(true);
        }}
      >
        Approve separate Asset
      </Button>
      <p>
        A separate Asset leaves {names.clip} on {names.base}.
      </p>
    </>
  );
}

function approvalAction(first: boolean, separate: boolean) {
  if (first) {
    return "Approve new Asset";
  }
  return separate ? "Approve separate Asset" : "Approve new Revision";
}

/** Why the name can't be used, also when only the core could tell. */
function refusedName(
  name: string,
  { variables, error }: ReviewApproval["approval"]
) {
  const refused =
    errorCode(error) === "NAME_INVALID" &&
    variables?.as.kind === "asset" &&
    variables.as.name === trimUnicodeWhitespace(name);
  return (
    nameProblem(name) ?? (refused ? clipErrors.NAME_INVALID.message : undefined)
  );
}

/** Changes, what the Revision will hold, and the decision. */
export function ApprovePanel({
  surface,
  review,
}: {
  surface: RefObject<HTMLElement | null>;
  review: ReviewStore;
}) {
  const { document, names } = useClipEditor();
  const titleId = useId();
  const state = useReviewApproval();
  const { approval, reload, busy, close, submit } = state;
  const first = document.base.revision === null;
  const separate = useSelector(review, (current) => current.separate);
  const named = first || separate;
  const saved = clipDisplayName(document.name);
  const form = useForm({
    defaultValues: {
      name: first ? suggestedName(saved) : `${saved} 2`,
    },
    onSubmit: ({ value }) => {
      submit(
        named
          ? { kind: "asset", name: trimUnicodeWhitespace(value.name) }
          : { kind: "revision" }
      );
    },
  });
  const name = useSelector(form.store, ({ values }) => values.name);
  const failure = useFailure(reload.error ?? approval.error);
  const problem = named ? refusedName(name, approval) : undefined;
  const unchanged = !first && document.changes.length === 0;
  const notice = failure?.code === "NAME_INVALID" ? null : failure;
  useHotkeys([{ hotkey: editorShortcuts.back, callback: close }], {
    enabled: () => !busy && acceptsShortcuts(surface.current),
    ignoreDefaultPrevented: true,
    conflictBehavior: "allow",
  });
  let status = "local edit";
  if (approval.isPending) {
    status = "saving…";
  } else if (failure) {
    status = "not saved";
  }
  return (
    <section
      className="clip-card clip-review"
      aria-labelledby={titleId}
      ref={focusOnOpen}
    >
      <header>
        <h2 id={titleId} tabIndex={-1}>
          {separate ? "Approve as new Asset" : `Approve as ${names.next}`}
        </h2>
        <output>{status}</output>
      </header>
      <form
        onSubmit={(event) => {
          event.preventDefault();
          if (busy) {
            return;
          }
          if (outdated.has(errorCode(approval.error))) {
            reload.mutate();
          } else if (!unchanged && problem === undefined) {
            void form.handleSubmit();
          }
        }}
      >
        <div className="clip-review-body">
          <ChangeList review={review} />
          {!separate && <Facts />}
          {named && (
            <section className="clip-review-section" aria-label="New Asset">
              <ApprovalOutcome variant={separate} />
              <AssetNameField
                value={name}
                disabled={busy}
                error={problem}
                onChange={(next) => {
                  form.setFieldValue("name", next);
                }}
              />
            </section>
          )}
          {notice ? (
            <div className="clip-review-failure" role="alert">
              <strong>{notice.title}</strong>
              <p>{notice.detail}</p>
            </div>
          ) : (
            <Consequence separate={separate} />
          )}
        </div>
        <footer>
          <PrimaryButton
            label={approvalAction(first, separate)}
            state={state}
            disabled={unchanged || problem !== undefined}
          />
          <OtherButtons
            review={review}
            state={state}
            failed={notice !== null}
          />
          <Button
            type="button"
            variant="secondary"
            disabled={busy}
            onClick={close}
          >
            {notice ? "Close" : "Cancel"}
          </Button>
        </footer>
      </form>
    </section>
  );
}
