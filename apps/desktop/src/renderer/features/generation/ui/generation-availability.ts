import type { CodexDiagnosis } from "@gameartcraft/contracts";

// Presentation of the core's current diagnosis, not a separate capability check.
export function generationAvailability(diagnosis: CodexDiagnosis | undefined) {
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

export function allowsGeneration(diagnosis: CodexDiagnosis | undefined) {
  const availability = generationAvailability(diagnosis);
  return availability === "firstGeneration" || availability === "verified";
}
