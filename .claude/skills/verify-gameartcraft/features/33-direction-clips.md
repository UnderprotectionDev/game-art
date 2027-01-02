# 33 Direction clips

The **Animations** page of a character shows one action in 4 or 8 directions. Every direction is its own request, its own review and its own Asset.

## Watch

Select the character in the Library, then **Character card → Animations**.

- The row on top holds **Views** and one card per action, each with a small compass of what is approved. **Other clips** holds the clips without a direction, with **Edit clip** and **Sprite sheet**.
- All directions start each round together. Each clip plays its own frames for its own times, and a shorter one waits on its last frame. The counter in the middle follows the longest clip. The bar below has **Pause**, the frame steps, the speed and **Loop**. **Clip** is the clip’s own timing; **8**, **10** and **12** fps only change the preview. Without a clip the bar is off.
- The review of one direction plays by the same rule. Speed, **Loop** and Space work the same on the card, in the review and in the color match.
- Arrow keys pick the next direction on the compass. A control that uses arrows itself keeps them.
- The panel on the right says what the picked direction needs: **Redo north-west in Generate**, **Review west in Jobs**, **Retry east in Generate**, or which view to approve first. Once every shown direction is approved it offers **Deliver 4 walks…**.

## Ask

Each place on the right of Generate shows its clip when it arrives. **Review 4 clips** opens the review of the first one.

**Make 8 clips in Generate**, **Redo …** and **New action** (the plus on top) open Generate with the action, the frames and the directions to make. Nothing is sent before the last button.

- Each request sends the approved view of its direction. When another direction of that action is approved, one frame of the nearest one goes along for the step only. **Will go to Codex** lists what is sent. If Codex takes one image, only the view goes.
- A rejection fills **Note** with its reason and its text. **Retry …** after a failed request keeps them.
- When a redraw of an approved clip is set aside, the panel says **The redraw was set aside. The approved clip stays in use.** and **Redo …** still sends the reason.

## Review

**Review … in Jobs** opens the [review of one direction](22-animation-generation.md#one-direction-of-a-characters-walk). **Open Knight** comes back to the page.

**Match colors** opens the [color match](33-direction-colors.md) of a direction that has a clip. **Back to walk**, **Animations** in the rail or Escape comes back to the same direction.

## Journey

[direction-clips.verify.ts](../journeys/direction-clips.verify.ts) runs hidden compiled Electron with fake Codex and the Paper knight. Every direction has its own drawing.

| Evidence | Check |
| --- | --- |
| `animations-without-views`, `animations-ready` | A clip needs the approved view of its direction. |
| `animations-in-review`, `generate-new-action` | Eight walks wait for a review, and a jump is asked for in one direction. |
| `animations-rejected`, `animations-approved-direction` | North-west is rejected for the sword. The arrow keys move to North. |
| `generate-redo`, request count and file hashes | Request 18 asks for north-west alone, with its view and a frame of the north walk. The approved clips keep their bytes. |
| `animations-jump`, `animations-narrow` | One direction plays alone, also at 760 × 550. |

The [direction delivery journey](../journeys/direction-delivery.verify.ts) rejects a north-west walk seen from the side, redoes it alone and takes all eight to Godot. [26](26-godot-clip.md#the-directions-of-a-character) lists its evidence.

## Gotchas

- `clipSheet` in [direction-clips.steps.ts](../journeys/direction-clips.steps.ts) draws the four poses from the view. A pose that touches the edge of its cell makes the clip unavailable.
- The Library shelf draws only the cards in sight. Sort by **Name** before you look for the character.
- Compare with Paper at 1440 × 900: `15.3 · Animations`.
