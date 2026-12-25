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
import { useHotkey } from "@tanstack/react-hotkeys";
import { useCreateStore, useSelector } from "@tanstack/react-store";
import { useCallback, useEffect, useRef } from "react";

import { acceptsShortcuts, editorShortcuts } from "../../../shortcuts";

export interface ImportDraft {
  file: string;
  inspection?: ImportInspection;
  error?: unknown;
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

function isValidSize(settings: ImportEditorSettings, source: ImportInspection) {
  const { width, height } = settings.targetSize;
  const original = width === source.width && height === source.height;
  return (
    original ||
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
          <strong>{fileName(draft.file)}</strong>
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

function settingsNote(
  settings: ImportEditorSettings,
  source: ImportInspection
) {
  if (!isValidSize(settings, source)) {
    return "Choose the source size or a 1–128 px grid target.";
  }
  return settings.artType === "hd"
    ? "Review Source Size and prepare the HD delivery in the Editor."
    : "Review the Candidate in the Editor.";
}

function ImportSettingsForm({
  source,
  pending,
  onConfirm,
  onCancel,
}: {
  source: ImportInspection;
  pending: boolean;
  onConfirm: (settings: ImportEditorSettings) => void;
  onCancel: () => void;
}) {
  const defaults: ImportEditorSettings = {
    artType: "pixelArt",
    targetSize: { width: source.width, height: source.height },
  };
  const form = useForm({
    defaultValues: defaults,
    onSubmit: ({ value }) => {
      if (isValidSize(value, source)) {
        onConfirm(value);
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
                  if (value[0] === "hd") {
                    form.setFieldValue("targetSize", {
                      width: source.width,
                      height: source.height,
                    });
                  }
                }
              }}
              disabled={pending}
            >
              <ToggleGroupItem className="flex-1" value="pixelArt">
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
        {(settings) => (
          <>
            <div className="import-size">
              <div className="text-label flex justify-between gap-2">
                <strong>Size</strong>
                <span
                  className="text-workbench-label-text min-w-0 truncate font-mono"
                  title={fileName(source.file)}
                >
                  from {fileName(source.file)}
                </span>
              </div>
              <div className="text-caption flex items-center gap-2 font-mono">
                <form.Field name="targetSize.width">
                  {(field) => (
                    <Input
                      type="number"
                      aria-label="Target width"
                      min={1}
                      value={field.state.value || ""}
                      disabled={pending || settings.artType === "hd"}
                      onChange={(event) => {
                        field.handleChange(event.target.valueAsNumber);
                      }}
                    />
                  )}
                </form.Field>
                ×
                <form.Field name="targetSize.height">
                  {(field) => (
                    <Input
                      type="number"
                      aria-label="Target height"
                      min={1}
                      value={field.state.value || ""}
                      disabled={pending || settings.artType === "hd"}
                      onChange={(event) => {
                        field.handleChange(event.target.valueAsNumber);
                      }}
                    />
                  )}
                </form.Field>
                px
              </div>
            </div>
            <div className="import-control-note">
              <strong>Works offline</strong>
              <p>{settingsNote(settings, source)}</p>
            </div>
            <div className="import-actions">
              <Button
                type="button"
                variant="secondary"
                onClick={onCancel}
                disabled={pending}
              >
                Cancel
              </Button>
              <Button
                type="submit"
                disabled={pending || !isValidSize(settings, source)}
              >
                {pending ? "Importing PNG…" : "Import and edit"}
              </Button>
            </div>
          </>
        )}
      </form.Subscribe>
    </form>
  );
}

interface ConfirmationProps {
  draft: ImportDraft;
  pending: boolean;
  error?: unknown;
  saved?: Candidate;
  settings?: ImportEditorSettings;
  onChange: () => void;
  onCancel: () => void;
  onConfirm: (settings: ImportEditorSettings) => void;
  onContinue: () => void;
}

function ImportComplete({
  name,
  onContinue,
}: {
  name: string;
  onContinue: () => void;
}) {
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
      <Button variant="ghost" onClick={onContinue}>
        Opening in Editor…
      </Button>
    </output>
  );
}

function ImportOutcome({
  draft,
  pending,
  error,
  saved,
  settings,
  onChange,
  onCancel,
  onConfirm,
  onContinue,
}: ConfirmationProps) {
  if (saved) {
    return (
      <ImportComplete
        key={saved.resultId}
        name={fileName(draft.file)}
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
      <div className="import-error-plate" role="alert">
        <div>
          <h2>
            {errorMessage(failure, "Could not import the PNG. Try again.")}
          </h2>
          <p>No Candidate was created.</p>
        </div>
        <div className="import-actions">
          <Button variant="secondary" onClick={onCancel} disabled={pending}>
            Cancel
          </Button>
          {retryable ? (
            <Button
              onClick={() => {
                onConfirm(settings);
              }}
              disabled={pending}
            >
              Retry import
            </Button>
          ) : (
            <Button onClick={onChange} disabled={pending}>
              Choose PNG…
            </Button>
          )}
        </div>
      </div>
    );
  }
  if (source) {
    return (
      <ImportSettingsForm
        key={source.selectionId}
        source={source}
        pending={pending}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    );
  }
  return <output>Reading PNG…</output>;
}
export function ImportConfirmation({
  draft,
  pending,
  error,
  saved,
  settings,
  onChange,
  onCancel,
  onConfirm,
  onContinue,
}: ConfirmationProps) {
  const scene = useRef<HTMLElement>(null);
  useHotkey(editorShortcuts.back, saved ? onContinue : onCancel, {
    enabled: () => !pending && acceptsShortcuts(scene.current),
    ignoreInputs: true,
  });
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
    <section ref={scene} className="import-scene" aria-label="Import PNG">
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
        draft={draft}
        pending={pending}
        error={error}
        saved={saved}
        settings={settings}
        onChange={onChange}
        onCancel={onCancel}
        onConfirm={onConfirm}
        onContinue={onContinue}
      />
    </section>
  );
}
