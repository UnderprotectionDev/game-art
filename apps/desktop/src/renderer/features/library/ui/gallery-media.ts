import { galleryErrors } from "@gameartcraft/contracts";
import { ORPCError } from "@orpc/client";

export function galleryMediaIssue(error: unknown) {
  const code: unknown = error instanceof ORPCError ? error.code : undefined;
  if (code === "MEDIA_MISSING") {
    return {
      code,
      title: "Image unavailable",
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
    status: "Media unavailable",
    tile: "Unavailable",
  };
}
