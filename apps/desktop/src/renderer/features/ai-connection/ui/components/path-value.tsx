import { formatPath } from "@gameartcraft/ui/lib/data-format";

/** Shortened on screen; hover and copy give the whole path. */
export function PathValue({ path }: { path: string }) {
  return (
    <span
      data-path
      title={path}
      onCopy={(event) => {
        event.preventDefault();
        event.clipboardData.setData("text/plain", path);
      }}
    >
      {formatPath(path)}
    </span>
  );
}
