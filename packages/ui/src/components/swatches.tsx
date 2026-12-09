export function Swatches({
  colors,
  label,
}: {
  colors: string[];
  label: string;
}) {
  return (
    <div className="space-y-2">
      <p className="text-caption text-workbench-muted-text">
        {colors.length} {colors.length === 1 ? "color" : "colors"}
      </p>
      <ul
        aria-label={label}
        className="grid list-none grid-cols-[repeat(auto-fill,minmax(90px,1fr))] gap-2"
      >
        {colors.map((color) => (
          <li
            key={color}
            className="border-workbench-divider rounded-control flex min-w-0 flex-col gap-1 border p-1"
          >
            <span
              aria-hidden="true"
              className="rounded-control h-6"
              style={{ backgroundColor: color }}
            />
            <span className="text-caption text-center font-mono">{color}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
