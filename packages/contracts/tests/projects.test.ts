import { describe, expect, it } from "vitest";

import {
  createProjectInputSchema,
  projectSchema,
  currentProjectResultSchema,
  projectErrorSchema,
} from "../src";
import examples from "./fixtures/projects.json";

describe("Project creation contract", () => {
  it("validates the shared creation examples", () => {
    expect(createProjectInputSchema.parse(examples.input)).toStrictEqual(
      examples.input
    );
    expect(projectSchema.parse(examples.project)).toStrictEqual(
      examples.project
    );
    for (const code of examples.errors) {
      expect(projectErrorSchema.parse(code)).toBe(code);
    }
  });

  it("validates the saved results and closed state", () => {
    expect(projectSchema.parse(examples.reopenedProject)).toStrictEqual(
      examples.reopenedProject
    );
    expect(projectSchema.nullable().parse(examples.closedProject)).toBeNull();
  });

  it("lists records left out at open with their reasons", () => {
    expect(projectSchema.parse(examples.damagedProject)).toStrictEqual(
      examples.damagedProject
    );
    expect(
      projectSchema.safeParse({
        ...examples.reopenedProject,
        damagedRecords: [],
      }).success
    ).toBeFalsy();
  });

  it("distinguishes unavailable current approval records from a closed project", () => {
    for (const result of examples.currentProjectResults) {
      expect(currentProjectResultSchema.parse(result)).toStrictEqual(result);
    }
  });

  it("rejects renderer paths and blank names", () => {
    expect(
      createProjectInputSchema.safeParse({
        name: "Project",
        folder: "/unselected",
      }).success
    ).toBeFalsy();
    expect(
      createProjectInputSchema.safeParse({ name: "  " }).success
    ).toBeFalsy();
  });
});
