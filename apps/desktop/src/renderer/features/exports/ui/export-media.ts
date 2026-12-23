import type { PreparedPng } from "@gameartcraft/contracts";

import type { RevisionEntry } from "../../candidates/ui/import-session";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { sizeLabel } from "../../image-viewer/ui/hd-delivery-summary";
import {
  fileName,
  revisionLabel,
  useExportRevision,
  useImageFacts,
} from "./export-data";
import type { ImageFacts, Lens, Size } from "./export-data";
import type { ExportFlow, WorkspaceProps } from "./export-flow";
import type { ExportFrame, FrameTag, PreviewNote } from "./export-preview";

function hasPalette(prepared: PreparedPng | undefined) {
  return prepared?.palette !== undefined && prepared.palette !== null;
}

function previewLens(
  lens: Lens | undefined,
  blockFactor: number | null,
  palette: boolean,
  preferBlocks: boolean
): Lens {
  if (lens === undefined) {
    return preferBlocks && blockFactor !== null ? "Blocks" : "Image";
  }
  if (
    (lens === "Palette" && !palette) ||
    (lens === "Blocks" && blockFactor === null)
  ) {
    return "Image";
  }
  return lens;
}

function frameLabel(
  { file, replacementId }: ExportFlow,
  size: Size,
  revision: string,
  idLabel: string | undefined
) {
  if (file.opened) {
    return `Export file ${sizeLabel(size)} · 1:1`;
  }
  if (replacementId !== null) {
    return `Revision preview ${revision} · ${sizeLabel(size)}`;
  }
  return idLabel === undefined ? `Prepared ${revision}` : `Written ${idLabel}`;
}

function frameTag(
  { file, replacementId }: ExportFlow,
  size: Size,
  hd: boolean,
  revision: string,
  idLabel: string | undefined,
  asset: string
): FrameTag {
  if (file.opened) {
    return {
      title: "Export file",
      detail: `${sizeLabel(size)} · 1:1`,
      plain: false,
    };
  }
  if (replacementId !== null) {
    return {
      title: "Revision preview",
      detail: `${asset}/${revision} · ${sizeLabel(size)}`,
      plain: true,
    };
  }
  if (hd) {
    return {
      title:
        idLabel === undefined
          ? `Prepared ${asset}/${revision}`
          : `Written ${idLabel}`,
      detail: sizeLabel(size),
      plain: true,
    };
  }
  return idLabel === undefined
    ? { title: "Prepared", detail: revision, plain: false }
    : { title: "Written", detail: idLabel, plain: false };
}

function previewNote(
  frame: ExportFrame,
  flow: ExportFlow,
  preparation: PreparedPng | undefined,
  lens: Lens,
  blockFactor: number | null,
  revision: string,
  idLabel: string | undefined
): PreviewNote {
  if (flow.file.opened) {
    return flow.file.opened.matchesWrittenPng && flow.replacementId === null
      ? { kind: "reopened" }
      : {
          kind: "reopened",
          text: "Current PNG decoded · receipt describes a previous write",
        };
  }
  if (flow.replacementId !== null) {
    return {
      kind: "historical",
      title: `Preserved ${revision} · not the current file`,
      detail: `${idLabel ?? "This export"} refers to the earlier write. The path was replaced by ${shortId("E", flow.replacementId)}.`,
    };
  }
  if (lens === "Blocks" && blockFactor !== null && flow.receipt) {
    // A receipt exists only after the written file passed block validation.
    const blocks = (
      Math.floor(frame.size.width / blockFactor) *
      Math.floor(frame.size.height / blockFactor)
    ).toLocaleString("en-US");
    return {
      kind: "blocks",
      uniform: `${blocks} of ${blocks} ${blockFactor}×${blockFactor} blocks uniform`,
      detail: "0 flagged · a flagged block would be outlined here",
      file: fileName(flow.receipt.receipt.path),
    };
  }
  if (frame.hd) {
    return {
      kind: "hd",
      text: preparation?.hdResize
        ? `Approved local ${preparation.hdResize.fit} · no new native detail`
        : "Approved source-size result · no resize",
    };
  }
  if (frame.facts?.margins && lens === "Image") {
    return { kind: "margin" };
  }
  return { kind: "plain", text: "Preview background is for inspection" };
}

