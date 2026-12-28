import {
  paletteLockErrors,
  paletteLockErrorSchema,
  paletteRemapErrors,
  paletteRemapErrorSchema,
} from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import {
  NativeSelect,
  NativeSelectOption,
} from "@gameartcraft/ui/components/native-select";
import { Switch } from "@gameartcraft/ui/components/switch";
import { ORPCError } from "@orpc/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useCallback, useId, useMemo } from "react";
import type { ReactNode } from "react";

import type { AttachCanvasInteraction } from "../../../image-viewer/canvas/grid-canvas";
import { drawPixelOutline } from "../../canvas/pixel-outline";
import {
  colorChanges,
  offPalette,
  offPaletteCount,
  offPalettePixels,
} from "../../canvas/pixel-stats";
import type { PixelStats } from "../../canvas/pixel-stats";
import { selectTool } from "../../store/editor-store";
import { savedPalette } from "./chosen-palette";
import { useReportUnapplied } from "./draft-guard";
import {
  didSave,
  useEditorSave,
  useEditorCurrent,
  usePixelStats,
  useResultImage,
} from "./editor-current";
import { dims, useEditorEnv, useResultLabel } from "./editor-env";
import { EditorFrame } from "./editor-frame";
import type { StagePane, StageStatus, TrueSizeImage } from "./editor-frame";
import {
  ActionButton,
  Hint,
  InspectorActions,
  InspectorPanel,
  InspectorSection,
  Notice,
} from "./inspector-kit";
import { useToolSettings } from "./tool-settings";

import "./palette-variant.css";

interface PaletteDraft {
  lock: boolean;
  view: "audit" | "remap";
  /** Outline off-palette pixels on the After canvas. */
  showPixels: boolean;
}

interface Palette {
  id: string;
  name: string;
  colors: string[];
}

function lockMessage(error: unknown, fallback: string) {
  const code = paletteLockErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? paletteLockErrors[code.data].message : fallback;
}

function remapMessage(error: unknown, fallback: string) {
  const code = paletteRemapErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? paletteRemapErrors[code.data].message : fallback;
}

/** Only another size helps: these pixels cannot be edited yet. */
function needsSize(error: unknown) {
  return error instanceof ORPCError && error.code === "PREPARATION_REQUIRED";
}

function count(value: number, noun: string) {
  return `${value.toLocaleString("en-US")} ${noun}${value === 1 ? "" : "s"}`;
}

function PaletteSwatches({ palette }: { palette: Palette }) {
  return (
    <ul
      className="editor-palette-swatches"
      aria-label={`${palette.name} colors`}
    >
      {palette.colors.map((color) => (
        <li
          key={color}
          className="editor-palette-swatch"
          title={color.toUpperCase()}
          style={{ backgroundColor: color }}
        />
      ))}
    </ul>
  );
}

function PalettePicker({
  palettes,
  palette,
  unavailableId,
  disabled,
  onChange,
}: {
  palettes: readonly Palette[];
  palette: Palette | undefined;
  unavailableId: string | null;
  disabled: boolean;
  onChange: (id: string) => void;
}) {
  const id = useId();
  // A palette saved with the image stays listed when its file is unusable.
  const options =
    palette === undefined || palettes.some((option) => option.id === palette.id)
      ? palettes
      : [palette, ...palettes];
  return (
    <div className="editor-palette-select">
      <label htmlFor={id} className="sr-only">
        Palette
      </label>
      <NativeSelect
        id={id}
        value={palette?.id ?? unavailableId ?? ""}
        disabled={disabled || palettes.length === 0}
        onChange={(event) => {
          onChange(event.target.value);
        }}
      >
        {unavailableId !== null && (
          <NativeSelectOption value={unavailableId}>
            Unavailable palette
          </NativeSelectOption>
        )}
        {palettes.length === 0 && unavailableId === null && (
          <NativeSelectOption value="">No saved palettes</NativeSelectOption>
        )}
        {options.map((option) => (
          <NativeSelectOption key={option.id} value={option.id}>
            {option.name} · {count(option.colors.length, "color")}
          </NativeSelectOption>
        ))}
      </NativeSelect>
      {palette !== undefined && (
        <span className="editor-palette-select-face" aria-hidden="true">
          <b>{palette.name}</b>
          <small>{count(palette.colors.length, "color")}</small>
        </span>
      )}
    </div>
  );
}

