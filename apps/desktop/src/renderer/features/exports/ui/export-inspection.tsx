import {
  exportInspectionErrors,
  exportInspectionErrorSchema,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  Card,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@gameartcraft/ui/components/card";
import { ORPCError } from "@orpc/client";
import { useMutation } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";
import { ImageViewer } from "../../image-viewer/ui/image-viewer";

export function ExportInspection({
  exports,
  projectId,
  choosePng,
}: {
  exports: CoreQueryUtils["exports"];
  projectId: string;
  choosePng: () => Promise<string | null>;
}) {
  const inspection = useMutation({
    networkMode: "always",
    gcTime: 0,
    mutationFn: async () => {
      const path = await choosePng();
      if (path === null) {
        return null;
      }
      return { path, file: await exports.inspectPng.call({ projectId }) };
    },
  });
  const code = exportInspectionErrorSchema.safeParse(
    inspection.error instanceof ORPCError ? inspection.error.code : undefined
  );
  return (
    <Card>
      <CardHeader>
        <CardTitle>
          <h2>Export file inspection</h2>
        </CardTitle>
        <CardDescription>
          Reopen a delivered PNG at its actual size. This reads the current file
          without importing or changing it.
        </CardDescription>
      </CardHeader>
      <CardContent className="space-y-3">
        <Button
          disabled={inspection.isPending}
          onClick={() => {
            inspection.mutate();
          }}
        >
          Open exported PNG
        </Button>
        {inspection.isPending && <output>Reading exported PNG…</output>}
        {inspection.isError && (
          <p role="alert">
            {code.success
              ? exportInspectionErrors[code.data].message
              : "Could not open the selected PNG. Try again."}
          </p>
        )}
        {inspection.isSuccess && inspection.data !== null && (
          <div className="min-w-0 space-y-2">
            <p className="font-mono break-all">{inspection.data.path}</p>
            <p>Source Size: Unknown</p>
            <p>Revision Target Size: Unknown</p>
            <ImageViewer
              label="Export file"
              canvasLabel="Export file preview"
              identity={inspection.data.path}
              width={inspection.data.file.width}
              height={inspection.data.file.height}
              src={inspection.data.file.preview}
              initialZoom={1}
            />
          </div>
        )}
      </CardContent>
    </Card>
  );
}
