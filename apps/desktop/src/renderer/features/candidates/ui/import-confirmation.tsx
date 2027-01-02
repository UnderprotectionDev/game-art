import {
  importErrors,
  importErrorSchema,
  targetSizeSchema,
} from "@gameartcraft/contracts";
import type { Candidate, ImportInspection } from "@gameartcraft/contracts";
import { Button } from "@gameartcraft/ui/components/button";
import { Input } from "@gameartcraft/ui/components/input";
import {
  ToggleGroup,
  ToggleGroupItem,
} from "@gameartcraft/ui/components/toggle-group";
import { formatPath } from "@gameartcraft/ui/lib/data-format";
import { ORPCError } from "@orpc/client";
import { useForm } from "@tanstack/react-form";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useCallback, useEffect } from "react";

import { useEscapeBack } from "../../../shared/escape-back";
import { openWorkLabel, stepLabel } from "../../library/ui/library-candidates";
import type { ImportWork } from "../../library/ui/library-state";
import { sizeText } from "./candidate-size";
import { useFirstFocus } from "./first-focus";

export interface ImportDraft {
  file: string;
  inspection?: ImportInspection;
  error?: unknown;
  /** The user wants a second copy of a PNG the Project already has. */
  importAgain?: boolean;
}
export interface ImportEditorSettings {
  artType: "pixelArt" | "hd";
  targetSize: { width: number; height: number };
}

function errorMessage(error: unknown, fallback: string) {
  const code = importErrorSchema.safeParse(
    error instanceof ORPCError ? error.code : undefined
  );
  return code.success ? importErrors[code.data].message : fallback;
}

export function fileName(file: string) {
  return file.split(/[/\\]/u).at(-1) ?? file;
}

export function isSourceSize(
  { targetSize }: ImportEditorSettings,
  source: { width: number; height: number }
) {
  return (
    targetSize.width === source.width && targetSize.height === source.height
  );
}

function isValidSize(settings: ImportEditorSettings, source: ImportInspection) {
  return (
    isSourceSize(settings, source) ||
    (settings.artType === "pixelArt" &&
      targetSizeSchema.safeParse(settings.targetSize).success)
  );
}

function folderLabel(file: string) {
  const folder = file.slice(0, file.length - fileName(file).length - 1);
  return folder.replace(/^\/(?:Users|home)\/[^/]+/u, "~");
}

function observeScale(
  box: HTMLDivElement,
  { width, height }: ImportInspection,
  onScale: (scale: number) => void
) {
  const observer = new ResizeObserver(() => {
    onScale(
      Math.floor(Math.min(box.clientWidth / width, box.clientHeight / height))
    );
  });
  observer.observe(box);
  return () => {
    observer.disconnect();
  };
}

/** Shows a small image at a whole multiple of its pixels and names it. */
function PrintImage({ source }: { source: ImportInspection }) {
  const store = useCreateStore({ scale: 0 });
  const scale = useSelector(store, (state) => state.scale);
  const { width, height } = source;
  const measure = useCallback(
    (box: HTMLDivElement | null) =>
      // Larger sources have a reduced preview, so no honest multiple exists.
      box &&
      width <= 128 &&
      height <= 128 &&
      typeof ResizeObserver !== "undefined"
        ? observeScale(box, source, (next) => {
            store.setState(() => ({ scale: next }));
          })
        : undefined,
    [source, width, height, store]
  );
  return (
    <>
      <div className="import-print-image" ref={measure}>
        <img
          src={source.preview}
          alt="Selected PNG preview"
          style={
            scale > 0
              ? { width: width * scale, height: height * scale, flex: "none" }
              : undefined
          }
        />
      </div>
      {scale > 0 && <span className="import-print-scale">{scale}×</span>}
    </>
  );
}

function SourcePrint({
  draft,
  saved,
  settings,
}: {
  draft: ImportDraft;
  saved?: Candidate;
  settings?: ImportEditorSettings;
}) {
  const source = draft.inspection;
  return (
    <div className="import-print-stage">
      <div aria-hidden="true" className="import-hanging-rail" />
      <figure className="import-print">
        <div aria-hidden="true" className="import-print-pin" />
        {source ? (
          <PrintImage key={source.selectionId} source={source} />
        ) : (
          <div className="import-print-image">
            <span>Preview unavailable</span>
          </div>
        )}
        <figcaption>
          <strong title={fileName(draft.file)}>{fileName(draft.file)}</strong>
          <p className="text-caption font-mono" title={draft.file}>
            {saved && <>{saved.resultId.slice(0, 8)} · </>}
            {source
              ? `${source.width} × ${source.height} px`
              : "PNG not decoded"}
            {saved && settings
              ? ` · ${settings.artType === "pixelArt" ? "Pixel art" : "HD"}`
              : ` · from ${folderLabel(draft.file)}`}
          </p>
        </figcaption>
      </figure>
    </div>
  );
}

