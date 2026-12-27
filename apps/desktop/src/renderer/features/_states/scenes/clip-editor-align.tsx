// Throwaway state workbench: Paper 12.3, Align mode and approval.
import type { ClipAction } from "@gameartcraft/contracts";

import { clipIds, paperEdit } from "../../../../../tests/clip-editor-fake";
import type { FakeClip } from "../../../../../tests/clip-editor-fake";
import { fail, pending } from "../mock-core";
import type { Handlers } from "../mock-core";
import { click } from "../play";
import type { Scene, StateDef } from "../workbench";
import { ClipScene, sceneClip } from "./clip-editor";

const lowered = [
  ...paperEdit,
  { type: "setRootOffset", frame: 4, rootOffset: 0 },
] as const satisfies readonly ClipAction[];

const candidate = {
  target: {
    kind: "candidate",
    jobId: clipIds.jobId,
    resultId: clipIds.resultId,
  },
  approved: false,
} as const;

const approve = async (root: HTMLElement) => {
  await click(root, '[data-frame="4"]');
  await click(root, "button", /^Approve as R/u);
};
const align = async (root: HTMLElement) => {
  await click(root, "button", "Align");
  await click(root, '[data-frame="4"]');
};

const state = (
  id: string,
  label: string,
  clip: () => FakeClip,
  play?: StateDef["play"],
  handlers?: Handlers
): StateDef => {
  let made: FakeClip | undefined;
  return {
    id,
    label,
    group: "12.3 Align and approve",
    render: () => {
      made ??= clip();
      return <ClipScene id={id} clip={made} handlers={handlers} />;
    },
    play,
  };
};

function approvedClip() {
  const clip = sceneClip(lowered);
  clip.approve({
    projectId: clipIds.jobId,
    target: clip.document().target,
    version: clip.document().version,
    as: { kind: "revision" },
    operationId: clipIds.revisionId,
  });
  return clip;
}

export const clipEditorAlignScene: Scene = {
  id: "clip-editor-align",
  title: "Clip editor, align and approve",
  width: 1440,
  height: 900,
  states: [
    state("align-pivot", "12.3-a Pivot", () => sceneClip(), align),
    state(
      "align-airborne",
      "12.3-b Airborne",
      () =>
        sceneClip([
          ...paperEdit,
          { type: "setRootOffset", frame: 4, rootOffset: 2 },
        ]),
      align
    ),
    state(
      "align-below",
      "Feet below the line",
      () =>
        sceneClip([
          ...paperEdit,
          { type: "setPivot", frame: 4, pivot: { x: 48, y: 85 } },
        ]),
      align
    ),
    state(
      "align-hidden",
      "Hidden frame in Align",
      () => sceneClip(),
      async (root) => {
        await align(root);
        await click(root, '[data-frame="5"]');
      }
    ),
    state(
      "align-onion",
      "Neighbours in Align",
      () => sceneClip(),
      async (root) => {
        await align(root);
        await click(root, '[aria-label="Onion skin"]');
      }
    ),
    state("approve", "12.3-c Approve", () => sceneClip(lowered), approve),
    state(
      "approve-separate",
      "Separate Asset name",
      () => sceneClip(lowered),
      async (root) => {
        await approve(root);
        await click(root, "button", "Approve separate Asset");
      }
    ),
    state("saved", "12.3-d Saved", approvedClip),
    state(
      "save-failed",
      "12.3-e Save failed",
      () => sceneClip(lowered),
      async (root) => {
        await approve(root);
        await click(root, "button", "Approve new Revision");
      },
      { "clips.approve": fail("DISK_FULL") }
    ),
    state(
      "approve-stale",
      "The clip changed meanwhile",
      () => sceneClip(lowered),
      async (root) => {
        await approve(root);
        await click(root, "button", "Approve new Revision");
      },
      { "clips.approve": fail("EDIT_STALE") }
    ),
    state(
      "approve-saving",
      "Saving",
      () => sceneClip(lowered),
      async (root) => {
        await approve(root);
        await click(root, "button", "Approve new Revision");
      },
      { "clips.approve": async () => await pending() }
    ),
    state(
      "approve-first",
      "First approval",
      () => sceneClip([], candidate),
      approve
    ),
  ],
};
