import type { Candidate } from "@gameartcraft/contracts";
import { useQuery } from "@tanstack/react-query";

import type { CoreQueryUtils } from "../../../ipc/client";

function previewOptions(
  catalog: CoreQueryUtils["library"],
  projectId: string,
  resultId: string,
  artifact?: "source",
  enabled = true
) {
  return catalog.preview.queryOptions({
    input: artifact
      ? { projectId, resultId, artifact }
      : { projectId, resultId },
    enabled,
    retry: false,
    networkMode: "always",
  });
}

export function useGalleryPreview(
  catalog: CoreQueryUtils["library"],
  projectId: string,
  resultId: string,
  artifact?: "source",
  enabled = true
) {
  return useQuery(
    previewOptions(catalog, projectId, resultId, artifact, enabled)
  );
}

export function useGalleryThumbnail(
  catalog: CoreQueryUtils["library"],
  projectId: string,
  { resultId, sha256 }: Pick<Candidate, "resultId" | "sha256">
) {
  const options = previewOptions(catalog, projectId, resultId);
  return useQuery({
    ...options,
    queryKey: [...options.queryKey, sha256],
    staleTime: 5 * 60 * 1000,
  });
}
