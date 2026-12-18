import { randomUUID } from "node:crypto";

import {
  exportReceiptInputSchema,
  writePngInputSchema,
  writePngRequestSchema,
} from "@gameartcraft/contracts";
import type {
  ExportReceiptInput,
  ExportReceiptDestination,
  WritePngInput,
  WritePngResult,
  WritePngRequest,
} from "@gameartcraft/contracts";

interface SelectedDestination {
  file: string;
  confirmedVersion: string | null;
}

type Reservation = {
  input: WritePngInput;
  id: string;
} & (
  | { state: "empty" }
  | {
      state: "selected" | "writing" | "validationFailed";
      destination: SelectedDestination;
    }
);

function matchesSelection(expected: WritePngRequest, actual: WritePngRequest) {
  return (
    expected.selectionId === actual.selectionId &&
    expected.projectId === actual.projectId &&
    expected.revisionId === actual.revisionId
  );
}

export function createExportSelection(
  hasOpenProject: (projectId: string) => Promise<boolean>,
  getReceipt: (
    input: ExportReceiptInput,
    verifyReplacement: boolean
  ) => Promise<ExportReceiptDestination | null>
) {
  let reservation: Reservation | undefined;
  let session = 0;
  const retryDestination = (request: WritePngRequest) =>
    reservation?.state === "validationFailed" &&
    matchesSelection(
      { ...reservation.input, selectionId: reservation.id },
      request
    )
      ? reservation.destination
      : null;
  const reserve = async (input: WritePngInput, retry?: WritePngRequest) => {
    const selectingSession = session;
    if (
      !(await hasOpenProject(input.projectId)) ||
      selectingSession !== session ||
      (retry !== undefined && retryDestination(retry) === null)
    ) {
      return null;
    }
    reservation = { id: randomUUID(), input, state: "empty" };
    return reservation.id;
  };
  function reserveFromMessage(
    value: unknown,
    isRetry: boolean
  ): Promise<string | null> | null {
    if (!isRetry) {
      const input = writePngInputSchema.safeParse(value);
      return input.success ? reserve(input.data) : null;
    }
    const retry = writePngRequestSchema.safeParse(value);
    if (!retry.success) {
      return null;
    }
    const { projectId, revisionId } = retry.data;
    return reserve({ projectId, revisionId }, retry.data);
  }
  return {
    clear() {
      reservation = undefined;
      session += 1;
    },
    // This bridge accepts messages only from Main's private parent port.
    receive(
      message: unknown
    ):
      | Promise<string | ExportReceiptDestination | null>
      | SelectedDestination
      | boolean
      | null
      | undefined {
      if (
        typeof message !== "object" ||
        message === null ||
        !("type" in message)
      ) {
        return undefined;
      }
      const input: unknown = Reflect.get(message, "input");
      if (message.type === "export:reserve") {
        return reserveFromMessage(
          input,
          Reflect.get(message, "retry") === true
        );
      }
      if (message.type === "export:retry-destination") {
        const retry = writePngRequestSchema.safeParse(input);
        return retry.success ? retryDestination(retry.data) : null;
      }
      if (message.type === "export:receipt") {
        const receipt = exportReceiptInputSchema.safeParse(input);
        return receipt.success
          ? getReceipt(
              receipt.data,
              Reflect.get(message, "verifyReplacement") === true
            )
          : null;
      }
      if (message.type !== "export:destination") {
        return undefined;
      }
      if (
        reservation?.state !== "empty" ||
        !("id" in message) ||
        message.id !== reservation.id ||
        !("file" in message) ||
        typeof message.file !== "string" ||
        !("confirmedVersion" in message) ||
        (message.confirmedVersion !== null &&
          typeof message.confirmedVersion !== "string")
      ) {
        return false;
      }
      reservation = {
        ...reservation,
        state: "selected",
        destination: {
          file: message.file,
          confirmedVersion: message.confirmedVersion,
        },
      };
      return true;
    },
    async write(
      input: WritePngRequest,
      run: (
        revision: WritePngInput,
        file: string,
        confirmedVersion: string | null
      ) => Promise<WritePngResult>
    ): Promise<WritePngResult> {
      const current = reservation;
      if (
        current?.state !== "selected" ||
        !matchesSelection({ ...current.input, selectionId: current.id }, input)
      ) {
        return { Err: "DESTINATION_REQUIRED" };
      }
      const writing = { ...current, state: "writing" } as const;
      reservation = writing;
      const { file, confirmedVersion } = current.destination;
      try {
        const result = await run(current.input, file, confirmedVersion);
        if (
          reservation === writing &&
          "Err" in result &&
          result.Err === "VALIDATION_FAILED"
        ) {
          reservation = { ...writing, state: "validationFailed" };
        }
        return result;
      } finally {
        if (reservation === writing) {
          reservation = undefined;
        }
      }
    },
  };
}