function useBaseline(
  props: WorkspaceProps,
  revisions: RevisionEntry[],
  flow: ExportFlow
) {
  const previous = flow.comparison ?? flow.replacement;
  const receipt = previous?.receipt;
  const entry = revisions.find(
    ({ approvedRevision }) =>
      approvedRevision.revisionId === receipt?.revision.revisionId
  );
  const baseline = useExportRevision(props.orpc, props.project.id, entry);
  const preparation = baseline.prepared.data;
  const facts = useImageFacts(baseline.preview.data, hasPalette(preparation));
  if (previous === undefined || receipt === undefined) {
    return { frame: undefined, preparation };
  }
  const previousRevision = revisionLabel(
    revisions,
    receipt.revision.revisionId
  );
  const label = `${shortId("E", receipt.exportId)} · ${previousRevision}`;
  return {
    frame: {
      identity: receipt.exportId,
      label,
      compare: {
        title: label,
        note: `${previous.orderUnknown ? "Recorded by" : "Last written by"} GameArtCraft · ${previousRevision} preview`,
      },
      src: baseline.preview.data,
      size: receipt.actualSize,
      hd: preparation?.hd ?? false,
      facts: facts.data,
    },
    preparation,
  };
}

function receiptRevision(
  selected: RevisionEntry,
  revisions: RevisionEntry[],
  revisionId: string | undefined
) {
  return revisionId === undefined
    ? selected
    : revisions.find(
        ({ approvedRevision }) => approvedRevision.revisionId === revisionId
      );
}

function activeFrame(
  entry: RevisionEntry,
  flow: ExportFlow,
  size: Size,
  src: string | undefined,
  preparation: PreparedPng | undefined,
  facts: ImageFacts | undefined,
  revision: string,
  idLabel: string | undefined
): ExportFrame {
  const { receipt, file } = flow;
  const hd =
    preparation?.hd ?? receipt?.receipt.validation.hdResize !== undefined;
  const asset = shortId("A", entry.approvedRevision.assetId);
  return {
    src,
    size,
    label: frameLabel(flow, size, revision, idLabel),
    tag: frameTag(flow, size, hd, revision, idLabel, asset),
    compare: {
      title: `${asset}/${revision}`,
      note: flow.replacing
        ? "Prepared · will be written on confirmation"
        : `Prepared ${revision} · not exported`,
    },
    facts,
    hd,
    identity: file.opened
      ? `file-${receipt?.receipt.exportId ?? ""}`
      : entry.approvedRevision.revisionId,
  };
}

function useActiveFrame(
  props: WorkspaceProps,
  revisions: RevisionEntry[],
  flow: ExportFlow
) {
  const receipt = flow.receipt?.receipt;
  const entry = receiptRevision(
    props.entry,
    revisions,
    receipt?.revision.revisionId
  );
  const { prepared, preview } = useExportRevision(
    props.orpc,
    props.project.id,
    entry
  );
  const { opened } = flow.file;
  const reopened = opened !== undefined;
  const recorded = prepared.data;
  const matches =
    flow.replacementId === null &&
    (opened?.matchesWrittenPng ?? receipt !== undefined);
  const isExternal = reopened && !matches;
  const preparation = isExternal ? undefined : recorded;
  const src = opened?.preview ?? preview.data;
  const facts = useImageFacts(src, hasPalette(preparation));
  const recordedFacts = useImageFacts(
    isExternal ? preview.data : undefined,
    hasPalette(recorded)
  );
  const size = opened ?? receipt?.actualSize ?? props.entry.revisionResult;
  const revision = revisionLabel(
    revisions,
    receipt?.revision.revisionId ?? props.entry.approvedRevision.revisionId
  );
  const idLabel =
    receipt === undefined ? undefined : shortId("E", receipt.exportId);
  const frame = activeFrame(
    props.entry,
    flow,
    size,
    src,
    preparation,
    facts.data,
    revision,
    idLabel
  );
  return {
    frame,
    preparation,
    recorded,
    revision,
    idLabel,
    entry,
    matches,
    ledgerFacts: isExternal ? recordedFacts.data : facts.data,
    problem: prepared.isError || preview.isError,
    ready: prepared.isSuccess && preview.isSuccess,
    retry: () => {
      void prepared.refetch();
      void preview.refetch();
    },
  };
}

export function useExportMedia(
  props: WorkspaceProps,
  revisions: RevisionEntry[],
  flow: ExportFlow
) {
  const active = useActiveFrame(props, revisions, flow);
  const baseline = useBaseline(props, revisions, flow);
  const { receipt, file } = flow;
  let blockFactor =
    receipt?.receipt.validation.blockFactor ??
    active.preparation?.blockFactor ??
    null;
  if (file.opened && !active.matches) {
    blockFactor = null;
  }
  const preferBlocks =
    receipt !== undefined &&
    !file.opened &&
    !active.frame.hd &&
    flow.replacementId === null;
  const palette = hasPalette(active.preparation);
  const lens = previewLens(flow.lens, blockFactor, palette, preferBlocks);
  return {
    ...active,
    baseline,
    blockFactor,
    palette,
    lens,
    footer: previewNote(
      active.frame,
      flow,
      active.preparation,
      lens,
      blockFactor,
      active.revision,
      active.idLabel
    ),
  };
}

export type ExportMedia = ReturnType<typeof useExportMedia>;
