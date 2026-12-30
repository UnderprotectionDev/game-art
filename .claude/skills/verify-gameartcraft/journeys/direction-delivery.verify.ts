import {
  copyFileSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
} from "node:fs";
import { resolve } from "node:path";

import { expect } from "@playwright/test";
import { z } from "zod";

import { activate, launchApp, test } from "../harness";
import type { Session } from "../harness";
import { clipEditor, setClipPixel } from "./clip-editing.steps";
import {
  approveEightViews,
  button,
  clipSheet,
  compass,
  decide,
  importCharacter,
  names,
  openAnimations,
  pick,
  picture,
  ring,
  smallView,
  sortByName,
} from "./direction-clips.steps";
import type { Review } from "./direction-clips.steps";
import { checkGodotSet } from "./godot-clip-set.engine";
import { godotClipFixture } from "./godot-clip.engine";
import { requests, sha256 } from "./mvp-journey-helpers";

const godot = process.env.GAC_VERIFY_GODOT ?? "";
const folder = "gameartcraft/knight";

const clipRecord = z.looseObject({
  direction: z.looseObject({
    action: z.string(),
    view: z.looseObject({ facing: z.enum(ring) }),
  }),
  state: z.looseObject({
    frames: z.array(
      z.looseObject({ hidden: z.boolean(), durationMs: z.number() })
    ),
  }),
});

/** The timing every approved direction of an action has in the project. */
function approvedTiming({ projectFolder }: Session, action: string) {
  const clips = resolve(projectFolder, "clips");
  return Object.fromEntries(
    readdirSync(clips, { recursive: true, encoding: "utf-8" })
      .filter((path) => path.endsWith("clip.json"))
      .map((path) =>
        clipRecord.parse(
          JSON.parse(readFileSync(resolve(clips, path), "utf-8"))
        )
      )
      .filter(({ direction }) => direction.action === action)
      .map(({ direction, state }) => [
        `${action.toLowerCase()}_${direction.view.facing}`,
        state.frames
          .filter(({ hidden }) => !hidden)
          .map(({ durationMs }) => durationMs),
      ])
  );
}

/** Bytes and time of every delivered file; Godot's own files are left out. */
function delivered(game: string) {
  return new Map(
    readdirSync(resolve(game, folder))
      .filter((name) => /\.(?:png|tres)$/u.test(name))
      .map((name) => {
        const path = resolve(game, folder, name);
        return [
          name,
          `${sha256(readFileSync(path))} ${statSync(path).mtimeMs}`,
        ];
      })
  );
}

const deliverNine = "Deliver 9 files";

async function sendEight(
  s: Session,
  first: number,
  art: (facing: (typeof ring)[number]) => string
) {
  const { page } = s;
  for (const [index, facing] of ring.entries()) {
    s.plan(first + index, "ok", art(facing));
  }
  await activate(page.getByRole("button", { name: /^Make 8 clips/u }));
  await expect(page.getByText("8 clips sent")).toBeVisible();
  await activate(button(page, "Back to animations").last());
}

async function reviewWalk(
  s: Session,
  name: string,
  review?: Pick<Review, "look" | "rejection">
) {
  const { page } = s;
  const facing = name.toLowerCase();
  await pick(page, name);
  await activate(button(page, `Review ${facing} in Jobs`));
  await decide(page, {
    heading: `Knight walk, ${facing} only`,
    subject: `${facing} walk`,
    ...review,
  });
  await activate(button(page, "Open Knight"));
}

