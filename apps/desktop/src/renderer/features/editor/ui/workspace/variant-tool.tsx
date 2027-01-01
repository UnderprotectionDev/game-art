import {
  colorVariantErrors,
  colorVariantErrorSchema,
  colorVariantInputSchema,
} from "@gameartcraft/contracts";
import type {
  Candidate,
  ColorVariantInput,
  Palette,
} from "@gameartcraft/contracts";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@gameartcraft/ui/components/alert-dialog";
import { Button } from "@gameartcraft/ui/components/button";
import { Switch } from "@gameartcraft/ui/components/switch";
import { ORPCError } from "@orpc/client";
import { useForm, useSelector } from "@tanstack/react-form";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import {
  ColorPicker,
  ColorPickerArea,
  ColorPickerAreaThumb,
  ColorPickerInput,
  ColorPickerSlider,
  ColorPickerSliderThumb,
  ColorPickerSwatches,
  ColorPickerSwatchItem,
} from "@ui-sdk/react/color-picker";
import { Popover, PopoverContent, PopoverTrigger } from "@ui-sdk/react/popover";
import { useCallback, useId } from "react";

import { ariaShortcut, saveShortcut } from "../../../../shortcuts";
import type { AttachCanvasInteraction } from "../../../image-viewer/canvas/grid-canvas";
import { loadStraightPixels } from "../../canvas/pick-color";
import type { StraightPixels } from "../../canvas/pick-color";
import { colorMatches } from "../../canvas/pixel-stats";
import { useLeaveRequest, useReportDraft } from "./draft-guard";
import {
  useEditorSave,
  useEditorCurrent,
  usePixelStats,
  useResultImage,
} from "./editor-current";
import { dims, shortId, useEditorEnv, useResultLabel } from "./editor-env";
import { EditorFrame } from "./editor-frame";
import type { StagePane, StageStatus, TrueSizeImage } from "./editor-frame";
import {
  Hint,
  InspectorPanel,
  InspectorSection,
  Notice,
  Segmented,
  WellField,
} from "./inspector-kit";

import "./palette-variant.css";

interface Mapping {
  id: number;
  source: string;
  target: string;
}

interface VariantDraft {
  mappings: Mapping[];
  scope: "every" | "area";
  /** Rectangle in input pixels; the painted area of the variant. */
  mask: { x: string; y: string; width: string; height: string };
  material: boolean;
  materialId: string;
  seed: string;
}

const maxMappings = 256;

function rgb(hex: string) {
  const match = /^#(?<r>[0-9a-f]{2})(?<g>[0-9a-f]{2})(?<b>[0-9a-f]{2})$/iu.exec(
    hex
  );
  return match?.slice(1).map((channel) => Number.parseInt(channel, 16));
}

function integer(value: string) {
  return /^\d+$/u.test(value) ? Number(value) : Number.NaN;
}

function pixelHex(data: Uint8ClampedArray, offset: number) {
  return `#${[data[offset], data[offset + 1], data[offset + 2]]
    .map((channel) => (channel ?? 0).toString(16).padStart(2, "0"))
    .join("")
    .toUpperCase()}`;
}

type Mask = ReturnType<typeof maskOf>;

function maskBetween(
  a: { x: number; y: number },
  b: { x: number; y: number }
): Mask {
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x) + 1,
    height: Math.abs(a.y - b.y) + 1,
  };
}

function maskOf(draft: VariantDraft) {
  return {
    x: integer(draft.mask.x),
    y: integer(draft.mask.y),
    width: integer(draft.mask.width),
    height: integer(draft.mask.height),
  };
}

function areaRange(label: string, value: number, min: number, max: number) {
  return Number.isInteger(value) && value >= min && value <= max
    ? undefined
    : `Area ${label} must be ${min}–${max} px.`;
}

function maskIssues(state: VariantDraft, size: Candidate) {
  if (state.scope !== "area") {
    return {};
  }
  const mask = maskOf(state);
  const x = areaRange("X", mask.x, 0, size.width - 1);
  const y = areaRange("Y", mask.y, 0, size.height - 1);
  return {
    x,
    y,
    width: areaRange(
      "width",
      mask.width,
      1,
      x === undefined ? size.width - mask.x : size.width
    ),
    height: areaRange(
      "height",
      mask.height,
      1,
      y === undefined ? size.height - mask.y : size.height
    ),
  };
}

