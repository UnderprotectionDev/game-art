import { styleProfileRulesLimit } from "@gameartcraft/contracts";
import { useEffect, useLayoutEffect, useRef } from "react";

// Chromium groups paragraphs in divs. A trailing br is its caret placeholder.
function readRules(editor: HTMLElement): string {
  const lines: string[] = [];
  let inline: string | null = null;
  for (const node of editor.childNodes) {
    if (node instanceof HTMLDivElement) {
      if (inline !== null) {
        lines.push(inline);
      }
      lines.push(readRules(node));
      inline = null;
    } else if (node instanceof HTMLBRElement) {
      if (node.nextSibling) {
        lines.push(inline ?? "");
        inline = "";
      }
    } else {
      inline = (inline ?? "") + (node.textContent ?? "");
    }
  }
  if (inline !== null) {
    lines.push(inline);
  }
  return lines.join("\n");
}

export function StyleRulesField({
  value,
  disabled,
  error,
  onChange,
}: {
  value: string;
  disabled: boolean;
  error?: string;
  onChange: (value: string) => void;
}) {
  const field = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const editor = field.current;
    // Only write on mount or on an external reset to preserve caret and undo.
    if (!editor || (editor.hasChildNodes() && readRules(editor) === value)) {
      return;
    }
    const { ownerDocument } = editor;
    const paragraphs = value.split("\n").map((line) => {
      const paragraph = ownerDocument.createElement("div");
      paragraph.append(line || ownerDocument.createElement("br"));
      return paragraph;
    });
    editor.replaceChildren(...paragraphs);
    delete editor.dataset.leadingText;
  }, [value]);
  useEffect(() => {
    const editor = field.current;
    const preventFormatting = (event: InputEvent) => {
      if (event.inputType.startsWith("format")) {
        event.preventDefault();
      }
    };
    editor?.addEventListener("beforeinput", preventFormatting);
    return () => {
      editor?.removeEventListener("beforeinput", preventFormatting);
    };
  }, []);
  return (
    <>
      <div className="ad-rules-heading">
        <button
          type="button"
          id="ad-rules-label"
          aria-controls="ad-rules"
          tabIndex={-1}
          disabled={disabled}
          onClick={() => {
            field.current?.focus();
          }}
        >
          Style rules
        </button>
        <span>
          {value.length} / {styleProfileRulesLimit}
        </span>
      </div>
      <div
        ref={field}
        id="ad-rules"
        // oxlint-disable-next-line jsx-a11y/prefer-tag-over-role -- Textareas cannot space paragraphs independently.
        role="textbox"
        aria-labelledby="ad-rules-label"
        aria-multiline="true"
        aria-disabled={disabled}
        aria-invalid={error !== undefined}
        aria-describedby={error === undefined ? undefined : "ad-rules-error"}
        aria-placeholder="Describe how assets should look…"
        className="ad-rules-well"
        data-empty={value.length === 0}
        contentEditable={!disabled}
        tabIndex={disabled ? -1 : 0}
        onInput={(event) => {
          const editor = event.currentTarget;
          editor.toggleAttribute(
            "data-leading-text",
            editor.firstChild?.nodeType === Node.TEXT_NODE
          );
          onChange(readRules(editor));
        }}
        onPaste={(event) => {
          event.preventDefault();
          // oxlint-disable-next-line typescript/no-deprecated -- Chromium text insertion preserves native paste undo.
          event.currentTarget.ownerDocument.execCommand(
            "insertText",
            false,
            event.clipboardData.getData("text/plain")
          );
        }}
        onDrop={(event) => {
          event.preventDefault();
        }}
      />
      {error !== undefined && (
        <p id="ad-rules-error" className="ad-error" role="alert">
          {error}
        </p>
      )}
    </>
  );
}
