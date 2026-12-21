import type { CodexDiagnosis } from "@gameartcraft/contracts";

// Present the current diagnosis and the renderer's existing network status.
export function generationAvailability(
  diagnosis: CodexDiagnosis | undefined,
  online = true,
  enabled = true
) {
  if (!enabled) {
    return "disabled";
  }
  if (!online) {
    return "offline";
  }
  if (
    diagnosis?.status !== "chatgptSession" ||
    diagnosis.capabilityCheckFailed ||
    diagnosis.imageGenerationCapability === null
  ) {
    return "notVerified";
  }
  if (
    !diagnosis.imageGenerationCapability ||
    diagnosis.imageToolStatus === "unavailable"
  ) {
    return "unavailable";
  }
  return diagnosis.imageToolStatus === "verified"
    ? "verified"
    : "firstGeneration";
}

export function allowsGeneration(
  diagnosis: CodexDiagnosis | undefined,
  online = true,
  enabled = true
) {
  const availability = generationAvailability(diagnosis, online, enabled);
  return availability === "firstGeneration" || availability === "verified";
}
