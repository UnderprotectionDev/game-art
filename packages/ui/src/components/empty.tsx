import { cva, type VariantProps } from "class-variance-authority";

import { cn } from "../lib/utils";

/*
 * Paper: Components · Display + feedback › Card · Empty. First-run or
 * cleared state in a recessed #141414 well (1px #0A0A0A edge, radius 12):
 * 40/24 padding, 20px between header and the single next step, 12px inside
 * the header. Title 16/20 600; one sentence of help 14/22 #C9C9C9.
 */
function Empty({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="empty"
      className={cn(
        "rounded-overlay border-pixel-edge bg-workbench-preview text-workbench-text shadow-recessed flex w-full min-w-0 flex-1 flex-col items-center justify-center gap-5 border px-6 py-10 text-center font-sans text-balance",
        className
      )}
      {...props}
    />
  );
}

function EmptyHeader({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="empty-header"
      className={cn("flex max-w-sm flex-col items-center gap-3", className)}
      {...props}
    />
  );
}

const emptyMediaVariants = cva(
  "flex shrink-0 items-center justify-center [&_svg]:pointer-events-none [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-transparent",
        // Paper: flat 36px graphite block, radius 8, 20px glyph.
        icon: "rounded-card bg-workbench-control text-workbench-text size-9 [&_svg:not([class*='size-'])]:size-5",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
);

function EmptyMedia({
  className,
  variant = "default",
  ...props
}: React.ComponentProps<"div"> & VariantProps<typeof emptyMediaVariants>) {
  return (
    <div
      data-slot="empty-icon"
      data-variant={variant}
      className={cn(emptyMediaVariants({ variant, className }))}
      {...props}
    />
  );
}

function EmptyTitle({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="empty-title"
      className={cn(
        "text-subhead text-workbench-text leading-5 font-semibold",
        className
      )}
      {...props}
    />
  );
}

function EmptyDescription({ className, ...props }: React.ComponentProps<"p">) {
  return (
    <div
      data-slot="empty-description"
      className={cn(
        "text-action-compact leading-doc-body text-workbench-muted-text [&>a]:text-workbench-link max-w-[280px] [&>a]:underline [&>a]:decoration-1",
        className
      )}
      {...props}
    />
  );
}

function EmptyContent({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="empty-content"
      className={cn(
        "flex w-full max-w-sm min-w-0 flex-col items-center gap-2.5 text-balance",
        className
      )}
      {...props}
    />
  );
}

export {
  Empty,
  EmptyHeader,
  EmptyTitle,
  EmptyDescription,
  EmptyContent,
  EmptyMedia,
};
