import { useQuery } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";

export function useGalleryPreview(
  catalog: CoreQueryUtils["library"],
  projectId: string,
  resultId: string,
  artifact?: "source"
) {
  return useQuery(
    catalog.preview.queryOptions({
      input: artifact
        ? { projectId, resultId, artifact }
        : { projectId, resultId },
      retry: false,
      networkMode: "always",
    })
  );
}