const presetEdges = [16, 32, 64, 128] as const;
type SizeChoice = `${(typeof presetEdges)[number]}` | "custom" | "source";

/** A sprite size with this longest edge and the source's proportions. */
function fitEdge(edge: number, { width, height }: ImportInspection) {
  const scale = edge / Math.max(width, height);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

function offeredEdges({ width, height }: ImportInspection) {
  return presetEdges.filter((edge) => edge < Math.max(width, height));
}

/** The art's own size when a sprite can have it and it is not the source's. */
function suggestedSize(source: ImportInspection) {
  const size = targetSizeSchema.safeParse(source.spriteSize);
  return size.success &&
    (size.data.width !== source.width || size.data.height !== source.height)
    ? size.data
    : undefined;
}

function enlargementNote(source: ImportInspection) {
  const size = suggestedSize(source);
  if (size === undefined) {
    return null;
  }
  const scale = source.width / size.width;
  const art = `This art is ${sizeText(size)}`;
  return Number.isInteger(scale) && scale === source.height / size.height
    ? `${art}, enlarged ${scale}×.`
    : `${art}, enlarged.`;
}

interface ImportFormValues {
  artType: ImportEditorSettings["artType"];
  choice: SizeChoice;
  custom: ImportEditorSettings["targetSize"];
}

/** The art's own size first; otherwise large images start at 64. */
function startingValues(source: ImportInspection): ImportFormValues {
  if (!source.pixelArtEligible) {
    return { artType: "hd", choice: "source", custom: fitEdge(64, source) };
  }
  const size = suggestedSize(source);
  if (size === undefined) {
    // Large images are rarely the sprite itself; small ones usually are.
    return {
      artType: "pixelArt",
      choice: Math.max(source.width, source.height) > 128 ? "64" : "source",
      custom: fitEdge(64, source),
    };
  }
  const preset = offeredEdges(source).find((edge) => {
    const { width, height } = fitEdge(edge, source);
    return width === size.width && height === size.height;
  });
  return {
    artType: "pixelArt",
    choice: preset === undefined ? "custom" : `${preset}`,
    custom: size,
  };
}

function settingsOf(
  { artType, choice, custom }: ImportFormValues,
  source: ImportInspection
): ImportEditorSettings {
  const { width, height } = source;
  if (artType === "hd" || choice === "source") {
    return { artType, targetSize: { width, height } };
  }
  return {
    artType,
    targetSize: choice === "custom" ? custom : fitEdge(Number(choice), source),
  };
}

function settingsNote(
  settings: ImportEditorSettings,
  source: ImportInspection,
  setName: string | undefined
) {
  if (!isValidSize(settings, source)) {
    return "Enter a sprite size from 1 to 128 px on each side.";
  }
  const kept = "The original PNG stays untouched in the project.";
  if (setName !== undefined) {
    return `${setName} uses the PNG as it is. ${kept}`;
  }
  if (!source.pixelArtEligible) {
    return `Sprites are made from up to 4096×4096 px, and this PNG is ${sizeText(source)}. Choose a smaller copy to make a sprite, or keep it as HD.`;
  }
  if (settings.artType === "hd") {
    return `Opens at its own size. ${kept}`;
  }
  return isSourceSize(settings, source)
    ? `Keeps every pixel as it is. ${kept}`
    : `You prepare it at ${sizeText(settings.targetSize)} next. ${kept}`;
}

function SizeInputs({
  size,
  names,
  invalid,
  disabled,
  onChange,
}: {
  size: ImportEditorSettings["targetSize"];
  names: { width: string; height: string };
  invalid?: boolean;
  disabled: boolean;
  onChange?: (size: ImportEditorSettings["targetSize"]) => void;
}) {
  const edgeValid = (edge: "width" | "height") =>
    targetSizeSchema.safeParse({ width: size[edge], height: size[edge] })
      .success;
  // Mark the wrong edge only; both when each is fine but the pair is not.
  const pairInvalid = edgeValid("width") && edgeValid("height");
  const input = (edge: "width" | "height") => (
    <Input
      type="number"
      aria-label={names[edge]}
      aria-invalid={
        (invalid === true && (pairInvalid || !edgeValid(edge))) || undefined
      }
      min={1}
      value={size[edge] || ""}
      disabled={disabled}
      onChange={(event) => {
        onChange?.({ ...size, [edge]: event.target.valueAsNumber });
      }}
    />
  );
  return (
    <div className="text-caption flex items-center gap-2 font-mono">
      {input("width")}×{input("height")}px
    </div>
  );
}

function SpriteSize({
  values,
  source,
  invalid,
  disabled,
  onChange,
}: {
  values: ImportFormValues;
  source: ImportInspection;
  invalid: boolean;
  disabled: boolean;
  onChange: (next: Partial<ImportFormValues>) => void;
}) {
  const choices: { value: SizeChoice; label: string }[] = [
    ...offeredEdges(source).map((edge) => ({
      value: `${edge}` as const,
      label: String(edge),
    })),
    { value: "custom", label: "Custom" },
    { value: "source", label: "Source size" },
  ];
  const { targetSize } = settingsOf(values, source);
  return (
    <div className="import-size import-sprite-size">
      <div className="text-label flex justify-between gap-2">
        <strong>Sprite size</strong>
        {!invalid && (
          <span className="text-workbench-label-text font-mono">
            {targetSize.width} × {targetSize.height} px
          </span>
        )}
      </div>
      <ToggleGroup
        aria-label="Sprite size"
        value={[values.choice]}
        disabled={disabled}
        onValueChange={([value]) => {
          const next = choices.find((choice) => choice.value === value)?.value;
          if (next === undefined) {
            return;
          }
          // Custom starts from the size that was selected.
          const start = targetSizeSchema.safeParse(targetSize);
          onChange({
            choice: next,
            ...(next === "custom" && {
              custom: start.success ? start.data : fitEdge(64, source),
            }),
          });
        }}
      >
        {choices.map(({ value, label }) => (
          <ToggleGroupItem key={value} value={value}>
            {label}
          </ToggleGroupItem>
        ))}
      </ToggleGroup>
      {values.choice === "custom" && (
        <SizeInputs
          size={values.custom}
          names={{ width: "Sprite width", height: "Sprite height" }}
          invalid={invalid}
          disabled={disabled}
          onChange={(custom) => {
            onChange({ custom });
          }}
        />
      )}
    </div>
  );
}

function importLabel(setName: string | undefined) {
  return setName === undefined ? "Import and edit" : "Import and add";
}

function ImportSettingsForm({
  source,
  setName,
  pending,
  onConfirm,
  onCancel,
}: {
  source: ImportInspection;
  setName?: string;
  pending: boolean;
  onConfirm: (settings: ImportEditorSettings) => void;
  onCancel: () => void;
}) {
  const submit = useFirstFocus(!pending);
  const enlargement = enlargementNote(source);
  const form = useForm({
    defaultValues: startingValues(source),
    onSubmit: ({ value }) => {
      const settings = settingsOf(value, source);
      if (isValidSize(settings, source)) {
        onConfirm(settings);
      }
    },
  });
  return (
    <form
      className="import-control-plate"
      onSubmit={(event) => {
        event.preventDefault();
        if (!pending) {
          void form.handleSubmit();
        }
      }}
    >
      <form.Field name="artType">
        {(field) => (
          <div className="import-mode">
            <p className="text-label font-medium">Mode</p>
            <ToggleGroup
              aria-label="Import mode"
              value={[field.state.value]}
              onValueChange={(value) => {
                if (value[0] === "pixelArt" || value[0] === "hd") {
                  field.handleChange(value[0]);
                }
              }}
              disabled={pending}
            >
              <ToggleGroupItem
                className="flex-1"
                value="pixelArt"
                disabled={!source.pixelArtEligible}
              >
                Pixel art
              </ToggleGroupItem>
              <ToggleGroupItem className="flex-1" value="hd">
                HD
              </ToggleGroupItem>
            </ToggleGroup>
          </div>
        )}
      </form.Field>
      <form.Subscribe selector={(state) => state.values}>
        {(values) => {
          const settings = settingsOf(values, source);
          const valid = isValidSize(settings, source);
          return (
            <>
              {values.artType === "hd" ? (
                <div className="import-size">
                  <strong className="text-label">Size</strong>
                  <SizeInputs
                    size={settings.targetSize}
                    names={{ width: "Target width", height: "Target height" }}
                    disabled
                  />
                </div>
              ) : (
                <SpriteSize
                  values={values}
                  source={source}
                  invalid={!valid}
                  disabled={pending}
                  onChange={(next) => {
                    if (next.custom !== undefined) {
                      form.setFieldValue("custom", next.custom);
                    }
                    if (next.choice !== undefined) {
                      form.setFieldValue("choice", next.choice);
                    }
                  }}
                />
              )}
              <div className="import-actions">
                <Button
                  type="button"
                  variant="secondary"
                  onClick={onCancel}
                  disabled={pending}
                >
                  Cancel
                </Button>
                <Button ref={submit} type="submit" disabled={pending || !valid}>
                  {pending ? "Importing PNG…" : importLabel(setName)}
                </Button>
              </div>
              <p
                className="import-control-note"
                data-tone={valid ? undefined : "error"}
                role={valid ? undefined : "alert"}
              >
                {valid &&
                  values.artType === "pixelArt" &&
                  enlargement !== null && <strong>{enlargement} </strong>}
                {settingsNote(settings, source, setName)}
              </p>
            </>
          );
        }}
      </form.Subscribe>
    </form>
  );
}

function existingWorkText(work: ImportWork | undefined) {
  if (work === undefined) {
    return null;
  }
  if (work.kind === "asset") {
    return `It became the Asset ${work.name}.`;
  }
  return work.saved.origin === "import"
    ? "Nothing was made from it yet."
    : `Its newest result is ${stepLabel(work.saved)}.`;
}

function ExistingImport({
  existing,
  work,
  setName,
  pending,
  onOpen,
  onImportAgain,
  onCancel,
}: {
  existing: NonNullable<ImportInspection["existing"]>;
  /** Missing while the Library is still being read. */
  work?: ImportWork;
  setName?: string;
  pending: boolean;
  onOpen: (work: ImportWork) => void;
  onImportAgain: () => void;
  onCancel: () => void;
}) {
  const open = useFirstFocus(!pending && work !== undefined);
  const openLabel =
    setName === undefined ? work && openWorkLabel(work) : `Add to ${setName}`;
  return (
    <section
      className="import-control-plate import-existing"
      aria-label="Already in this project"
    >
      <div>
        <h2>Already in this project</h2>
        <p>
          {existing.fileName === undefined
            ? "The same image was imported before."
            : `The same image was imported as ${existing.fileName}.`}{" "}
          {existingWorkText(work)}
        </p>
      </div>
      <div className="import-actions">
        <Button variant="secondary" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button variant="secondary" onClick={onImportAgain} disabled={pending}>
          Import again
        </Button>
        <Button
          ref={open}
          className="import-open-existing"
          title={openLabel}
          onClick={() => {
            if (work) {
              onOpen(work);
            }
          }}
          disabled={pending || work === undefined}
        >
          <span>{openLabel ?? "Open existing"}</span>
        </Button>
      </div>
    </section>
  );
}

interface ConfirmationProps {
  draft: ImportDraft;
  pending: boolean;
  error?: unknown;
  saved?: Candidate;
  settings?: ImportEditorSettings;
  /** The Reference Set this import goes into, instead of the editor. */
  setName?: string;
  onChange: () => void;
  onCancel: () => void;
  onConfirm: (settings: ImportEditorSettings) => void;
  onContinue: () => void;
  /** What "Already in this project" opens. */
  existingWork?: ImportWork;
  onOpenExisting: (work: ImportWork) => void;
  onImportAgain: () => void;
}

function ImportComplete({
  name,
  setName,
  onContinue,
}: {
  name: string;
  setName?: string;
  onContinue: () => void;
}) {
  const next = useFirstFocus();
  useEffect(() => {
    const timer = window.setTimeout(onContinue, 1000);
    return () => {
      window.clearTimeout(timer);
    };
  }, [onContinue]);

  return (
    <output className="import-control-plate import-complete">
      <div>
        <span className="sr-only">Import complete</span>
        <strong title={name}>{name}</strong>
        <p>Saved locally</p>
      </div>
      <Button ref={next} variant="ghost" onClick={onContinue}>
        {setName === undefined ? "Opening in Editor…" : `Opening ${setName}…`}
      </Button>
    </output>
  );
}

function ImportFailure({
  message,
  pending,
  onCancel,
  onRetry,
  onChange,
}: {
  message: string;
  pending: boolean;
  onCancel: () => void;
  /** Set when the same selection can be tried again. */
  onRetry?: () => void;
  onChange: () => void;
}) {
  const action = useFirstFocus(!pending);
  return (
    <div className="import-error-plate" role="alert">
      <div>
        <h2>{message}</h2>
        <p>No Candidate was created.</p>
      </div>
      <div className="import-actions">
        <Button variant="secondary" onClick={onCancel} disabled={pending}>
          Cancel
        </Button>
        <Button ref={action} onClick={onRetry ?? onChange} disabled={pending}>
          {onRetry ? "Retry import" : "Choose PNG…"}
        </Button>
      </div>
    </div>
  );
}

function ImportOutcome({
  existingWork,
  setName,
  draft,
  pending,
  error,
  saved,
  settings,
  onChange,
  onCancel,
  onConfirm,
  onContinue,
  onOpenExisting,
  onImportAgain,
}: ConfirmationProps) {
  if (saved) {
    return (
      <ImportComplete
        key={saved.resultId}
        name={fileName(draft.file)}
        setName={setName}
        onContinue={onContinue}
      />
    );
  }
  const failure = draft.error ?? error;
  const source = draft.inspection;
  const retryable =
    error instanceof ORPCError &&
    (error.code === "COPY_FAILED" || error.code === "ACTION_CONFLICT") &&
    source !== undefined &&
    settings !== undefined;
  if (failure !== null && failure !== undefined) {
    return (
      <ImportFailure
        message={errorMessage(failure, "Could not import the PNG. Try again.")}
        pending={pending}
        onCancel={onCancel}
        onRetry={
          retryable
            ? () => {
                onConfirm(settings);
              }
            : undefined
        }
        onChange={onChange}
      />
    );
  }
  if (source?.existing !== undefined && draft.importAgain !== true) {
    const { existing } = source;
    return (
      <ExistingImport
        existing={existing}
        work={existingWork}
        setName={setName}
        pending={pending}
        onOpen={onOpenExisting}
        onImportAgain={onImportAgain}
        onCancel={onCancel}
      />
    );
  }
  if (source) {
    return (
      <ImportSettingsForm
        key={source.selectionId}
        source={source}
        setName={setName}
        pending={pending}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    );
  }
  return <output>Reading PNG…</output>;
}
export function ImportConfirmation({
  existingWork,
  setName,
  draft,
  pending,
  error,
  saved,
  settings,
  onChange,
  onCancel,
  onConfirm,
  onContinue,
  onOpenExisting,
  onImportAgain,
}: ConfirmationProps) {
  useEscapeBack(
    ".import-scene",
    () => {
      if (!pending) {
        (saved ? onContinue : onCancel)();
      }
    },
    true
  );
  const source = draft.inspection;
  const failure = draft.error ?? error;
  const name = fileName(draft.file);
  let title = `Import ${name}`;
  if (failure !== null && failure !== undefined) {
    title = `Couldn’t import ${name}`;
  }
  if (saved) {
    title = `${name} imported`;
  }
  let metadata = source
    ? `PNG · ${source.width} × ${source.height} px · ${(source.byteLength / 1024).toFixed(1)} KB`
    : "PNG · not decoded";
  if (saved) {
    metadata = "Original file · unchanged";
  }
  return (
    <section className="import-scene" aria-label="Import PNG">
      <header className="import-headline">
        <h1 title={title}>{title}</h1>
        <div className="import-file-chip">
          <div className="min-w-0">
            <p title={draft.file} className="truncate font-mono">
              {formatPath(draft.file, 56)}
            </p>
            <p className="text-caption text-workbench-label-text font-mono">
              {metadata}
            </p>
          </div>
          {!saved && (
            <Button
              variant="secondary"
              size="sm"
              onClick={onChange}
              disabled={pending}
            >
              Change…
            </Button>
          )}
        </div>
      </header>
      <SourcePrint draft={draft} saved={saved} settings={settings} />
      <ImportOutcome
        existingWork={existingWork}
        setName={setName}
        draft={draft}
        pending={pending}
        error={error}
        saved={saved}
        settings={settings}
        onChange={onChange}
        onCancel={onCancel}
        onConfirm={onConfirm}
        onContinue={onContinue}
        onOpenExisting={onOpenExisting}
        onImportAgain={onImportAgain}
      />
    </section>
  );
}