function LockSwitch({
  checked,
  disabled,
  onChange,
}: {
  checked: boolean;
  disabled: boolean;
  onChange: (checked: boolean) => void;
}) {
  const id = useId();
  return (
    <div className="editor-palette-toggle">
      <label htmlFor={id}>
        <b>Palette Lock</b>
      </label>
      <Switch
        id={id}
        checked={checked}
        disabled={disabled}
        onCheckedChange={(next) => {
          onChange(next);
        }}
      />
    </div>
  );
}

/** Outlines every visible pixel whose color is outside the palette, drawn
 * over the After canvas; the image itself is unchanged. */
function useOffPaletteOverlay(
  stats: PixelStats | undefined,
  colors: readonly string[] | undefined,
  enabled: boolean
) {
  const attach = useCallback<AttachCanvasInteraction>(
    (canvas) => {
      const indices =
        stats === undefined || colors === undefined
          ? []
          : offPalettePixels(stats, colors);
      canvas.dataset.editorPaletteOverlay = "true";
      return {
        draw: (ctx) => {
          if (stats === undefined || indices.length === 0) {
            return;
          }
          drawPixelOutline(ctx, canvas, stats.width, indices);
        },
        disconnect: () => {
          delete canvas.dataset.editorPaletteOverlay;
        },
      };
    },
    [stats, colors]
  );
  return enabled && stats !== undefined && colors !== undefined
    ? attach
    : undefined;
}

/** Counts from the decoded input and remap preview pixels. */
function usePaletteStats(
  input: string | undefined,
  remapped: string | undefined,
  palette: Palette | undefined
) {
  const stats = usePixelStats(input).data;
  const remapStats = usePixelStats(remapped).data;
  const colors = palette?.colors;
  const outside = useMemo(() => {
    const rows =
      stats === undefined || colors === undefined
        ? undefined
        : offPalette(stats, colors);
    return rows === undefined
      ? undefined
      : { count: rows.length, rows: rows.slice(0, shownColors) };
  }, [stats, colors]);
  return {
    stats,
    remapStats,
    outside,
    changes:
      stats === undefined || remapStats === undefined
        ? null
        : colorChanges(stats.pixels, remapStats.pixels),
  };
}

const noPalette = "00000000-0000-0000-0000-000000000000";

function useAuditPalette(
  env: ReturnType<typeof useEditorEnv>,
  resultId: string,
  saved: readonly Palette[] | undefined,
  paletteId: string | null
) {
  const { projectId } = env;
  const record = useQuery(
    env.catalog.record.queryOptions({
      input: { projectId, resultId },
      networkMode: "always",
      retry: false,
    })
  );
  const snapshot = useMemo(() => savedPalette(record.data), [record.data]);
  const available: readonly Palette[] = saved ?? [];
  const palette =
    paletteId === null
      ? (snapshot?.palette ?? available[0])
      : available.find((option) => option.id === paletteId);
  return { snapshot, available, palette };
}

