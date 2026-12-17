import { randomUUID } from "node:crypto";

import {
  exportReceiptInputSchema,
  writePngInputSchema,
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

interface Reservation {
  input: WritePngInput;
  id: string;
  destination?: SelectedDestination;
}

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
  const reserve = async (input: WritePngInput) => {
    const selectingSession = session;
    if (
      !(await hasOpenProject(input.projectId)) ||
      selectingSession !== session
    ) {
      return null;
    }
    reservation = { id: randomUUID(), input };
    return reservation.id;
  };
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
      if (message.type === "export:reserve") {
        const input = writePngInputSchema.safeParse(
          "input" in message ? message.input : null
        );
        if (!input.success) {
          return null;
        }
        return reserve(input.data);
      }
      if (message.type === "export:receipt") {
        const input = exportReceiptInputSchema.safeParse(
          "input" in message ? message.input : null
        );
        return input.success
          ? getReceipt(
              input.data,
              Reflect.get(message, "verifyReplacement") === true
            )
          : null;
      }
      if (message.type !== "export:destination") {
        return undefined;
      }
      if (
        reservation === undefined ||
        reservation.destination !== undefined ||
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
      reservation.destination = {
        file: message.file,
        confirmedVersion: message.confirmedVersion,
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
        current?.destination === undefined ||
        !matchesSelection({ ...current.input, selectionId: current.id }, input)
      ) {
        return { Err: "DESTINATION_REQUIRED" };
      }
      reservation = undefined;
      const { file, confirmedVersion } = current.destination;
      return await run(current.input, file, confirmedVersion);
    },
  };
}
