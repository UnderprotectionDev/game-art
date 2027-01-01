import {
  copyFileSync,
  cpSync,
  mkdirSync,
  readFileSync,
  readdirSync,
  statSync,
  writeFileSync,
} from "node:fs";
import { dirname, resolve } from "node:path";

import { expect } from "@playwright/test";
import { z } from "zod";

import { activate, launchApp, test } from "../harness";
import type { Session } from "../harness";
import { approveSliceReskin } from "./animation-reskin.steps";
import { clipEditor, hashFolder, setClipPixel } from "./clip-editing.steps";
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
  number: z.number(),
  direction: z
    .looseObject({
      action: z.string(),
      view: z.looseObject({
        plan: z.looseObject({ camera: z.string() }),
        facing: z.enum(ring),
      }),
    })
    .optional(),
  state: z.looseObject({
    frames: z.array(
      z.looseObject({ hidden: z.boolean(), durationMs: z.number() })
    ),
  }),
});

/** Latest approved Revision for each direction, with its stored pose files. */
function approvedTracks({ projectFolder }: Session, action: string) {
  const clips = resolve(projectFolder, "clips");
  const tracks = new Map<
    string,
    { path: string; record: z.infer<typeof clipRecord> }
  >();
  for (const file of readdirSync(clips, {
    recursive: true,
    encoding: "utf-8",
  })) {
    if (!file.endsWith("clip.json")) {
      continue;
    }
    const path = resolve(clips, file);
    const record = clipRecord.parse(JSON.parse(readFileSync(path, "utf-8")));
    if (record.direction?.action !== action) {
      continue;
    }
    const name = `${action.toLowerCase()}_${record.direction.view.facing}`;
    const previous = tracks.get(name);
    if (previous === undefined || previous.record.number < record.number) {
      tracks.set(name, { path, record });
    }
  }
  return tracks;
}

function approvedTiming(s: Session, action: string) {
  return Object.fromEntries(
    [...approvedTracks(s, action)].map(([name, { record }]) => [
      name,
      record.state.frames
        .filter(({ hidden }) => !hidden)
        .map(({ durationMs }) => durationMs),
    ])
  );
}