function usePaletteTool() {
  const env = useEditorEnv();
  const { editing, styles, assets, projectId } = env;
  const { result } = useEditorCurrent();
  const resultLabel = useResultLabel(result);
  const cache = useQueryClient();
  const [paletteId, setPaletteId] = useToolSettings("palette");
  const draft = useCreateStore<PaletteDraft>({
    lock: false,
    view: "audit",
    showPixels: false,
  });
  const local = useSelector(draft);
  const state = { ...local, paletteId: paletteId ?? null };
  const palettes = useQuery(
    styles.listPalettes.queryOptions({
      input: { projectId },
      retry: false,
      networkMode: "always",
    })
  );
  const { snapshot, available, palette } = useAuditPalette(
    env,
    result.resultId,
    palettes.data?.palettes,
    state.paletteId
  );
  const current = useResultImage(result);
  const imports = useQuery(
    assets.listImports.queryOptions({
      input: { projectId },
      retry: false,
      networkMode: "always",
    })
  );
  const lockable =
    imports.data?.some((entry) => entry.resultId === result.resultId) === true;
  const remapping = state.view === "remap" && palette !== undefined;
  const remapInput = {
    projectId,
    resultId: result.resultId,
    paletteId: palette?.id ?? noPalette,
  };
  const remapOptions = editing.previewPaletteRemap.queryOptions({
    input: remapInput,
    enabled: remapping,
    retry: false,
    networkMode: "always",
    refetchOnMount: "always",
    staleTime: 0,
    gcTime: 0,
  });
  const preview = useQuery({
    ...remapOptions,
    // A palette edited under the same id must preview its new colors.
    queryKey: [...remapOptions.queryKey, palette?.colors],
  });
  const resetDraft = () => {
    setPaletteId(undefined);
    draft.setState(() => ({
      lock: false,
      view: "audit",
      showPixels: false,
    }));
  };
  const applyLock = useEditorSave(
    editing.applyPaletteLock.mutationOptions({
      retry: false,
      networkMode: "always",
    }),
    (data) => ({
      tool: "palette",
      label: `Palette Lock · ${data.palette?.name ?? "off"}`,
      result: data.candidate,
    }),
    () => {
      resetDraft();
      void cache.invalidateQueries({
        queryKey: editing.listPaletteLockResults.key(),
      });
    }
  );
  const applyRemap = useEditorSave(
    editing.applyPaletteRemap.mutationOptions({
      retry: false,
      networkMode: "always",
    }),
    (data) => ({
      tool: "palette",
      label: `Remap · ${data.palette.name}`,
      result: data.candidate,
    }),
    () => {
      resetDraft();
      void cache.invalidateQueries({
        queryKey: editing.listPaletteRemapResults.key(),
      });
    }
  );
  const stale =
    applyRemap.error instanceof ORPCError &&
    applyRemap.error.code === "STALE_PREVIEW";
  const remap =
    remapping &&
    preview.isFetchedAfterMount &&
    preview.isSuccess &&
    !preview.isFetching &&
    !stale
      ? preview.data
      : undefined;
  const { stats, remapStats, outside, changes } = usePaletteStats(
    current.data,
    remap?.afterPng,
    palette
  );
  const overlay = useOffPaletteOverlay(
    stats,
    palette?.colors,
    state.showPixels && !remapping
  );
  const saveRemap = async () =>
    remap?.changed === true &&
    (await didSave(
      async () =>
        await applyRemap.mutateAsync({
          remap: remapInput,
          expectedSha256: remap.sha256,
        })
    ));
  return {
    env,
    result,
    state,
    palettes,
    available,
    palette,
    current,
    remapping,
    snapshot,
    lockable,
    preview,
    remap,
    stats,
    remapStats,
    outside,
    changes,
    overlay,
    stale,
    applyLock,
    applyRemap,
    pending: applyLock.saving,
    resultLabel,
    paletteName: palette?.name ?? "No palette",
    set: ({ paletteId: nextPaletteId, ...patch }: Partial<typeof state>) => {
      applyLock.reset();
      applyRemap.reset();
      if (nextPaletteId !== undefined) {
        setPaletteId(nextPaletteId ?? undefined);
      }
      draft.setState((previous) => ({ ...previous, ...patch }));
    },
    handleShowPixels: () => {
      const next = !state.showPixels;
      draft.setState((previous) => ({ ...previous, showPixels: next }));
      // The outline draws on After; Before alone would hide it.
      if (next) {
        env.store.setState((previous) =>
          previous.compare === "before"
            ? { ...previous, compare: "after" }
            : previous
        );
      }
    },
    handleSaveLock: () => {
      if (palette !== undefined) {
        applyLock.mutate({ ...remapInput, paletteId: palette.id });
      }
    },
    saveRemap,
    handleSaveRemap: () => {
      void saveRemap();
    },
  };
}

type PaletteController = ReturnType<typeof usePaletteTool>;

const shownColors = 3;

function hexLabel(color: string) {
  return color.toUpperCase();
}

