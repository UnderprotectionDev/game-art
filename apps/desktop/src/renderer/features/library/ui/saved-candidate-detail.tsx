import type { Gallery } from "@gameartcraft/contracts";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { CandidateDetails } from "../../candidates/ui/imported-candidate-detail";
import { useGalleryPreview } from "./gallery-preview";

export function SavedCandidateDetail({
  catalog,
  projectId,
  candidate,
  approved = false,
  renderApproval,
}: {
  catalog: CoreQueryUtils["library"];
  projectId: string;
  candidate: Gallery["candidates"][number];
  approved?: boolean;
  renderApproval?: (png: string) => ReactNode;
}) {
  const preview = useGalleryPreview(
    catalog,
    projectId,
    candidate.result.resultId
  );
  return (
    <CandidateDetails
      candidate={candidate.result}
      preview={preview}
      approved={approved}
      saved={candidate}
      renderApproval={renderApproval}
    />
  );
}
