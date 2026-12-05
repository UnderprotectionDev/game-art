"use client";

import { cva, type VariantProps } from "class-variance-authority";
import * as React from "react";

import { cn } from "../lib/utils";
import { Button } from "./button";

/*
 * Paper: Components · Extra primitives › Card · Code block diff. Read-only
 * monospace with a flat #2A2A2A header bar and a recessed #141414 body
 * well, 28px lines, Atkinson Hyperlegible Mono 14; the block sits in a 1px
 * #404040 ring with radius 8.
 */
function CodeBlock({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="code-block"
      className={cn(
        "group/code-block rounded-card text-data text-workbench-text has-[>[data-slot=code-block-content]:focus-visible]:ring-workbench-focus has-[>[data-slot=code-block-content]:focus-visible]:ring-offset-workbench-background relative flex w-full min-w-0 flex-col overflow-hidden leading-5 shadow-[0_0_0_1px_var(--color-workbench-border)] has-[>[data-slot=code-block-content]:focus-visible]:ring-2 has-[>[data-slot=code-block-content]:focus-visible]:ring-offset-2",
        className
      )}
      {...props}
    />
  );
}

function CodeBlockHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="code-block-header"
      className={cn(
        // Paper: 56px flat #2A2A2A bar, 16px start / 12px end padding.
        "bg-workbench-surface-quiet text-workbench-muted-text flex h-[56px] min-w-0 shrink-0 items-center justify-between gap-2 pr-3 pl-4 *:has-[>[data-slot=code-block-title]]:min-w-0",
        className
      )}
      {...props}
    />
  );
}

function CodeBlockTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="code-block-title"
      className={cn(
        // Paper: file name in mono 14/20 #F2F2F2.
        "text-data text-workbench-text min-w-0 truncate font-mono leading-5 [&_svg]:pointer-events-none [&_svg]:inline-block [&_svg]:align-middle [&_svg:not([class*='size-'])]:size-3.5 *:[svg]:me-1.5",
        className
      )}
      {...props}
    />
  );
}

function CodeBlockActions({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="code-block-actions"
      className={cn(
        // Paper: diff counts and Copy, 16px apart.
        "ms-auto flex shrink-0 items-center gap-4 [[data-slot=code-block]>&]:absolute [[data-slot=code-block]>&]:end-2 [[data-slot=code-block]>&]:top-2 [[data-slot=code-block]>&]:z-10 [[data-slot=code-block]>&]:opacity-0 [[data-slot=code-block]>&]:transition-opacity [[data-slot=code-block]>&]:group-focus-within/code-block:opacity-100 [[data-slot=code-block]>&]:group-hover/code-block:opacity-100 [[data-slot=code-block]>&]:pointer-coarse:opacity-100",
        className
      )}
      {...props}
    />
  );
}

function CodeBlockCopyButton({
  value,
  variant = "secondary",
  size = "compact",
  className,
  onClick,
  ...props
}: React.ComponentProps<typeof Button> & { value: string }) {
  const [copied, setCopied] = React.useState(false);

  React.useEffect(() => {
    if (!copied) {
      return;
    }

    const timeout = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timeout);
  }, [copied]);

  return (
    <>
      <Button
        data-slot="code-block-copy-button"
        data-copied={copied || undefined}
        variant={variant}
        size={size}
        // Paper: Utility button, 36px face, label 14/18, hit area ≥ 44 × 44.
        className={cn("text-action-compact relative leading-[18px]", className)}
        onClick={(event) => {
          onClick?.(event);
          navigator.clipboard
            .writeText(value)
            .then(() => setCopied(true))
            .catch(() => {});
        }}
        {...props}
      >
        {copied ? "Copied" : "Copy"}
      </Button>
      <span aria-live="polite" className="sr-only">
        {copied ? "Copied" : ""}
      </span>
    </>
  );
}

