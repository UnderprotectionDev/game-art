// Throwaway state workbench: the Image Editor inspector, per tool, with the
// real local core. Needs an open project with an imported 1024 px pixel-art
// PNG and an imported HD PNG (the audit spec imports both first).
import type { Candidate } from "@gameartcraft/contracts";
import { useQuery } from "@tanstack/react-query";
import { useEffect, useState } from "react";

import type { CoreQueryUtils } from "../../../ipc/client";
import { subscribeToCore } from "../../../ipc/client";
import { CandidateApproval } from "../../candidates/ui/candidate-approval";
import type { EditorTool } from "../../editor/store/editor-store";
import { shortId } from "../../editor/ui/workspace/editor-env";
import { EditorWorkspace } from "../../editor/ui/workspace/editor-workspace";
import { withoutHash } from "../hash";
import { click, fill, find, staticAction, tick } from "../play";
import type { Scene, StateDef } from "../workbench";

function useRealCore() {
  const [orpc, setOrpc] = useState<CoreQueryUtils>();
  useEffect(() => {
    let unsubscribe: (() => void) | undefined;
    const restore = withoutHash(() => {
      unsubscribe = subscribeToCore((next) => {
        if (typeof next !== "string") {
          restore();
          setOrpc(next);
        }
      });
    });
    return () => {
      unsubscribe?.();
      restore();
    };
  }, []);
  return orpc;
}

// Imports by width: 128 px knight with alpha, 160 px opaque knight, 1024 HD.
type Kind = boolean | "opaque";
function pick(imports: Candidate[], kind: Kind) {
  const sorted = imports.toSorted((a, b) => a.width - b.width);
  if (kind === true) {
    return sorted.at(-1);
  }
  return kind === "opaque" ? sorted[1] : sorted[0];
}

function Editor({
  orpc,
  tool,
  kind,
}: {
  orpc: CoreQueryUtils;
  tool: EditorTool;
  kind: Kind;
}) {
  const hd = kind === true;
  const project = useQuery(orpc.projects.current.queryOptions());
  const projectId = project.data?.id;
  const imports = useQuery(
    orpc.assets.listImports.queryOptions({
      input: { projectId: projectId ?? "" },
      enabled: projectId !== undefined,
    })
  );
  const input =
    imports.data === undefined ? undefined : pick(imports.data, kind);
  if (projectId === undefined || input === undefined) {
    return (
      <output style={{ padding: 24 }}>
        Open a project with imported PNGs to see the editor states.
      </output>
    );
  }
  const label = shortId("C", input.resultId);
  return (
    <div className="library-editor-surface">
      <EditorWorkspace
        surface="library"
        editing={orpc.editing}
        styles={orpc.styles}
        assets={orpc.assets}
        catalog={orpc.library}
        projectId={projectId}
        online
        approvedCandidateIds={new Set()}
        input={input}
        identity={{
          breadcrumb: `Library › ${hd ? "Cliffside castle key art" : "Knight hero idle"} › Candidate`,
          title: hd ? "Edit Cliffside castle key art" : "Edit Knight hero idle",
          subtitle: hd ? "HD Candidate" : "Imported Candidate",
          inputLabel: label,
          kind: "candidate",
        }}
        hd={hd}
        target={hd ? undefined : { width: 32, height: 32 }}
        initialTool={tool}
        onBack={staticAction}
        renderApproval={(result, png, _origin, options) => (
          <CandidateApproval
            {...options}
            assets={orpc.assets}
            projects={orpc.projects}
            catalog={orpc.library}
            projectId={projectId}
            candidate={result}
            png={png}
            location="local edit"
            triggerLabel={`Keep ${shortId("C", result.resultId)}`}
            triggerVariant="default"
            triggerClassName="editor-approve"
          />
        )}
      />
    </div>
  );
}

function Real({ tool, hd }: { tool: EditorTool; hd: Kind }) {
  const orpc = useRealCore();
  return orpc === undefined ? (
    <output style={{ padding: 24 }}>Connecting to the local worker…</output>
  ) : (
    <Editor orpc={orpc} tool={tool} kind={hd} />
  );
}

const ready = async (root: HTMLElement) => {
  await find(root, ".editor-inspector", undefined, 15_000);
  await tick(600);
};

const state = (
  group: string,
  id: string,
  label: string,
  tool: EditorTool,
  hd: Kind = false,
  play?: (root: HTMLElement) => Promise<void>
): StateDef => ({
  id,
  label,
  group,
  render: () => <Real tool={tool} hd={hd} />,
  play: async (root) => {
    await ready(root);
    await play?.(root);
    await tick(600);
  },
});

export const editorScene: Scene = {
  id: "editor",
  title: "Image Editor inspector",
  width: 1440,
  height: 818,
  states: [
    state("Pixel art", "inspect", "Inspect", "inspect"),
    state("Pixel art", "grid", "Grid", "grid"),
    state("Pixel art", "scale", "Scale", "scale"),
    state("Pixel art", "cutout", "Cutout", "cutout"),
    state("Pixel art", "alpha", "Alpha", "alpha"),
    state("Pixel art", "palette", "Palette", "palette"),
    state("Pixel art", "eraser", "Eraser", "eraser"),
    state("Pixel art", "variant", "Color variant", "variant"),
    state("Opaque pixel art", "opaque-cutout", "Cutout", "cutout", "opaque"),
    state("Opaque pixel art", "opaque-alpha", "Alpha", "alpha", "opaque"),
    state("HD", "hd-inspect", "Inspect", "inspect", true),
    state("HD", "hd-size", "HD size", "hd", true),
    state("HD", "hd-cutout", "Cutout", "cutout", true),
    state("HD", "hd-alpha", "Alpha", "alpha", true),
    state("HD", "hd-eraser", "Eraser", "eraser", true),
    state(
      "Draft",
      "scale-draft",
      "Scale changed",
      "scale",
      false,
      async (root) => {
        await click(root, '[aria-label="Increase factor"]');
      }
    ),
    state(
      "Draft",
      "grid-draft",
      "Grid pitch changed",
      "grid",
      false,
      async (root) => {
        await fill(root, "Grid pitch X", "4.5");
      }
    ),
    state(
      "Draft",
      "cutout-draft",
      "Cutout tolerance changed",
      "cutout",
      "opaque",
      async (root) => {
        await fill(root, "Color distance", "48");
      }
    ),
    state(
      "Draft",
      "alpha-draft",
      "Alpha cutoff changed",
      "alpha",
      false,
      async (root) => {
        await fill(root, "Alpha cutoff (0–255)", "200");
      }
    ),
  ],
};
