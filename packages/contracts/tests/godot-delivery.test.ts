import { describe, expect, it } from "vitest";

import {
  contract,
  deliverToGodotInputSchema,
  godotDeliveryErrorSchema,
  godotDeliveryPlanSchema,
  godotDeliveryResultSchema,
  godotTargetErrorSchema,
  godotTargetSchema,
} from "../src/index";
import fixture from "./fixtures/godot-delivery.json";

describe("Godot delivery contract", () => {
  it("reads the examples shared with Rust", () => {
    for (const target of fixture.targets) {
      expect(godotTargetSchema.parse(target)).toStrictEqual(target);
    }
    for (const plan of fixture.plans) {
      expect(godotDeliveryPlanSchema.parse(plan)).toStrictEqual(plan);
    }
    const delivery = { Ok: fixture.delivery };
    expect(godotDeliveryResultSchema.parse(delivery)).toStrictEqual(delivery);
    for (const input of fixture.deliverInputs) {
      expect(deliverToGodotInputSchema.parse(input)).toStrictEqual(input);
    }
    expect(fixture.targetErrors).toStrictEqual(godotTargetErrorSchema.options);
    for (const error of fixture.deliveryErrors) {
      expect(godotDeliveryErrorSchema.parse(error)).toBe(error);
    }
  });

  it("does not accept a path from the renderer", () => {
    const input = contract.exports.saveGodotTarget["~orpc"].inputSchema;
    const projectId = "019b56f0-0000-4000-8000-000000000003";
    expect(input?.safeParse({ projectId }).success).toBeTruthy();
    expect(
      input?.safeParse({ projectId, root: "/games/knight" }).success
    ).toBeFalsy();
  });
});