function CodeBlockContent({
  className,
  children,
  style,
  wrap = false,
  lineNumbers = false,
  startLine = 1,
  ...props
}: React.ComponentProps<"pre"> & {
  wrap?: boolean;
  lineNumbers?: boolean;
  startLine?: number;
}) {
  return (
    <pre
      data-slot="code-block-content"
      data-wrap={wrap || undefined}
      data-numbered={lineNumbers || undefined}
      dir="ltr"
      tabIndex={0}
      style={{ counterReset: `line ${startLine - 1}`, ...style }}
      className={cn(
        // Paper: recessed #141414 well with inner shade and light, 6px
        // vertical padding.
        "scroll-fade-x data-wrap:scroll-fade-y bg-workbench-preview text-data text-workbench-text min-h-0 min-w-0 scrollbar-thin overflow-auto py-[6px] text-start font-mono leading-5 shadow-[inset_0_1px_2px_var(--color-workbench-well-shade),inset_0_-1px_0_var(--color-workbench-well-light)] outline-none data-wrap:wrap-break-word data-wrap:whitespace-pre-wrap",
        className
      )}
      {...props}
    >
      <code
        data-slot="code-block-code"
        className="grid min-h-lh min-w-max content-start in-data-numbered:grid-cols-[auto_1fr] in-data-wrap:min-w-0"
      >
        {lineNumbers && typeof children === "string"
          ? children
              .replace(/\n$/, "")
              .split("\n")
              .map((line, index) => (
                <CodeBlockLine key={index}>{line}</CodeBlockLine>
              ))
          : children}
      </code>
    </pre>
  );
}

/*
 * Paper: 28px lines; a 56px number gutter (mono 13/16 #ABABAB, 16px end
 * padding), then a 24px marker column (+ / − in bold) before the code.
 */
const codeBlockLineVariants = cva(
  "in-data-numbered:before:text-label in-data-numbered:before:text-workbench-faint-text relative block min-h-7 py-1 after:absolute after:start-0 after:top-1 after:w-6 after:font-bold after:select-none in-data-numbered:col-span-2 in-data-numbered:grid in-data-numbered:grid-cols-subgrid in-data-numbered:[counter-increment:line] in-data-numbered:before:w-[56px] in-data-numbered:before:self-center in-data-numbered:before:pr-4 in-data-numbered:before:text-end in-data-numbered:before:leading-4 in-data-numbered:before:content-[counter(line)] in-data-numbered:before:select-none in-data-numbered:after:start-[56px] in-data-numbered:supports-[content:counter(line)_/_'']:before:content-[counter(line)_/_'']",
  {
    variants: {
      variant: {
        default: "",
        added:
          "bg-workbench-success-wash after:text-workbench-success-soft after:content-['+']",
        removed:
          "bg-workbench-danger-wash after:text-workbench-danger-soft after:content-['−']",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

function CodeBlockLine({
  className,
  variant = "default",
  children,
  ...props
}: React.ComponentProps<"span"> & VariantProps<typeof codeBlockLineVariants>) {
  // An empty line holds a newline so copying a selection keeps blank lines.
  const empty =
    children === undefined ||
    children === null ||
    children === "" ||
    (Array.isArray(children) && children.length === 0);

  return (
    <span
      data-slot="code-block-line"
      data-variant={variant}
      className={cn(codeBlockLineVariants({ variant }), className)}
      {...props}
    >
      <span data-slot="code-block-line-content" className="min-w-0 pl-6">
        {empty ? "\n" : children}
      </span>
    </span>
  );
}

function CodeBlockFooter({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="code-block-footer"
      className={cn(
        "text-workbench-muted-text flex min-w-0 shrink-0 items-center gap-2 px-3 pb-3",
        className
      )}
      {...props}
    />
  );
}

export {
  CodeBlock,
  CodeBlockHeader,
  CodeBlockTitle,
  CodeBlockActions,
  CodeBlockCopyButton,
  CodeBlockContent,
  CodeBlockLine,
  CodeBlockFooter,
};