function trackFiles(s: Session) {
  const tracks = approvedTracks(s, "Walk");
  const assets = resolve(s.projectFolder, "assets");
  return {
    tracks: Object.fromEntries(
      [...tracks].map(([name, { path, record }]) => [
        name,
        {
          camera: record.direction?.view.plan.camera,
          files: hashFolder(dirname(path)),
        },
      ])
    ),
    approvedAssets: Object.fromEntries(
      readdirSync(assets)
        .filter((id) => id.startsWith("revision-"))
        .map((id) => [id, hashFolder(resolve(assets, id))])
    ),
  };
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

async function runDirectionDelivery(withReskin: boolean) {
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

    const offset = withReskin ? 3 : 0;
    await (withReskin ? approveSliceReskin(s) : importCharacter(s));
    await sortByName(page);
    await openAnimations(s);
    const cards = page.getByRole("list", { name: "Views and actions" });
    await activate(cards.getByRole("button", { name: /^Views/u }));
    await approveEightViews(s, 1 + offset);
    await expect(page.getByText("All 8 views are approved.")).toBeVisible();
    await expect(
      page
        .getByRole("region", { name: "Views", exact: true })
        .getByText(/^Low top-down camera,/u)
    ).toBeVisible();
    await s.capture("character-card-eight-views");
    await sortByName(page);
    await openAnimations(s);
    if (withReskin) {
      await activate(cards.getByRole("button", { name: /^Walk/u }));
    }
    await activate(button(page, "Make 8 clips in Generate"));
    // Codex draws north-west from the side, as it drew west.
    await sendEight(s, 9 + offset, (facing) =>
      clipSheet(
        picture(!withReskin && facing === "nw" ? "w" : facing),
        resolve(s.root, `walk-${facing}.png`)
      )
    );
    await expect(
      compass(page).getByRole("button", { name: /in review$/u })
    ).toHaveCount(8, {
      timeout: 60_000,
    });
    for (const name of names.filter((item) => item !== "North-west")) {
      // oxlint-disable-next-line no-await-in-loop -- one review at a time
      await reviewWalk(s, name);
    }
    const note = "He is seen from the side. Show his back, turned left.";
    const rejectWrongAngle = async () => {
      await reviewWalk(s, "North-west", {
        rejection: {
          asked: "1/3",
          note,
          reason: "Wrong direction",
          look: async () => await s.capture("wrong-side-review"),
        },
      });
    };
    const northWest = (state: string) =>
      compass(page).getByRole("button", { name: `North-west, ${state}` });

    // Only north-west is asked for again, with that reason.
    const redoNorthWest = async (request: number, art = "nw", dip?: number) => {
      await activate(button(page, "Redo north-west in Generate"));
      expect(requests(s)).toBe(String(request - 1));
      s.plan(
        request,
        "ok",
        clipSheet(picture(art), resolve(s.root, `walk-nw-${request}.png`), dip)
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
    const correctNorthWest = async (request: number, dip?: number) => {
      const sendCorrection = await redoNorthWest(request, "nw", dip);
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
    };

    if (withReskin) {
      await reviewWalk(s, "North-west");
    } else {
      await rejectWrongAngle();
      await expect(northWest("set aside")).toHaveAttribute(
        "aria-pressed",
        "true"
      );
      await expect(
        compass(page).getByRole("button", { name: /approved$/u })
      ).toHaveCount(7);
      await expect(
        page
          .getByRole("complementary", { name: "Clip details" })
          .getByText(note)
      ).toBeVisible();
      await s.capture("matrix-rejected");
      await correctNorthWest(17);
    }
    await expect(
      compass(page).getByRole("button", { name: /approved$/u })
    ).toHaveCount(8);

    await expect(
      page
        .getByRole("region", { name: "Walk by direction", exact: true })
        .getByText(/^Low top-down camera,/u)
    ).toBeVisible();
    await s.capture("character-card-eight-clips");

    // The first delivery makes the folder and nine files.
    await activate(button(page, "Deliver to Godot…"));
    await s.pickPath(game);
    await activate(button(page, "Choose folder…"));
    await activate(button(page, "Use this project"));
    await expect(button(page, deliverNine)).toBeVisible();
    await allDrawn();
    await s.capture("first-delivery");
    await activate(button(page, deliverNine));
    await expect(heading("Delivered to Godot")).toBeVisible({
      timeout: 30_000,
    });
    await allDrawn();
    await s.capture("first-receipt");
    const before = await check("walk-1", "Walk");
    const files = delivered(game);
    expect(files.size).toBe(9);
    const original = trackFiles(s);
    expect(Object.keys(original.tracks).toSorted()).toEqual(
      ring.map((facing) => `walk_${facing}`).toSorted()
    );
    expect(Object.values(original.tracks).map(({ camera }) => camera)).toEqual(
      Array.from({ length: 8 }, () => "lowTopDown")
    );
    if (withReskin) {
      cpSync(resolve(game, folder), test.info().outputPath("first-delivery"), {
        recursive: true,
        filter: (path) => !path.endsWith(".import"),
      });
    }

    // Back on the card, only north-west is asked for again and approved.
    await activate(page.getByRole("button", { name: /^Back to Knight/u }));
    await northWest("approved").click();
    if (withReskin) {
      const sendWrongAngle = await redoNorthWest(17 + offset, "w");
      await sendWrongAngle();
      await rejectWrongAngle();
      await expect(
        page.getByText(
          "The redraw was set aside. The approved clip stays in use."
        )
      ).toBeVisible();
      expect(trackFiles(s)).toStrictEqual(original);
      expect(delivered(game)).toStrictEqual(files);
      await s.capture("matrix-rejected");
      await correctNorthWest(18 + offset, 3);
    } else {
      const sendAgain = await redoNorthWest(18, "nw", 3);
      await sendAgain();
      await reviewWalk(s, "North-west");
    }

    await activate(button(page, "Deliver to Godot…"));
    await expect(button(page, "Redeliver walk_nw")).toBeVisible();
    await expect(
      page.getByText("2 replaced · 7 left alone · 0 deleted")
    ).toBeVisible();
    await s.capture("redelivery");
    expect(delivered(game)).toStrictEqual(files);
    await activate(button(page, "Redeliver walk_nw"));
    await expect(heading("Delivered to Godot")).toBeVisible({
      timeout: 30_000,
    });
    await s.capture("redelivery-receipt");
    const renewed = delivered(game);
    expect(
      [...renewed]
        .filter(([name, seen]) => files.get(name) !== seen)
        .map(([name]) => name)
    ).toStrictEqual(["knight_walk.tres", "walk_nw.png"]);
    if (withReskin) {
      cpSync(resolve(game, folder), test.info().outputPath("redelivery"), {
        recursive: true,
        filter: (path) => !path.endsWith(".import"),
      });
    }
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

    const current = trackFiles(s);
    expect(current.approvedAssets).toStrictEqual(original.approvedAssets);
    for (const [name, track] of Object.entries(original.tracks)) {
      if (name === "walk_nw") {
        expect(current.tracks[name]?.files).not.toStrictEqual(track.files);
      } else {
        expect(current.tracks[name], name).toStrictEqual(track);
      }
    }
    if (withReskin) {
      writeFileSync(
        test.info().outputPath("direction-track-hashes.json"),
        JSON.stringify(
          {
            original,
            current,
            delivered: { before: [...files], after: [...renewed] },
          },
          null,
          2
        )
      );
      s.note(
        "Fake Codex returned the fixture art. The approved Goblin reskin and Knight direction set are in one scratch project. Godot drew and played all eight walks. The north-west redraw changed its Rust clip and Godot pixels. All approved Character and View asset files and the other seven Rust clips, atlases, and SpriteFrames animations kept their hashes or engine results."
      );
      return;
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
    ).toHaveCount(8, {
      timeout: 60_000,
    });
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
    await activate(button(page, "Deliver to Godot…"));
    await expect(button(page, deliverNine)).toBeVisible();
    await s.capture("jump-delivery");
    await activate(button(page, deliverNine));
    await expect(heading("Delivered to Godot")).toBeVisible({
      timeout: 30_000,
    });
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
}

test("a walk seen from the wrong side is redone alone, and eight go to Godot in one file", async () => {
  await runDirectionDelivery(false);
});

test("34.02 keeps the Goblin reskin and delivers the corrected Knight directions in one project", async () => {
  await runDirectionDelivery(true);
});
