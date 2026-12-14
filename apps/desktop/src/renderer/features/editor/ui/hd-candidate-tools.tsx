import type { Candidate, HdResizeRecipe } from "@gameartcraft/contracts";
import { TabsList, TabsTrigger } from "@gameartcraft/ui/components/tabs";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { sameSize } from "../../image-viewer/ui/hd-delivery-summary";
import { BackgroundRemoval } from "./background";
import { EditorToolPanel, EditorToolTabs } from "./editor-tool-tabs";
import { HdResizeControls } from "./hd-resize";
import { ManualCleanup } from "./manual-cleanup";

export function HdCandidateTools({
  editing,
  records,
  projectId,
  candidate,
  target,
  renderApproval,
  revision = false,
  optionalTools,
}: {
  editing: CoreQueryUtils["editing"];
  records: Pick<CoreQueryUtils["library"], "record">;
  projectId: string;
  candidate: Candidate;
  target?: HdResizeRecipe["targetSize"];
  renderApproval: (candidate: Candidate, png: string) => ReactNode;
  revision?: boolean;
  /** Pixel art tools that apply only when the user picks them. */
  optionalTools?: { value: string; label: string; panel: ReactNode }[];
}) {
  const record = useQuery(
    records.record.queryOptions({
      input: { projectId, resultId: candidate.resultId },
      networkMode: "always",
      retry: false,
    })
  );
  const sourceSize = record.data?.hdDelivery?.sourceSize;
  const prepare = (input: Candidate) => {
    if (record.isError || (record.isSuccess && sourceSize === undefined)) {
      return <p role="alert">Could not verify Source Size for HD delivery.</p>;
    }
    if (sourceSize === undefined) {
      return <output>Reading Source Size…</output>;
    }
    return (
      <HdResizeControls
        key={input.resultId}
        editing={editing}
        projectId={projectId}
        candidate={input}
        sourceSize={sourceSize}
        initialTarget={target}
        renderApproval={renderApproval}
      />
    );
  };
  const approvalAtCurrentSize = (input: Candidate, png: string): ReactNode =>
    target === undefined || sameSize(input, target)
      ? renderApproval(input, png)
      : null;
  const cleanup = (input: Candidate) => (
    <ManualCleanup
      editing={editing}
      projectId={projectId}
      candidate={input}
      smooth
      renderApproval={(saved, png) => (
        <>
          {approvalAtCurrentSize(saved, png)}
          {prepare(saved)}
        </>
      )}
    />
  );
  return (
    <EditorToolTabs defaultValue="background">
      <TabsList aria-label="HD editor tools" className="max-w-full flex-wrap">
        <TabsTrigger value="background">Background & alpha</TabsTrigger>
        <TabsTrigger value="cleanup">Cleanup</TabsTrigger>
        {!revision && <TabsTrigger value="delivery">Target Size</TabsTrigger>}
        {optionalTools?.map(({ value, label }) => (
          <TabsTrigger key={value} value={value}>
            {label}
          </TabsTrigger>
        ))}
      </TabsList>
      <EditorToolPanel value="background">
        <BackgroundRemoval
          editing={editing}
          projectId={projectId}
          candidate={candidate}
          preserveGradients
          revision={revision}
          focused
          renderResult={(saved, png) => (
            <>
              {approvalAtCurrentSize(saved, png)}
              {cleanup(saved)}
              {prepare(saved)}
            </>
          )}
        />
      </EditorToolPanel>
      <EditorToolPanel value="cleanup">{cleanup(candidate)}</EditorToolPanel>
      {!revision && (
        <EditorToolPanel value="delivery">{prepare(candidate)}</EditorToolPanel>
      )}
      {optionalTools?.map(({ value, panel }) => (
        <EditorToolPanel key={value} value={value}>
          {panel}
        </EditorToolPanel>
      ))}
    </EditorToolTabs>
  );
}
