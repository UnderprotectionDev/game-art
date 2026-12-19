import type { ComponentPropsWithoutRef, CSSProperties, ReactNode } from "react";

import { cn } from "@/lib/utils";

export type NotchedButtonVariant = "solid" | "outline";
export type NotchedButtonSize = "sm" | "md";

export interface NotchedButtonColors {
  /** Face color. */
  fill: string;
  /** Face color on hover (reference: 90% of the solid fill, muted for outline). */
  fillHover: string;
  /** Edge layer color (outline variant). */
  edge: string;
  text: string;
  focus: string;
}

interface NotchedOwnProps {
  variant?: NotchedButtonVariant;
  /** sm = 40 px, md = 48 px tall. */
  size?: NotchedButtonSize;
  /** Notch step in px: each corner is 2 steps of this size (reference: 4 px, 8x8 corner). */
  step?: number;
  /** Edge thickness in px for the outline variant. */
  edgeWidth?: number;
  colors?: Partial<NotchedButtonColors>;
  className?: string;
  children?: ReactNode;
}

type NotchedButtonAsButton = NotchedOwnProps &
  Omit<ComponentPropsWithoutRef<"button">, keyof NotchedOwnProps> & {
    href?: undefined;
  };

type NotchedButtonAsLink = NotchedOwnProps &
  Omit<ComponentPropsWithoutRef<"a">, keyof NotchedOwnProps> & {
    href: string;
  };

export type NotchedButtonProps = NotchedButtonAsButton | NotchedButtonAsLink;

const SOLID_COLORS: NotchedButtonColors = {
  edge: "transparent",
  fill: "#0a0a0a",
  fillHover: "color-mix(in oklab, #0a0a0a 90%, transparent)",
  focus: "#0066ff",
  text: "#ffffff",
};

const OUTLINE_COLORS: NotchedButtonColors = {
  edge: "#e5e5e5",
  fill: "#ffffff",
  fillHover: "#f5f5f5",
  focus: "#0066ff",
  text: "#0a0a0a",
};

/** 20-point polygon: every corner steps in twice by `s` px. */
function notchPolygon(s: number) {
  const a = `${s}px`;
  const b = `${s * 2}px`;
  const ra = `calc(100% - ${a})`;
  const rb = `calc(100% - ${b})`;
  return `polygon(${[
    `${b} 0`,
    `${rb} 0`,
    `${rb} ${a}`,
    `${ra} ${a}`,
    `${ra} ${b}`,
    `100% ${b}`,
    `100% ${rb}`,
    `${ra} ${rb}`,
    `${ra} ${ra}`,
    `${rb} ${ra}`,
    `${rb} 100%`,
    `${b} 100%`,
    `${b} ${ra}`,
    `${a} ${ra}`,
    `${a} ${rb}`,
    `0 ${rb}`,
    `0 ${b}`,
    `${a} ${b}`,
    `${a} ${a}`,
    `${b} ${a}`,
  ].join(", ")})`;
}

const LAYER_TRANSITION =
  "transition-colors duration-150 ease-[cubic-bezier(0.4,0,0.2,1)]";

export default function NotchedButton(props: NotchedButtonProps) {
  const {
    variant = "solid",
    size = "md",
    step = 4,
    edgeWidth = 1,
    colors,
    className,
    children,
    style,
    ...rest
  } = props;
  const notch = Math.max(1, Math.round(step));
  const edge = Math.max(0, Math.round(edgeWidth));
  const palette = {
    ...(variant === "solid" ? SOLID_COLORS : OUTLINE_COLORS),
    ...colors,
  };
  const clipPath = notchPolygon(notch);
  const cssVars = {
    "--nb-edge": palette.edge,
    "--nb-fill": palette.fill,
    "--nb-fill-hover": palette.fillHover,
    "--nb-focus": palette.focus,
    "--nb-text": palette.text,
    ...style,
  } as CSSProperties;

  const rootClass = cn(
    "group relative inline-flex cursor-pointer items-center justify-center px-7 text-base text-(--nb-text) select-none",
    "outline-(--nb-focus) focus-visible:outline-2 focus-visible:outline-offset-2",
    "disabled:cursor-not-allowed disabled:opacity-50 aria-disabled:cursor-not-allowed aria-disabled:opacity-50",
    size === "md" ? "h-12" : "h-10",
    variant === "solid" ? "font-semibold" : "font-medium",
    className
  );

  const content = (
    <>
      {variant === "outline" ? (
        <span
          aria-hidden
          className="absolute inset-0 bg-(--nb-edge)"
          style={{ clipPath }}
        />
      ) : null}
      <span
        aria-hidden
        className={cn(
          "absolute bg-(--nb-fill) group-enabled:group-hover:bg-(--nb-fill-hover) group-[[href]]:group-hover:bg-(--nb-fill-hover)",
          LAYER_TRANSITION
        )}
        style={{ clipPath, inset: variant === "outline" ? edge : 0 }}
      />
      <span className="relative">{children}</span>
    </>
  );

  if (rest.href !== undefined) {
    const anchorProps = rest as Omit<
      NotchedButtonAsLink,
      keyof NotchedOwnProps
    >;
    return (
      <a {...anchorProps} className={rootClass} style={cssVars}>
        {content}
      </a>
    );
  }
  const { type = "button", ...buttonProps } = rest as Omit<
    NotchedButtonAsButton,
    keyof NotchedOwnProps
  >;
  if (type === "submit") {
    return (
      <button
        {...buttonProps}
        className={rootClass}
        style={cssVars}
        type="submit"
      >
        {content}
      </button>
    );
  }
  return (
    <button
      {...buttonProps}
      className={rootClass}
      style={cssVars}
      type="button"
    >
      {content}
    </button>
  );
}
