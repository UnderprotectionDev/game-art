/** The pivot as the stage, the strip and the legend draw it. */
export function PivotMark({
  size,
  className,
}: {
  size: number;
  className?: string;
}) {
  return (
    <svg
      className={className}
      data-pivot
      width={size}
      height={size}
      viewBox="0 0 24 24"
      aria-hidden="true"
    >
      <path d="M12 6a6 6 0 1 0 0 12a6 6 0 1 0 0-12M12 1v7M12 16v7M1 12h7M16 12h7" />
    </svg>
  );
}