function CheckRows({
  label,
  rows,
}: {
  label: string;
  rows: readonly (readonly [string, string])[];
}) {
  return (
    <dl className="editor-palette-check" aria-label={label}>
      {rows.map(([name, value]) => (
        <div key={name}>
          <dt>{name}</dt>
          <dd>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

function ColorChip({ color }: { color: string }) {
  return (
    <span className="editor-palette-chip">
      <span style={{ backgroundColor: color }} />
      <span>{hexLabel(color)}</span>
    </span>
  );
}

function currentPane(
  c: PaletteController,
  role: "Before" | "After"
): StagePane {
  const { current, result, resultLabel, env, remapping, stats } = c;
  let caption = [resultLabel, dims(result)];
  if (remapping && role === "Before") {
    caption =
      stats === undefined
        ? ["Input"]
        : ["Input", count(stats.colors.size, "color")];
  } else if (role === "After") {
    caption = [resultLabel, "palette audit", dims(result)];
  }
  if (!current.isSuccess) {
    return {
      role,
      caption,
      message: current.isError
        ? "Result preview unavailable."
        : "Reading image…",
      alert: current.isError,
    };
  }
  return {
    role,
    caption,
    canvasLabel: `${resultLabel} ${role === "Before" ? "before palette" : "current colors"}`,
    src: current.data,
    width: result.width,
    height: result.height,
    identity: result.resultId,
    smooth: env.hd,
    pixelGrid: !env.hd,
    attachInteraction: role === "After" ? c.overlay : undefined,
  };
}

function remapPane(c: PaletteController): StagePane {
  const { remap, preview, result, paletteName, palette, env, remapStats } = c;
  const caption =
    remapStats === undefined
      ? ["Preview"]
      : ["Preview", count(remapStats.colors.size, "color")];
  if (remap === undefined) {
    return {
      role: "After",
      caption,
      message: preview.isError
        ? remapMessage(preview.error, "Could not preview the palette remap.")
        : "Calculating palette remap…",
      alert: preview.isError,
    };
  }
  return {
    role: "After",
    caption,
    canvasLabel: `Remapped to ${paletteName}`,
    src: remap.afterPng,
    width: result.width,
    height: result.height,
    identity: `${result.resultId}-remap-${palette?.id ?? noPalette}`,
    smooth: env.hd,
    pixelGrid: !env.hd,
  };
}

function auditStatus(c: PaletteController): StageStatus {
  const { palette, state, outside } = c;
  if (palette === undefined && state.paletteId !== null) {
    return {
      tone: "danger",
      title: "Palette · selected palette unavailable",
      detail: "Choose another saved palette",
    };
  }
  if (palette === undefined) {
    return {
      tone: "warning",
      title: "Palette · no saved palette",
      detail: "Create one to audit or remap colors",
    };
  }
  const detail = state.lock
    ? "Palette Lock on · saving creates a new Candidate"
    : "Remap changes colors only when you apply it";
  if (outside === undefined) {
    return {
      tone: "data",
      title: `Palette · ${palette.name} · ${count(palette.colors.length, "color")}`,
      detail,
    };
  }
  if (outside.count > 0) {
    return {
      tone: "warning",
      title: `${count(outside.count, "color")} outside palette`,
      detail,
    };
  }
  return {
    tone: "success",
    title: "Palette · all colors in palette",
    detail,
  };
}

function remapOutside(c: PaletteController) {
  return c.remapStats === undefined || c.palette === undefined
    ? undefined
    : offPaletteCount(c.remapStats, c.palette.colors);
}

function paletteStatus(c: PaletteController): StageStatus {
  const { applyLock, applyRemap, remapping, preview, remap, paletteName } = c;
  if (applyLock.isPending || applyRemap.isPending) {
    return {
      tone: "muted",
      title: applyLock.isPending ? "Saving Palette Lock…" : "Saving remap…",
      detail: "A new Candidate is being written",
    };
  }
  if (!remapping) {
    return auditStatus(c);
  }
  if (preview.isError) {
    const unprepared = needsSize(preview.error);
    return {
      tone: unprepared ? "warning" : "danger",
      title: unprepared ? "Set the size first" : "Remap preview unavailable",
      detail: remapMessage(preview.error, "Preview again to retry"),
    };
  }
  if (remap === undefined) {
    return {
      tone: "muted",
      title: "Remap preview",
      detail: "Calculating nearest palette colors…",
    };
  }
  if (!remap.changed) {
    return {
      tone: "success",
      title: "No colors change",
      detail: `Visible colors already match ${paletteName}`,
    };
  }
  const off = remapOutside(c);
  const detail =
    c.changes === null
      ? `Nearest ${paletteName} color per pixel · transparency kept`
      : `Alpha ${c.changes.alphaChanged === 0 ? "unchanged" : "changed"} · ${count(c.changes.affected, "pixel")} recolored`;
  if (off !== undefined && off > 0) {
    return {
      tone: "warning",
      title: `Remap preview · ${count(off, "color")} outside palette`,
      detail,
    };
  }
  return {
    tone: "success",
    title: "Remap preview · all colors in palette",
    detail,
  };
}

function SaveError({ c }: { c: PaletteController }) {
  const { applyLock, applyRemap } = c;
  if (applyLock.isError) {
    return (
      <Notice tone="danger" title="Could not save" role="alert">
        {lockMessage(
          applyLock.error,
          "Could not save the palette lock result."
        )}
      </Notice>
    );
  }
  if (applyRemap.isError) {
    return (
      <Notice tone="danger" title="Could not save" role="alert">
        {remapMessage(
          applyRemap.error,
          "Could not save the remapped candidate."
        )}
      </Notice>
    );
  }
  return null;
}

function PaletteSection({
  c,
  children,
}: {
  c: PaletteController;
  children?: ReactNode;
}) {
  const { palettes, available, palette, pending, set, state } = c;
  const unavailableId = palette === undefined ? state.paletteId : null;
  return (
    <InspectorSection label="PALETTE" rule="none">
      {!palettes.isFetchedAfterMount && <Hint>Reading saved palettes…</Hint>}
      {palettes.isError && (
        <Notice tone="danger" title="Palettes unavailable" role="alert">
          Could not read saved palettes.
        </Notice>
      )}
      {unavailableId !== null && palettes.isFetchedAfterMount && (
        <Notice tone="danger" title="Selected Palette unavailable" role="alert">
          Choose another saved palette to lock or remap colors.
        </Notice>
      )}
      <PalettePicker
        palettes={available}
        palette={palette}
        unavailableId={unavailableId}
        disabled={pending}
        onChange={(id) => {
          set({ paletteId: id });
        }}
      />
      {palette !== undefined && <PaletteSwatches palette={palette} />}
      {children}
    </InspectorSection>
  );
}

function PaletteCheck({ c }: { c: PaletteController }) {
  const { palette, stats, outside } = c;
  if (palette === undefined) {
    return null;
  }
  return (
    <>
      <CheckRows
        label="Palette check"
        rows={[
          [
            "Visible colors",
            stats === undefined
              ? "—"
              : stats.colors.size.toLocaleString("en-US"),
          ],
          [
            `Outside ${palette.name}`,
            outside === undefined ? "—" : outside.count.toLocaleString("en-US"),
          ],
        ]}
      />
      {outside !== undefined && outside.count > 0 && (
        <ul className="editor-palette-off" aria-label="Colors outside palette">
          {outside.rows.map(({ color, pixels }) => (
            <li key={color}>
              <ColorChip color={color} />
              <span>{pixels.toLocaleString("en-US")} px · outside</span>
            </li>
          ))}
        </ul>
      )}
      {outside !== undefined && outside.count > shownColors && (
        <Hint>
          {count(outside.count - shownColors, "more color")} outside{" "}
          {palette.name}
        </Hint>
      )}
      {outside !== undefined &&
        (outside.count > 0 ? (
          <Notice tone="warning" title="Palette mismatch">
            Lock is a constraint. Remap is a separate local operation.
          </Notice>
        ) : (
          <Notice tone="success" title="Palette match">
            Every visible color is in {palette.name}.
          </Notice>
        ))}
    </>
  );
}

function NoSavedPalette() {
  return (
    <Notice tone="muted" title="No saved palette">
      Palettes live in Art Direction. Saving one brings you back here.
    </Notice>
  );
}

function LockHints({ c }: { c: PaletteController }) {
  const missing = c.palette === undefined;
  return (
    <>
      {c.snapshot && (
        <Hint>
          {c.snapshot.label} · {c.snapshot.palette.name}
        </Hint>
      )}
      {!missing && !c.lockable && c.snapshot?.locked !== true && (
        <Hint>
          Palette Lock is available on an imported PNG before other edits.
        </Hint>
      )}
    </>
  );
}

function NewPaletteAction() {
  const { onNewPalette } = useEditorEnv();
  return onNewPalette === undefined ? null : (
    <ActionButton onClick={onNewPalette}>New palette…</ActionButton>
  );
}

function AuditActions({ c }: { c: PaletteController }) {
  const { palette, pending, state, set, outside } = c;
  const missing = palette === undefined;
  return (
    <div className="editor-palette-actions">
      <ActionButton
        variant="secondary"
        aria-pressed={state.showPixels}
        disabled={outside === undefined || outside.count === 0}
        onClick={c.handleShowPixels}
      >
        Show pixels
      </ActionButton>
      <ActionButton
        disabled={
          missing || pending || !c.current.isSuccess || outside?.count === 0
        }
        onClick={() => {
          set({ view: "remap", showPixels: false });
        }}
      >
        Preview remap
      </ActionButton>
      <ActionButton
        variant="secondary"
        disabled={!state.lock || missing || pending || !c.lockable}
        onClick={c.handleSaveLock}
      >
        {c.applyLock.isPending ? "Saving…" : "Apply lock"}
      </ActionButton>
    </div>
  );
}

function AuditInspector({ c }: { c: PaletteController }) {
  const { palettes, palette, pending, state, set } = c;
  const missing = palette === undefined;
  const none = missing && state.paletteId === null && palettes.isSuccess;
  return (
    <InspectorPanel title="Palette" badge="local · color audit">
      <PaletteSection c={c}>
        <LockSwitch
          checked={state.lock || c.snapshot?.locked === true}
          disabled={pending || missing || !c.lockable}
          onChange={(next) => {
            set({ lock: next });
          }}
        />
      </PaletteSection>
      <InspectorSection label="CHECK">
        {none ? <NoSavedPalette /> : <PaletteCheck c={c} />}
        <LockHints c={c} />
        <SaveError c={c} />
      </InspectorSection>
      <InspectorActions>
        {none ? <NewPaletteAction /> : <AuditActions c={c} />}
      </InspectorActions>
    </InspectorPanel>
  );
}

function ColorChanges({ c }: { c: PaletteController }) {
  const { changes, remap, preview } = c;
  if (preview.isError) {
    const unprepared = needsSize(preview.error);
    return (
      <Notice
        tone={unprepared ? "warning" : "danger"}
        title={unprepared ? "Set the size first" : "Remap preview unavailable"}
        role="alert"
      >
        {remapMessage(preview.error, "Could not preview the palette remap.")}
      </Notice>
    );
  }
  if (remap === undefined || changes === null) {
    return <Hint>Calculating color changes…</Hint>;
  }
  return (
    <>
      {changes.changes.length > 0 && (
        <ul className="editor-palette-changes" aria-label="Color changes">
          {changes.changes.slice(0, shownColors).map(({ from, to, pixels }) => (
            <li key={`${from}${to}`} title={`${pixels} px`}>
              <ColorChip color={from} />
              <span className="editor-palette-arrow" aria-hidden="true">
                →
              </span>
              <span className="sr-only">to</span>
              <ColorChip color={to} />
            </li>
          ))}
        </ul>
      )}
      {changes.changes.length > shownColors && (
        <Hint>
          {count(changes.changes.length - shownColors, "more color change")}
        </Hint>
      )}
      <CheckRows
        label="Color change"
        rows={[
          [
            "Affected pixels",
            remap.changed ? changes.affected.toLocaleString("en-US") : "0",
          ],
          ["Alpha", changes.alphaChanged === 0 ? "unchanged" : "changed"],
        ]}
      />
    </>
  );
}

function RemapInspector({ c }: { c: PaletteController }) {
  const { remap, stale, preview, pending, applyRemap, set } = c;
  const ready = remap !== undefined;
  const off = ready ? remapOutside(c) : undefined;
  const unprepared = preview.isError && needsSize(preview.error);
  return (
    <InspectorPanel title="Remap to palette" badge="local · preview">
      <PaletteSection c={c} />
      <InspectorSection label="COLOR CHANGE">
        <ColorChanges c={c} />
      </InspectorSection>
      <InspectorSection label="VALIDATION">
        <CheckRows
          label="Validation"
          rows={[["Off-palette colors", off === undefined ? "—" : String(off)]]}
        />
        {remap?.changed === false && (
          <Hint>
            Visible colors already match {c.paletteName}. No Candidate is
            needed.
          </Hint>
        )}
        {off === 0 && (
          <Hint tone="success">Palette check passed · Source unchanged</Hint>
        )}
        {stale ? (
          <Notice tone="warning" title="Preview changed" role="alert">
            {paletteRemapErrors.STALE_PREVIEW.message}
          </Notice>
        ) : (
          <SaveError c={c} />
        )}
        {((preview.isError && !unprepared) || stale) && (
          <Button
            size="sm"
            variant="secondary"
            disabled={preview.isFetching || pending}
            onClick={() => {
              applyRemap.reset();
              void preview.refetch();
            }}
          >
            Preview again
          </Button>
        )}
      </InspectorSection>
      <InspectorActions>
        <ActionButton
          variant="secondary"
          disabled={pending}
          onClick={() => {
            set({ view: "audit" });
          }}
        >
          Reset
        </ActionButton>
        {unprepared ? (
          <ActionButton
            onClick={() => {
              c.env.store.setState((state) => selectTool(state, "grid"));
            }}
          >
            Open Grid
          </ActionButton>
        ) : (
          <ActionButton
            disabled={remap?.changed !== true || pending}
            onClick={c.handleSaveRemap}
          >
            {applyRemap.isPending ? "Applying remap…" : "Apply remap"}
          </ActionButton>
        )}
      </InspectorActions>
    </InspectorPanel>
  );
}

function DraftActions({ c }: { c: PaletteController }) {
  return (
    <>
      <Button
        size="compact"
        variant="secondary"
        disabled={c.pending}
        onClick={() => {
          c.set({ view: "audit" });
        }}
      >
        Discard draft
      </Button>
      <Button
        size="compact"
        disabled={c.remap?.changed !== true || c.pending}
        onClick={c.handleSaveRemap}
      >
        Save remap Candidate
      </Button>
    </>
  );
}

function trueSize(c: PaletteController): TrueSizeImage | undefined {
  const src = c.remapping ? c.remap?.afterPng : c.current.data;
  if (src === undefined) {
    return undefined;
  }
  return {
    label: c.remapping ? `After · ${dims(c.result)}` : dims(c.result),
    src,
    width: c.result.width,
    height: c.result.height,
    smooth: c.env.hd,
  };
}

// The dock tile has room for one short line.
const shortCount = new Intl.NumberFormat("en-US", {
  notation: "compact",
  maximumFractionDigits: 0,
});

function dockHint({ palette, remapping, outside }: PaletteController) {
  if (palette === undefined || remapping) {
    return palette === undefined ? palette : "Remap";
  }
  return outside === undefined
    ? count(palette.colors.length, "color")
    : `${shortCount.format(outside.count)} off`;
}

export function PaletteTool() {
  const c = usePaletteTool();
  const { remapping } = c;
  const unapplied = remapping && c.remap?.changed === true;
  useReportUnapplied("palette", unapplied);
  return (
    <EditorFrame
      tool="palette"
      status={paletteStatus(c)}
      before={currentPane(c, "Before")}
      after={remapping ? remapPane(c) : currentPane(c, "After")}
      dockHint={dockHint(c)}
      inspector={
        remapping ? <RemapInspector c={c} /> : <AuditInspector c={c} />
      }
      draft={
        remapping
          ? { title: "Draft", detail: `Remap preview · ${c.paletteName}` }
          : undefined
      }
      actions={remapping ? <DraftActions c={c} /> : undefined}
      pending={
        unapplied
          ? {
              kind: "preview",
              label: "a remap preview",
              ready: !c.pending,
              apply: c.saveRemap,
            }
          : undefined
      }
      trueSize={trueSize(c)}
    />
  );
}
