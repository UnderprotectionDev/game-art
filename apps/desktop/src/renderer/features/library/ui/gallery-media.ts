import { galleryErrors } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";

export function galleryMediaIssue(error: unknown) {
  const code: unknown = error instanceof ORPCError ? error.code : undefined;
  if (code === "MEDIA_MISSING") {
    return {
      code,
      title: "Image missing",
      detail: "Put the file back, then open the project again.",
      status: "Media missing",
      tile: "Missing",
    };
  }
  if (code === "MEDIA_DECODE_FAILED" || code === "MEDIA_INVALID") {
    return {
      code,
      title:
        code === "MEDIA_DECODE_FAILED"
          ? "Can't decode PNG"
          : "Can't verify PNG",
      detail:
        "The saved file was changed or damaged. Put an unchanged copy back.",
      status: "Invalid PNG",
      tile: "Invalid",
    };
  }
  return {
    code:
      typeof code === "string" && Object.hasOwn(galleryErrors, code)
        ? code
        : "ARTIFACT_UNAVAILABLE",
    title: "Image unavailable",
    detail: "Check the project folder, then try again.",
    status: "Media unavailable",
    tile: "Unavailable",
  };
}