function request(
  draft: VariantDraft,
  projectId: string,
  input: Candidate
): ColorVariantInput | null {
  if (draft.mappings.length === 0) {
    return null;
  }
  const mask = draft.scope === "area" ? maskOf(draft) : null;
  if (Object.values(maskIssues(draft, input)).some(Boolean)) {
    return null;
  }
  const parsed = colorVariantInputSchema.safeParse({
    projectId,
    resultId: input.resultId,
    mappings: draft.mappings.map(({ source, target }) => ({
      source: rgb(source),
      target: rgb(target),
    })),
    mask,
    material: draft.material
      ? { materialId: draft.materialId, seed: draft.seed }
      : null,
  });
  return parsed.success ? parsed.data : null;
}

function errorMessage(error: unknown, fallback: string) {
  const code = colorVariantErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? colorVariantErrors[code.data].message : fallback;
}

function plural(value: number, noun: string) {
  return `${value.toLocaleString("en-US")} ${noun}${value === 1 ? "" : "s"}`;
}

function px(value: number) {
  return `${value.toLocaleString("en-US")} px`;
}

/** Hex without the leading # for display; the # stays in the text for
 * assistive technology and text search. */
function HexText({ color }: { color: string }) {
  return (
    <>
      <span className="sr-only">#</span>
      {color.slice(1)}
    </>
  );
}

