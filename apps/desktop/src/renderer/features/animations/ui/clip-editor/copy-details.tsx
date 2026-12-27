import { Button } from "@gameartcraft/ui/components/button";
import { useMutation } from "@tanstack/react-query";

/** Puts the lines of a failure report on the clipboard. */
export function CopyDetails({ lines }: { lines: readonly string[] }) {
  const copy = useMutation({
    networkMode: "always",
    mutationFn: async () => {
      await navigator.clipboard.writeText(lines.join("\n"));
    },
  });
  let label = "Copy details";
  if (copy.isSuccess) {
    label = "Details copied";
  } else if (copy.isError) {
    label = "Couldn’t copy";
  }
  return (
    <Button
      type="button"
      variant="secondary"
      aria-live="polite"
      onClick={() => {
        copy.mutate();
      }}
    >
      {label}
    </Button>
  );
}
