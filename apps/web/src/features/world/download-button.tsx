import { buttonVariants } from "@gameartcraft/ui/components/button-variants";
import { Download } from "lucide-react";

/** The one orange action on screen. */
export function DownloadButton({ size }: { size?: "default" | "compact" }) {
  return (
    <a
      className={buttonVariants({ size: size ?? "default" })}
      href="/downloads/"
    >
      <Download aria-hidden="true" />
      Download for macOS
    </a>
  );
}
