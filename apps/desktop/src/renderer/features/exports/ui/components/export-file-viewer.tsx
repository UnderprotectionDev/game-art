import type { InspectedPng, WrittenPng } from "@gameartcraft/contracts";

import { shortId } from "../../../editor/ui/workspace/editor-env";
import { ImageViewer } from "../../../image-viewer/ui/image-viewer";

function exportSize(size: WrittenPng["targetSize"]) {
  return size === null ? "Unknown" : `${size.width} × ${size.height} px`;
}

export function ExportFileViewer({
  path,
  file,
  sourceSize = null,
  targetSize = null,
  smooth = false,
}: {
  path: string;
  file: InspectedPng;
  sourceSize?: WrittenPng["targetSize"];
  targetSize?: WrittenPng["targetSize"];
  smooth?: boolean;
}) {
  return (
    <div className="min-w-0 space-y-2">
      <p className="font-mono break-all">{path}</p>
      {file.receipt && (
        <p title={file.receipt.revision.revisionId}>
          Verified delivery · {shortId("E", file.receipt.exportId)} ·{" "}
          {shortId("R", file.receipt.revision.revisionId)}
        </p>
      )}
      <p>Decoded Size: {exportSize(file)}</p>
      <p>Source Size: {exportSize(file.receipt?.sourceSize ?? sourceSize)}</p>
      <p>
        Revision Target Size:{" "}
        {exportSize(file.receipt?.targetSize ?? targetSize)}
      </p>
      <ImageViewer
        label="Export file"
        canvasLabel="Export file preview"
        identity={path}
        width={file.width}
        height={file.height}
        src={file.preview}
        initialZoom={1}
        smooth={smooth}
      />
    </div>
  );
}
