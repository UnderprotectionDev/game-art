import type { Candidate, Project } from "@gameartcraft/contracts";
import {
  Tabs,
  TabsContent,
  TabsList,
  TabsTrigger,
} from "@gameartcraft/ui/components/tabs";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import type { ReactNode } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { PngImport } from "../../candidates/ui/png-import";
import { RevisionCorrections } from "../../candidates/ui/revision-corrections";
import { BackgroundRemoval } from "../../editor/ui/background";
import { ColorVariant } from "../../editor/ui/color-variant";
import {
  EditorToolPanel,
  EditorToolTabs,
} from "../../editor/ui/editor-tool-tabs";
import {
  ApprovalWithCleanup,
  ManualCleanup,
} from "../../editor/ui/manual-cleanup";
import { PaletteLock } from "../../editor/ui/palette-lock";
import { PaletteRemap } from "../../editor/ui/palette-remap";
import { PixelGridEditor } from "../../editor/ui/pixel-grid";
import { ExportInspection } from "../../exports/ui/export-inspection";

export function LibraryWorkspace({
  orpc,
  project,
  approvedCandidateIds,
  renderSavedApproval,
  renderOriginalApproval,
  choosePng,
  chooseExport,
}: {
  orpc: CoreQueryUtils;
  project: Project;
  approvedCandidateIds: ReadonlySet<string>;
  renderSavedApproval: (candidate: Candidate, png: string) => ReactNode;
  renderOriginalApproval: (candidate: Candidate, png: string) => ReactNode;
  choosePng: () => Promise<string | null>;
  chooseExport: () => Promise<string | null>;
}) {
  // Only navigation is stored here. Candidate/Revision contents and eligibility
  // continue to be derived from the core's verified reads.
  const navigation = useCreateStore({ section: "candidates" });
  const section = useSelector(navigation, (state) => state.section);
  const selectSection = (value: string) => {
    navigation.setState(() => ({ section: value }));
  };
  const renderEditableApproval = (candidate: Candidate, png: string) => (
    <ApprovalWithCleanup
      editing={orpc.editing}
      projectId={project.id}
      candidate={candidate}
      png={png}
      renderApproval={renderSavedApproval}
    />
  );
  return (
    <section
      className="mx-auto max-w-[1100px] space-y-3"
      aria-labelledby="library-heading"
    >
      <header className="space-y-1">
        <h1 id="library-heading" className="text-heading-compact font-semibold">
          Library
        </h1>
        <p className="text-label text-workbench-muted-text">
          Import a PNG or open a saved image. Local editing does not require AI.
        </p>
      </header>
      <PngImport
        assets={orpc.assets}
        projectId={project.id}
        choosePng={choosePng}
        renderCandidateApproval={renderOriginalApproval}
        approvedCandidateIds={approvedCandidateIds}
        onImported={() => {
          selectSection("candidates");
        }}
        renderLayout={(action, candidates) => (
          <Tabs
            value={section}
            onValueChange={(value) => {
              if (typeof value === "string") {
                selectSection(value);
              }
            }}
            className="min-w-0 gap-3"
          >
            <div className="border-workbench-divider bg-workbench-background sticky top-14 z-10 flex flex-wrap items-center justify-between gap-2 border-b py-2">
              {action}
              <TabsList
                aria-label="Library sections"
                className="max-w-full flex-wrap"
              >
                <TabsTrigger value="candidates">Candidates</TabsTrigger>
                <TabsTrigger value="revisions">Revisions</TabsTrigger>
                <TabsTrigger value="inspection">Inspect PNG</TabsTrigger>
              </TabsList>
            </div>
            <TabsContent value="candidates">{candidates}</TabsContent>
            <TabsContent value="revisions">
              <RevisionCorrections
                orpc={orpc}
                project={project}
                approvedCandidateIds={approvedCandidateIds}
              />
            </TabsContent>
            <TabsContent value="inspection">
              <ExportInspection
                exports={orpc.exports}
                projectId={project.id}
                choosePng={chooseExport}
              />
            </TabsContent>
          </Tabs>
        )}
        renderCandidateTools={(candidate) => (
          <EditorToolTabs defaultValue="background">
            <TabsList
              aria-label="Candidate editor tools"
              className="max-w-full flex-wrap"
            >
              <TabsTrigger value="background">Background & alpha</TabsTrigger>
              <TabsTrigger value="grid">Pixel grid</TabsTrigger>
              <TabsTrigger value="palette">Palette & color</TabsTrigger>
              <TabsTrigger value="cleanup">Cleanup</TabsTrigger>
            </TabsList>
            <EditorToolPanel value="background">
              <BackgroundRemoval
                editing={orpc.editing}
                projectId={project.id}
                candidate={candidate}
                focused
                renderResult={(saved, png, result) => (
                  <>
                    {result.requiresGridPreparation === true ? (
                      <p className="text-caption text-workbench-muted-text">
                        Prepare the target size before approval.
                      </p>
                    ) : (
                      renderEditableApproval(saved, png)
                    )}
                    <PixelGridEditor
                      editing={orpc.editing}
                      styles={orpc.styles}
                      projectId={project.id}
                      input={saved}
                      renderApproval={renderEditableApproval}
                      approvedCandidateIds={approvedCandidateIds}
                    />
                  </>
                )}
              />
            </EditorToolPanel>
            <EditorToolPanel value="grid">
              <PixelGridEditor
                editing={orpc.editing}
                styles={orpc.styles}
                projectId={project.id}
                input={candidate}
                renderApproval={renderEditableApproval}
                approvedCandidateIds={approvedCandidateIds}
              />
            </EditorToolPanel>
            <EditorToolPanel value="cleanup">
              <ManualCleanup
                editing={orpc.editing}
                projectId={project.id}
                candidate={candidate}
                renderApproval={renderSavedApproval}
              />
            </EditorToolPanel>
            <EditorToolPanel value="palette">
              <PaletteRemap
                editing={orpc.editing}
                styles={orpc.styles}
                projectId={project.id}
                candidate={candidate}
                renderApproval={renderEditableApproval}
              />
              <ColorVariant
                editing={orpc.editing}
                projectId={project.id}
                candidate={candidate}
                renderApproval={renderEditableApproval}
                approvedCandidateIds={approvedCandidateIds}
              />
              <PaletteLock
                editing={orpc.editing}
                styles={orpc.styles}
                projectId={project.id}
                candidate={candidate}
                renderApproval={renderEditableApproval}
              />
            </EditorToolPanel>
          </EditorToolTabs>
        )}
      />
    </section>
  );
}