function ArrowGlyph() {
  return (
    <svg
      className="editor-variant-arrow"
      width="14"
      height="14"
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path
        d="M5 12h14M13 6l6 6-6 6"
        fill="none"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** Click picks an input color for a new mapping; in Painted area a drag
 * draws the rectangle the variant is limited to. */
function usePickInteraction(
  form: VariantForm,
  src: string | undefined,
  size: { width: number; height: number },
  onPick: (color: string) => void
) {
  const { width, height } = size;
  return useCallback<AttachCanvasInteraction>(
    (canvas, redraw) => {
      let pixels: StraightPixels | undefined;
      let disposed = false;
      if (src !== undefined) {
        loadStraightPixels(src, (decoded) => {
          if (!disposed) {
            pixels = decoded;
          }
        });
      }
      canvas.dataset.editorVariantPick = "true";
      const at = (event: PointerEvent) => {
        const rect = canvas.getBoundingClientRect();
        if (rect.width === 0 || rect.height === 0) {
          return null;
        }
        const x = Math.floor(
          ((event.clientX - rect.left) * width) / rect.width
        );
        const y = Math.floor(
          ((event.clientY - rect.top) * height) / rect.height
        );
        return {
          x: Math.min(Math.max(x, 0), width - 1),
          y: Math.min(Math.max(y, 0), height - 1),
          inside: x >= 0 && y >= 0 && x < width && y < height,
        };
      };
      let drag:
        | {
            pointer: number;
            x: number;
            y: number;
            moved: boolean;
            area?: Mask;
          }
        | undefined;
      const down = (event: PointerEvent) => {
        const point = at(event);
        if (point === null || !point.inside || event.button !== 0) {
          return;
        }
        drag = {
          pointer: event.pointerId,
          x: point.x,
          y: point.y,
          moved: false,
        };
        canvas.setPointerCapture(event.pointerId);
      };
      const move = (event: PointerEvent) => {
        if (drag?.pointer !== event.pointerId) {
          return;
        }
        const point = at(event);
        if (point === null) {
          return;
        }
        if (point.x !== drag.x || point.y !== drag.y) {
          drag.moved = true;
        }
        if (drag.moved && form.getFieldValue("scope") === "area") {
          drag.area = maskBetween(drag, point);
          redraw();
        }
      };
      const up = (event: PointerEvent) => {
        if (drag?.pointer !== event.pointerId) {
          return;
        }
        const start = drag;
        drag = undefined;
        if (start.moved) {
          // A new area starts a preview, which replaces the After canvas, so
          // the form gets it only once the drag is over.
          if (start.area !== undefined && !form.state.isSubmitting) {
            const { x, y, width: across, height: tall } = start.area;
            form.setFieldValue("mask", {
              x: String(x),
              y: String(y),
              width: String(across),
              height: String(tall),
            });
          }
          redraw();
          return;
        }
        if (pixels === undefined) {
          return;
        }
        const offset = (start.y * pixels.width + start.x) * 4;
        if ((pixels.data[offset + 3] ?? 0) === 0) {
          return;
        }
        onPick(pixelHex(pixels.data, offset));
      };
      const cancel = () => {
        drag = undefined;
        redraw();
      };
      canvas.addEventListener("pointerdown", down);
      canvas.addEventListener("pointermove", move);
      canvas.addEventListener("pointerup", up);
      canvas.addEventListener("pointercancel", cancel);
      const subscription = form.store.subscribe(() => {
        redraw();
      });
      return {
        draw: (ctx) => {
          const state = form.state.values;
          if (state.scope !== "area") {
            return;
          }
          const mask = drag?.area ?? maskOf(state);
          if (Object.values(mask).some((value) => Number.isNaN(value))) {
            return;
          }
          const cell = ctx.canvas.width / width;
          const style = getComputedStyle(canvas);
          ctx.save();
          ctx.fillStyle = "rgba(0, 0, 0, 0.45)";
          ctx.beginPath();
          ctx.rect(0, 0, ctx.canvas.width, ctx.canvas.height);
          ctx.rect(
            mask.x * cell,
            mask.y * cell,
            mask.width * cell,
            mask.height * cell
          );
          ctx.fill("evenodd");
          ctx.strokeStyle =
            style.getPropertyValue("--color-workbench-action").trim() ||
            "white";
          ctx.lineWidth = Math.max(1, Math.round(cell / 8));
          ctx.setLineDash([Math.max(2, cell / 2), Math.max(2, cell / 2)]);
          ctx.strokeRect(
            mask.x * cell + 0.5,
            mask.y * cell + 0.5,
            mask.width * cell - 1,
            mask.height * cell - 1
          );
          ctx.restore();
        },
        disconnect: () => {
          disposed = true;
          subscription.unsubscribe();
          canvas.removeEventListener("pointerdown", down);
          canvas.removeEventListener("pointermove", move);
          canvas.removeEventListener("pointerup", up);
          canvas.removeEventListener("pointercancel", cancel);
          delete canvas.dataset.editorVariantPick;
        },
      };
    },
    [form, src, width, height, onPick]
  );
}

/** Only a shortcut to colors: without it any color can still be typed. */
function useSavedPalettes(): readonly Palette[] {
  const { projectId, styles } = useEditorEnv();
  const query = useQuery(
    styles.listPalettes.queryOptions({
      input: { projectId },
      retry: false,
      networkMode: "always",
    })
  );
  return query.data?.palettes ?? [];
}

function TargetPicker({
  mapping,
  index,
  palettes,
  disabled,
  onCommit,
}: {
  mapping: Mapping;
  index: number;
  palettes: readonly Palette[];
  disabled: boolean;
  onCommit: (color: string) => void;
}) {
  return (
    <ColorPicker
      className="editor-variant-target"
      aria-label={`Target color ${index + 1}`}
      defaultValue={mapping.target}
      space="hsv"
      format="hex"
      disabled={disabled}
      onValueCommit={(next) => {
        if (rgb(next) !== undefined) {
          onCommit(next.toUpperCase());
        }
      }}
    >
      <Popover>
        <PopoverTrigger
          className="editor-variant-chip"
          aria-label={`Target color ${index + 1}, ${mapping.target}`}
          disabled={disabled}
        >
          <span style={{ backgroundColor: mapping.target }} />
          <span>
            {mapping.target === mapping.source
              ? "New color…"
              : mapping.target.slice(1)}
          </span>
        </PopoverTrigger>
        <PopoverContent className="editor-variant-picker">
          <ColorPickerArea className="editor-variant-area">
            <ColorPickerAreaThumb
              className="editor-variant-area-thumb"
              aria-label="Saturation and brightness"
            />
          </ColorPickerArea>
          <ColorPickerSlider channel="hue" className="editor-variant-hue">
            <ColorPickerSliderThumb
              className="editor-variant-hue-thumb"
              aria-label="Hue"
            />
          </ColorPickerSlider>
          <ColorPickerInput aria-label="Hex" />
          {palettes.length > 0 && (
            <div className="editor-variant-palettes">
              {palettes.map((palette) => (
                <div key={palette.id}>
                  <span aria-hidden="true">{palette.name}</span>
                  <ColorPickerSwatches
                    className="editor-variant-swatches"
                    aria-label={`Colors in ${palette.name}`}
                  >
                    {palette.colors.map((color) => (
                      <ColorPickerSwatchItem
                        key={color}
                        className="editor-variant-swatch"
                        value={color}
                        aria-label={color}
                        title={color}
                      />
                    ))}
                  </ColorPickerSwatches>
                </div>
              ))}
            </div>
          )}
        </PopoverContent>
      </Popover>
    </ColorPicker>
  );
}

function MaskFields({
  form,
  disabled,
  issues,
}: {
  form: VariantForm;
  disabled: boolean;
  issues: ReturnType<typeof maskIssues>;
}) {
  const mask = useSelector(form.store, (state) => state.values.mask);
  return (
    <div className="editor-variant-mask">
      {(["x", "y", "width", "height"] as const).map((key) => (
        <WellField
          key={key}
          label={`Area ${key}`}
          prefix={{ x: "X", y: "Y", width: "W", height: "H" }[key]}
          value={mask[key]}
          inputMode="numeric"
          invalid={issues[key] !== undefined}
          disabled={disabled}
          onChange={(value) => {
            form.setFieldValue(`mask.${key}`, value);
          }}
        />
      ))}
    </div>
  );
}

function MaterialSwitch({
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
      <label htmlFor={id} data-weight="regular">
        <b>Material variation</b>
        <small>
          {checked
            ? "On · repeatable rotation of the target colors"
            : "Off · pure color swap"}
        </small>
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

function initialDraft(size: { width: number; height: number }): VariantDraft {
  return {
    mappings: [],
    scope: "every",
    mask: {
      x: "0",
      y: "0",
      width: String(size.width),
      height: String(size.height),
    },
    material: false,
    materialId: "material",
    seed: "0",
  };
}

function seedIsInvalid(state: VariantDraft) {
  return (
    state.material &&
    !colorVariantInputSchema.shape.material.safeParse({
      materialId: state.materialId,
      seed: state.seed,
    }).success
  );
}

interface VariantSubmission {
  input: ColorVariantInput;
  expectedSha256: string;
}

function useVariantForm(
  result: Candidate,
  submit: (metadata: VariantSubmission) => Promise<void>
) {
  return useForm({
    defaultValues: initialDraft(result),
    onSubmitMeta: null as VariantSubmission | null,
    onSubmit: async ({ meta }) => {
      if (meta) {
        await submit(meta);
      }
    },
  });
}

type VariantForm = ReturnType<typeof useVariantForm>;

function previousLabel(
  steps: number,
  previous: Candidate,
  env: ReturnType<typeof useEditorEnv>
) {
  return steps > 1
    ? shortId("C", previous.resultId)
    : (env.identity.inputLabel.split(" / ").at(-1) ?? "Previous");
}

function useVariantTool() {
  const env = useEditorEnv();
  const { editing, projectId } = env;
  const { result, edited, steps } = useEditorCurrent();
  const resultLabel = useResultLabel(result);
  const savedVariant = steps.at(-1)?.tool === "variant";
  const previousResult = savedVariant
    ? (steps.at(-2)?.result ?? env.input)
    : result;
  const previousPng = useResultImage(previousResult);

  const cache = useQueryClient();
  const session = useId();
  const apply = useEditorSave(
    editing.applyColorVariant.mutationOptions({
      retry: false,
      networkMode: "always",
    }),
    (candidate) => ({
      tool: "variant",
      label: "Color variant",
      result: candidate,
    }),
    () => {
      if (env.store.get().leaveRequested === true) {
        env.store.setState((state) => ({ ...state, leaveRequested: false }));
        env.onBack();
      }
      void cache.invalidateQueries({
        queryKey: editing.listColorVariants.key(),
      });
    }
  );
  const form = useVariantForm(result, async (metadata) => {
    await apply.mutateAsync(metadata).catch(() => null);
  });
  const state = useSelector(form.store, (snapshot) => snapshot.values);
  const current = useResultImage(result);
  const input = request(state, projectId, result);
  const placeholder: ColorVariantInput = {
    projectId,
    resultId: result.resultId,
    mappings: [{ source: [0, 0, 0], target: [0, 0, 0] }],
    mask: null,
    material: null,
  };
  const previewOptions = editing.previewColorVariant.queryOptions({
    input: input ?? placeholder,
    enabled: input !== null,
    retry: false,
    networkMode: "always",
    refetchOnMount: "always",
    staleTime: 0,
    gcTime: 0,
  });
  const preview = useQuery({
    ...previewOptions,
    queryKey: [...previewOptions.queryKey, session],
  });
  const stale =
    apply.error instanceof ORPCError && apply.error.code === "STALE_PREVIEW";
  const ready =
    input !== null &&
    !stale &&
    preview.isFetchedAfterMount &&
    preview.isSuccess &&
    !preview.isFetching;
  const onPick = useCallback(
    (color: string) => {
      if (form.state.isSubmitting) {
        return;
      }
      const mappings = form.getFieldValue("mappings");
      if (
        mappings.length >= maxMappings ||
        mappings.some((item) => item.source === color)
      ) {
        return;
      }
      form.pushFieldValue("mappings", {
        id: Math.max(-1, ...mappings.map(({ id }) => id)) + 1,
        source: color,
        target: color,
      });
    },
    [form]
  );
  const attach = usePickInteraction(form, current.data, result, onPick);
  const stats = usePixelStats(current.data).data;
  const issues = maskIssues(state, result);
  const maskError = Object.values(issues).find(Boolean);
  // Input pixels each mapping's source matches, inside the painted area
  // when the variant is limited to it.
  const matches =
    stats === undefined || maskError !== undefined
      ? undefined
      : colorMatches(
          stats.pixels,
          state.mappings.map(({ source }) => source),
          state.scope === "area" ? maskOf(state) : null
        );
  const outsideArea =
    matches === undefined || state.scope !== "area"
      ? undefined
      : [...matches.values()].reduce(
          (sum, { all, inside }) => sum + all - inside,
          0
        );
  return {
    env,
    result,
    edited,
    savedVariant,
    previous:
      savedVariant && previousPng.isSuccess
        ? {
            label: previousLabel(steps.length, previousResult, env),
            src: previousPng.data,
            width: previousResult.width,
            height: previousResult.height,
          }
        : undefined,
    form,
    state,
    current,
    input,
    preview,
    apply,
    stale,
    attach,
    matches,
    outsideArea,
    issues,
    maskError,
    variant: ready ? preview.data : undefined,
    pending: apply.saving,
    count: state.mappings.length,
    resultLabel,
    handleSave: () => {
      if (ready && !apply.saving) {
        void form.handleSubmit({ input, expectedSha256: preview.data.sha256 });
      }
    },
    handleDiscard: () => {
      apply.reset();
      form.reset(initialDraft(result));
    },
    handlePreview: () => {
      apply.reset();
      void preview.refetch();
    },
  };
}

type VariantController = ReturnType<typeof useVariantTool>;

function recoloredText(c: VariantController) {
  const mappings = plural(c.count, "mapping");
  return c.variant === undefined
    ? mappings
    : `${mappings} · ${px(c.variant.changedPixels)} recolored`;
}

function beforePane(c: VariantController): StagePane {
  const { current, result, resultLabel, env } = c;
  const caption = [resultLabel, dims(result)];
  if (c.count === 0 && c.previous) {
    return {
      role: "Before",
      caption: ["Previous", dims(c.previous)],
      canvasLabel: "Previous image",
      src: c.previous.src,
      width: c.previous.width,
      height: c.previous.height,
      identity: c.previous.src,
      smooth: env.hd,
      pixelGrid: false,
    };
  }
  if (!current.isSuccess) {
    return {
      role: "Before",
      caption,
      message: current.isError
        ? "Result preview unavailable."
        : "Reading image…",
      alert: current.isError,
    };
  }
  return {
    role: "Before",
    caption,
    tail: ["click a color to map"],
    canvasLabel: `${resultLabel} · pick colors to map`,
    src: current.data,
    width: result.width,
    height: result.height,
    identity: result.resultId,
    smooth: env.hd,
    pixelGrid: !env.hd,
    attachInteraction: c.attach,
    interactive: !c.pending,
  };
}

function afterMessage(c: VariantController) {
  if (c.count === 0) {
    return c.current.isError ? "Result preview unavailable." : "Reading image…";
  }
  if (c.input === null) {
    return c.maskError === undefined
      ? "Check the mappings and material seed."
      : "Correct the highlighted area field or redraw in Before.";
  }
  return c.preview.isError
    ? errorMessage(c.preview.error, "Color preview unavailable.")
    : "Computing color preview…";
}

function afterPane(c: VariantController): StagePane {
  const { current, result, variant, env } = c;
  const caption = ["Variant", dims(result)];
  if (c.count === 0 && current.isSuccess) {
    return {
      role: "After",
      caption,
      tail: [c.savedVariant ? "saved" : "no mappings"],
      canvasLabel: "Variant draft · pick colors to map",
      src: current.data,
      width: result.width,
      height: result.height,
      identity: `${result.resultId}-variant-empty`,
      smooth: env.hd,
      pixelGrid: !env.hd && !c.savedVariant,
      attachInteraction: c.attach,
      interactive: !c.pending,
    };
  }
  if (c.count > 0 && variant !== undefined) {
    return {
      role: "After",
      caption,
      tail: [px(variant.matchedPixels)],
      canvasLabel: "Color variant preview · pick colors to map",
      src: variant.png,
      width: variant.width,
      height: variant.height,
      identity: `${result.resultId}-variant-${variant.sha256}`,
      smooth: env.hd,
      pixelGrid: !env.hd,
      attachInteraction: c.attach,
      interactive: !c.pending,
    };
  }
  return {
    role: "After",
    caption,
    message: afterMessage(c),
    alert: c.input === null || c.preview.isError || c.current.isError,
  };
}

function variantStatus(c: VariantController): StageStatus {
  if (c.apply.isPending) {
    return {
      tone: "muted",
      title: "Saving color variant…",
      detail: "A new variant Candidate is being written",
    };
  }
  if (c.count === 0) {
    if (c.savedVariant) {
      return {
        tone: "success",
        title: `${c.env.online ? "" : "Offline · "}${c.resultLabel} saved locally`,
        detail: `Color variant · ${dims(c.result)}`,
      };
    }
    return {
      tone: "data",
      title: "Color variant · pick a color on canvas",
      detail: "Click a color on the canvas to map it",
    };
  }
  if (c.input === null || c.preview.isError) {
    return {
      tone: "danger",
      title: "Variant preview unavailable",
      detail:
        c.maskError ??
        (c.input === null
          ? "Check the mappings and material seed"
          : errorMessage(c.preview.error, "Preview again to retry")),
    };
  }
  // A picked color maps to itself until its new color is chosen.
  const unset = c.state.mappings.find(
    ({ source, target }) => source === target
  );
  return {
    tone: unset === undefined ? "success" : "data",
    title:
      unset === undefined
        ? `Draft · ${recoloredText(c)}`
        : `Choose the new color for ${unset.source}`,
    detail:
      c.state.scope === "area"
        ? "Painted area only · input stays unchanged"
        : "Every match · input stays unchanged",
    undo: {
      label: "Remove last mapping",
      disabled: c.pending,
      handleClick: () => {
        c.apply.reset();
        void c.form.removeFieldValue("mappings", c.count - 1);
      },
    },
  };
}

function Mappings({ c }: { c: VariantController }) {
  const { state, form, pending, variant, matches } = c;
  const palettes = useSavedPalettes();
  return (
    <InspectorSection label="FROM → TO" rule="none" aside="pixels">
      {c.count > 0 && (
        <ul className="editor-variant-maps" aria-label="Color mappings">
          {state.mappings.map((mapping, index) => (
            <li key={mapping.id} className="editor-variant-map">
              <span className="editor-variant-chip" data-role="source">
                <span style={{ backgroundColor: mapping.source }} />
                <span>
                  <HexText color={mapping.source} />
                </span>
              </span>
              <ArrowGlyph />
              <TargetPicker
                mapping={mapping}
                index={index}
                palettes={palettes}
                disabled={pending}
                onCommit={(color) => {
                  c.apply.reset();
                  void form.replaceFieldValue("mappings", index, {
                    ...mapping,
                    target: color,
                  });
                }}
              />
              <span className="editor-variant-count">
                {matches
                  ?.get(mapping.source.toLowerCase())
                  ?.inside.toLocaleString("en-US") ?? "—"}
                <span className="sr-only"> pixels</span>
              </span>
              <button
                type="button"
                className="editor-variant-remove"
                aria-label={`Remove mapping ${mapping.source}`}
                disabled={pending}
                onClick={() => {
                  c.apply.reset();
                  void form.removeFieldValue("mappings", index);
                }}
              >
                ×
              </button>
            </li>
          ))}
        </ul>
      )}
      <p className="editor-variant-pick">
        <svg width="12" height="12" viewBox="0 0 24 24" aria-hidden="true">
          <path
            d="M12 5v14M5 12h14"
            fill="none"
            stroke="currentColor"
            strokeWidth="2.5"
            strokeLinecap="round"
          />
        </svg>
        Pick a color on canvas to map
      </p>
      {variant !== undefined && (
        <Hint>
          {plural(variant.matchedPixels, "matching pixel")} ·{" "}
          {variant.changedPixels} recolored
        </Hint>
      )}
    </InspectorSection>
  );
}

function Scope({ c }: { c: VariantController }) {
  const invalid = c.maskError !== undefined;
  return (
    <InspectorSection label="APPLY TO">
      <Segmented
        label="Apply to"
        value={c.state.scope}
        disabled={c.pending}
        options={[
          ["every", "Every match"],
          ["area", "Painted area"],
        ]}
        onChange={(scope) => {
          c.apply.reset();
          c.form.setFieldValue("scope", scope);
        }}
      />
      {c.state.scope === "area" && (
        <>
          <MaskFields form={c.form} disabled={c.pending} issues={c.issues} />
          {c.outsideArea !== undefined && c.count > 0 ? (
            <Hint>
              {px(c.outsideArea)} outside the painted area are unchanged.
            </Hint>
          ) : (
            <Hint tone={invalid ? "danger" : undefined}>
              {c.maskError ??
                "Drag on Before to paint the area · input pixels from top-left"}
            </Hint>
          )}
        </>
      )}
    </InspectorSection>
  );
}

function Material({ c }: { c: VariantController }) {
  const { state, form, pending } = c;
  const invalid = seedIsInvalid(state);
  return (
    <InspectorSection>
      <MaterialSwitch
        checked={state.material}
        disabled={pending}
        onChange={(material) => {
          c.apply.reset();
          form.setFieldValue("material", material);
        }}
      />
      {state.material && (
        <>
          <WellField
            label="Material"
            prefix="Material"
            value={state.materialId}
            inputMode="text"
            wide
            invalid={invalid}
            disabled={pending}
            onChange={(materialId) => {
              c.apply.reset();
              form.setFieldValue("materialId", materialId);
            }}
          />
          <WellField
            label="Variation seed"
            prefix="Variation seed"
            value={state.seed}
            inputMode="numeric"
            wide
            invalid={invalid}
            disabled={pending}
            onChange={(seed) => {
              c.apply.reset();
              form.setFieldValue("seed", seed);
            }}
          />
          <Hint tone={invalid ? "danger" : undefined}>
            Same material and seed give the same variant. Not an AI seed.
          </Hint>
        </>
      )}
    </InspectorSection>
  );
}

function SaveError({ c }: { c: VariantController }) {
  if (!c.apply.isError) {
    return null;
  }
  return (
    <InspectorSection>
      <Notice
        tone={c.stale ? "warning" : "danger"}
        title={c.stale ? "Preview changed" : "Could not save"}
        role="alert"
      >
        {errorMessage(c.apply.error, "Could not save the color variant.")}
      </Notice>
      <Button
        size="sm"
        variant="secondary"
        disabled={c.preview.isFetching || c.pending}
        onClick={c.handlePreview}
      >
        Preview again
      </Button>
    </InspectorSection>
  );
}

function VariantInspector({ c }: { c: VariantController }) {
  const scope = c.state.scope === "area" ? "area scoped" : "every match";
  return (
    <InspectorPanel
      title="Color variant"
      badge={c.count === 0 ? "local" : `${plural(c.count, "map")} · ${scope}`}
    >
      <Mappings c={c} />
      <Scope c={c} />
      <Material c={c} />
      <SaveError c={c} />
    </InspectorPanel>
  );
}

function DraftActions({ c }: { c: VariantController }) {
  return (
    <>
      <Button
        size="compact"
        variant="secondary"
        disabled={c.pending}
        onClick={c.handleDiscard}
      >
        Discard draft
      </Button>
      <Button
        size="compact"
        aria-keyshortcuts={ariaShortcut(saveShortcut)}
        disabled={(c.variant?.changedPixels ?? 0) === 0 || c.pending}
        onClick={c.handleSave}
      >
        {c.apply.isPending ? "Saving…" : "Save as variant Candidate"}
      </Button>
    </>
  );
}

function inputName(c: VariantController) {
  return c.edited
    ? c.resultLabel
    : (c.env.identity.inputLabel.split(" / ").at(-1) ?? c.resultLabel);
}

function trueSize(c: VariantController): TrueSizeImage | undefined {
  const { variant, current, result, env } = c;
  if (variant !== undefined) {
    return {
      label: `${inputName(c)} → Variant`,
      src: variant.png,
      width: variant.width,
      height: variant.height,
      smooth: env.hd,
    };
  }
  if (current.data === undefined) {
    return undefined;
  }
  return {
    label: `${inputName(c)} · ${dims(result)}`,
    src: current.data,
    previous: c.previous,
    resultLabel: "Variant",
    width: result.width,
    height: result.height,
    smooth: env.hd,
  };
}

function LeaveVariantDraft({ c }: { c: VariantController }) {
  const { store, onBack } = c.env;
  const requested = useLeaveRequest("variant");
  const dismiss = c.env.cancelLeave;
  return (
    <AlertDialog
      open={requested}
      onOpenChange={(open, event) => {
        if (!open && c.pending) {
          event.cancel();
        } else if (!open) {
          dismiss();
        }
      }}
    >
      <AlertDialogContent className="w-[560px]">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {store.get().nextTool
              ? "Save before switching tools?"
              : "Leave without saving?"}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {store.get().nextTool &&
              "The next tool starts from the saved image. "}
            The color variant draft on {inputName(c)} (
            {plural(c.count, "mapping")}) is unsaved. {inputName(c)} stays
            unchanged.
          </AlertDialogDescription>
          {c.apply.isError && (
            <p className="text-workbench-danger-soft" role="alert">
              Could not save the variant. Your mappings are still available.
            </p>
          )}
        </AlertDialogHeader>
        <AlertDialogFooter className="grid grid-cols-[112px_118px_minmax(0,1fr)]">
          <AlertDialogCancel className="min-w-0 px-2" disabled={c.pending}>
            Keep editing
          </AlertDialogCancel>
          <AlertDialogAction
            className="min-w-0 px-2"
            disabled={c.pending}
            onClick={() => {
              onBack();
            }}
          >
            Discard draft
          </AlertDialogAction>
          <AlertDialogAction
            className="min-w-0 px-2"
            variant="default"
            disabled={c.variant === undefined || c.pending}
            aria-busy={c.apply.isPending}
            onClick={c.handleSave}
          >
            {c.apply.isPending ? "Saving…" : "Save as variant Candidate"}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

export function VariantTool() {
  const c = useVariantTool();
  const drafting = c.count > 0;
  useReportDraft("variant", drafting);
  return (
    <>
      <LeaveVariantDraft c={c} />
      <EditorFrame
        tool="variant"
        status={variantStatus(c)}
        before={beforePane(c)}
        after={afterPane(c)}
        dockHint={drafting ? plural(c.count, "map") : undefined}
        inspector={<VariantInspector c={c} />}
        draft={
          drafting ? { title: "Draft", detail: recoloredText(c) } : undefined
        }
        actions={drafting ? <DraftActions c={c} /> : undefined}
        trueSize={trueSize(c)}
      />
    </>
  );
}