test("a walk seen from the wrong side is redone alone, and eight go to Godot in one file", async () => {
  test.skip(
    godot === "",
    "Set GAC_VERIFY_GODOT to the Godot 4.8 console binary."
  );
  test.setTimeout(900_000);
  const s = await launchApp({ codex: "fake" });
  try {
    const { page } = s;
    page.setDefaultTimeout(15_000);
    const game = resolve(s.root, "game");
    mkdirSync(game);
    copyFileSync(
      resolve(godotClipFixture, "project.godot"),
      resolve(game, "project.godot")
    );
    const heading = (name: string) =>
      page.getByRole("heading", { name, exact: true });
    const allDrawn = async () => {
      await expect(
        page.getByRole("group", { name: "Directions" }).locator("img")
      ).toHaveCount(8);
    };
    const check = async (
      label: string,
      action: "Walk" | "Jump",
      resave = false
    ) =>
      await checkGodotSet(
        godot,
        game,
        {
          resource: `${folder}/knight_${action.toLowerCase()}.tres`,
          loop: action === "Walk",
          ms: approvedTiming(s, action),
          resave,
        },
        test.info().outputPath(`${label}-godot.json`)
      );

    await importCharacter(s);
    await openAnimations(s);
    await activate(button(page, "Open views"));
    await approveEightViews(s);
    await sortByName(page);
    await openAnimations(s);
    await activate(button(page, "Make 8 clips in Generate"));
    // Codex draws north-west from the side, as it drew west.
    await sendEight(s, 9, (facing) =>
      clipSheet(
        picture(facing === "nw" ? "w" : facing),
        resolve(s.root, `walk-${facing}.png`)
      )
    );
    await expect(
      compass(page).getByRole("button", { name: /in review$/u })
    ).toHaveCount(8, { timeout: 60_000 });
    for (const name of names.filter((item) => item !== "North-west")) {
      // oxlint-disable-next-line no-await-in-loop -- one review at a time
      await reviewWalk(s, name);
    }
    const note = "He is seen from the side. Show his back, turned left.";
    await reviewWalk(s, "North-west", {
      rejection: {
        asked: "1/3",
        note,
        reason: "Wrong direction",
        look: async () => await s.capture("wrong-side-review"),
      },
    });
    const northWest = (state: string) =>
      compass(page).getByRole("button", { name: `North-west, ${state}` });
    await expect(northWest("rejected")).toHaveAttribute("aria-pressed", "true");
    await expect(
      compass(page).getByRole("button", { name: /approved$/u })
    ).toHaveCount(7);
    await expect(
      page.getByRole("complementary", { name: "Clip details" }).getByText(note)
    ).toBeVisible();
    await s.capture("matrix-rejected");

    // Only north-west is asked for again, with that reason.
    const redoNorthWest = async (request: number, dip?: number) => {
      await activate(button(page, "Redo north-west in Generate"));
      expect(requests(s)).toBe(String(request - 1));
      s.plan(
        request,
        "ok",
        clipSheet(picture("nw"), resolve(s.root, `walk-nw-${request}.png`), dip)
      );
      return async () => {
        await activate(
          page.getByRole("button", { name: /^Redo north-west walk/u })
        );
        await activate(button(page, "Back to animations").last());
        await expect(northWest("in review")).toBeVisible({ timeout: 30_000 });
        expect(requests(s)).toBe(String(request));
      };
    };
    const sendCorrection = await redoNorthWest(17);
    await expect(page.getByRole("textbox", { name: "Note" })).toHaveValue(
      `Wrong direction. ${note}`
    );
    await s.capture("redo-with-reason");
    await sendCorrection();
    await reviewWalk(s, "North-west", {
      look: {
        asked: "3/3",
        at: async () => {
          await activate(button(page, "Pause"));
          await s.capture("corrected-review");
        },
      },
    });
    await expect(
      compass(page).getByRole("button", { name: /approved$/u })
    ).toHaveCount(8);

    // The first delivery makes the folder and nine files.
    await activate(button(page, "Export to Godot"));
    await s.pickPath(game);
    await activate(button(page, "Choose folder…"));
    await activate(button(page, "Use this project"));
    await expect(button(page, deliverNine)).toBeVisible();
    await allDrawn();
    await s.capture("first-delivery");
    await activate(button(page, deliverNine));
    await expect(heading("Delivered to Godot")).toBeVisible();
    await allDrawn();
    await s.capture("first-receipt");
    const before = await check("walk-1", "Walk");
    const files = delivered(game);
    expect(files.size).toBe(9);

    // Back on the card, only north-west is asked for again and approved.
    await activate(page.getByRole("button", { name: /^Back to Knight/u }));
    await northWest("approved").click();
    const sendAgain = await redoNorthWest(18, 3);
    await sendAgain();
    await reviewWalk(s, "North-west");

    await activate(button(page, "Export to Godot"));
    await expect(button(page, "Redeliver walk_nw")).toBeVisible();
    await expect(
      page.getByText("2 replaced · 7 left alone · 0 deleted")
    ).toBeVisible();
    await s.capture("redelivery");
    expect(delivered(game)).toStrictEqual(files);
    await activate(button(page, "Redeliver walk_nw"));
    await expect(heading("Delivered to Godot")).toBeVisible();
    await s.capture("redelivery-receipt");
    const renewed = delivered(game);
    expect(
      [...renewed]
        .filter(([name, seen]) => files.get(name) !== seen)
        .map(([name]) => name)
    ).toStrictEqual(["knight_walk.tres", "walk_nw.png"]);
    const after = await check("walk-2", "Walk", true);
    expect(after.pivot).toStrictEqual(before.pivot);
    for (const facing of ring) {
      const name = `walk_${facing}`;
      const [old, now] = [before, after].map(
        ({ animations, drawn, played }) => ({
          animation: animations[name],
          drawn: drawn[name],
          played: played[name],
        })
      );
      if (facing === "nw") {
        expect(now?.drawn).not.toStrictEqual(old?.drawn);
      } else {
        expect(now, name).toStrictEqual(old);
      }
    }

    // A jump repeats its first pose at the end and leaves the ground.
    await activate(page.getByRole("button", { name: /^Back to Knight/u }));
    await activate(button(page, "New action"));
    await page.getByRole("combobox", { name: "Action" }).selectOption("Jump");
    await page
      .getByRole("group", { name: "Frames" })
      .getByRole("button", { name: "4" })
      .click();
    await sendEight(s, 19, (facing) =>
      clipSheet(
        smallView(picture(facing), resolve(s.root, `small-${facing}.png`)),
        resolve(s.root, `jump-${facing}.png`),
        3
      )
    );
    await activate(button(page, /^Jump/u));
    await expect(
      compass(page).getByRole("button", { name: /in review$/u })
    ).toHaveCount(8, { timeout: 60_000 });
    for (const [index, name] of names.entries()) {
      const facing = name.toLowerCase();
      /* oxlint-disable no-await-in-loop -- one direction at a time */
      await pick(page, name);
      await activate(button(page, `Review ${facing} in Jobs`));
      await activate(button(page, "Open in clip editor"));
      const editor = clipEditor(s);
      await editor.mode("Timeline");
      await editor.select(1);
      await editor.press("Play F1 again at the end");
      await editor.mode("Align");
      for (const [frame, lift] of [
        [2, 2 + index],
        [3, 8 + index],
        [4, 1 + index],
      ] as const) {
        await editor.frame(frame).click();
        await setClipPixel(
          editor.surface.getByRole("spinbutton", {
            name: `F${frame} root offset`,
          }),
          lift
        );
      }
      await editor.press("Review to approve");
      await decide(page, {
        heading: `Knight jump, ${facing} only`,
        subject: `${facing} jump`,
      });
      await activate(button(page, "Open Knight"));
      /* oxlint-enable no-await-in-loop */
    }
    await activate(button(page, "Export to Godot"));
    await expect(button(page, deliverNine)).toBeVisible();
    await s.capture("jump-delivery");
    await activate(button(page, deliverNine));
    await expect(heading("Delivered to Godot")).toBeVisible();
    await allDrawn();
    await s.capture("jump-receipt");
    const jump = await check("jump", "Jump", true);
    expect(Object.keys(jump.played)).toHaveLength(8);
    expect(jump.sameAfterSave).toBe(true);
    for (const frames of Object.values(jump.drawn)) {
      expect(frames).toHaveLength(5);
      expect(frames[4]).toBe(frames[0]);
      expect(new Set(frames).size).toBe(4);
    }
    s.note(
      "The first north-west walk came back seen from the side. It was rejected as Wrong direction, asked for alone with that reason, and approved. Godot 4.8 drew and played eight walks. After the redo of north-west only knight_walk.tres and walk_nw.png had new bytes or times, and the other seven walks drew the same pixels. Eight jumps of five cells played and were the same after Godot saved them."
    );
  } finally {
    await s.close({ keepRoot: process.env.GAC_KEEP === "1" });
  }
});
