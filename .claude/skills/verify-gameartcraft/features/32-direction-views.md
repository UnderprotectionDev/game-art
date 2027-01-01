# 32 Direction views

A character is an approved square pixel art Asset from 16 × 16 to 128 × 128. Its views show it from 4 or 8 sides. Every view is its own request, its own review and its own Asset.

## Open and ask

Select the character in the Library and choose **Open views** under **Direction views**. **All assets** or Escape leaves the page.

- Before the first view, pick the **Camera angle** (**Side**, **Low top-down**, **High top-down**) and use **Add item** for what sits on one side. Each item has a name, **Hand** or **Arm**, and **Left** or **Right**. A new item is ready for its name. The first approval settles both.
- **4 directions** and **8 directions** switch the grid. The orange button does the next thing: **Make 4 views in Generate**, **Make the 4 diagonals in Generate**, **Redo north-west in Generate**, **Retry east in Generate** or **Review west in Jobs**. When every shown direction is approved it is **Animate these views**, which opens the clips of these views in the card's **Animations**, **Walk** when no action has any yet. The rail's **Animations** goes there at any time. When more directions are open than the orange button makes, **Make all 3 in Generate** under it starts one request for all of them, without the reasons of single pictures.
- Generate opens with the character, the compass and a note. Directions that are approved, on their way or waiting for a review are off. **Make 4 views** sends one Codex request per direction. Each place on the right shows its picture when it arrives and opens its review. **Open Jobs** becomes **Review 4 views** then.

## Review one direction

**Y** or **N** answers the open question and moves to the next one, then to **Approve**. After the approval the next view that waits is one Enter away.

**Open Review** or the job in **Jobs** shows the new view between its neighbours, the local checks (**Size**, **Colors**, **Feet**) and all directions on one row.

- Answer the questions with the buttons or Y and N: the direction, the camera, then each item. **Approve north-west view** turns on after the last Yes. A plan without items asks once about clothes and equipment.
- No opens the reason and a note. **Reject north-west view** keeps the picture, and the note goes into the redo.
- **Set aside** puts away a picture that can't be prepared or that was made for another camera, equipment, size or palette.

## Journey

[direction-views.verify.ts](../journeys/direction-views.verify.ts) runs hidden compiled Electron with fake Codex and the Paper knight.

| Evidence | Check |
| --- | --- |
| `views-four`, `views-eight-rejected`, `views-eight-approved` | Four views, then eight. North-west is rejected for the sword and drawn again alone. |
| `east-approved-after-interrupt` | An interrupted Codex turn with a saved East PNG still allows approval. |
| Request count and file hashes | Nine requests make eight views. The character and the seven approved views keep their bytes. |
| Approved PNGs | Every picture is 64 × 64 with its feet on row 61. |
| `reopened-offline`, `views-narrow` | The set opens again without Codex, also at 760 × 550. |

## Gotchas

- The fake answers sit one pixel lower than the character on purpose, so **Feet** reads "moved 1 px up".
- The Library shelf draws only the cards in sight. With nine assets, sort by **Name** before you look for the character.
- Compare with Paper at 1440 × 900: `15.3 · Views · Four`, `15.3 · Views · Eight` and `15.3 · Review · Northwest only`.
