import { formatPath, plainPath } from "@gameartcraft/ui/lib/data-format";

/** Shortened on screen; hover and copy give the whole path. */
export function PathValue({ path }: { path: string }) {
  return (
    <span
      data-path
      title={plainPath(path)}
      onCopy={(event) => {
        event.preventDefault();
        event.clipboardData.setData("text/plain", plainPath(path));
      }}
    >
      {formatPath(path)}
    </span>
  );
}
