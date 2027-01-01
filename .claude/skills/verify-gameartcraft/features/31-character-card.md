# 31 Character Card

A Character Card gathers what belongs to one character: other views, poses, portraits, equipment and its approved clips. The character is an approved image. Every linked Asset keeps its own identity and Revisions.

Open it with **Character card** in the Library, on the details of a selected approved image or on the Asset's own page. Windows up to 1150 px wide have no details column, so only the page has the button there. Tilesets have no card. On an approved direction view it opens the **Views** of the character the view belongs to.

- **Link an Asset** picks an approved image, says what it is (**View**, **Pose**, **Portrait** or **Equipment**) and takes an optional note.
- The picker lists available Assets first. At 64 links, **Back to card** returns to the card so you can unlink one. Editing an existing link still works.
- **Moves and views** and **Linked Assets** show everything on the card. A view or a clip plays on the stage; any other Asset opens next to the character.
- A character without views or clips starts with the **Views** card (**0 of 4**) and **Open views**. With every view approved, **New animation** leads.
- **Moves and views** lists the approved direction views too, so its count matches **Views** in the rail.
- **Animations** lists the approved clips drawn from the character or from a linked view or pose. Nobody links them by hand.
- **Link options** (⋯) next to **Approved** holds **Edit link** and **Unlink**. Both change the link only. A linked Asset that can't be read has a plain **Unlink** button instead.
- After a link is saved, the card shows the section it belongs to. **Overview** lists every link and stays.
- **Portraits** and **Equipment** in the character’s list beside Generate and the clip review open those sections.
- An equipment note that names a side, such as "Right hand", shows that side of the character up close.
- **Open <name>** shows the Asset's own page, and Escape returns to the card.
- **Deliver to Godot…** opens the Godot page of the clip on the stage, or of the only clip. With several clips and none on the stage it opens **Animations** first.

## Journey

[character-card.verify.ts](../journeys/character-card.verify.ts) imports and approves the sprites in `journeys/character-art/`, generates a walk and an idle clip with the fake Codex and builds the knight's card with the content Paper shows. To compare colors with Paper, run it with `GAC_SRGB_CAPTURE=1` and convert the Paper export from Display P3 to sRGB. A later walk stays unapproved and waits under **Needs you**.

| Evidence | Check |
| --- | --- |
| `knight-overview.png`, `inspect-*.png`, `view-on-stage.png`, `animations.png` | After a restart the pose, view, portrait, walk and equipment open from the one card, each with its own Asset ID. |
| `notes.md` | `characters/<asset ID>.json` holds the links. Every file in `assets/` and `clips/` keeps its bytes while links are added and removed. |
| `goblin-new-subject.png` | A character without links shows the first steps, and opening it writes no file. |
| `knight-overview-1024.png`, `knight-overview-760.png` | Small windows stack the card and never scroll sideways. |
| `first-slice-walk-on-the-card.png` | The edited walk from the shared first-slice journey keeps its three visible frames, timing and pivot. The last unlink returns focus to Overview. |
| `damaged-card.png` | An unreadable card file says so, takes no links and keeps its bytes. |

## Gotchas

- A Library shelf shows two rows. Open **All** before you look for an older Asset.
- Escape on the card always returns to the gallery, also while a linked Asset is inspected.
- The clip list carries no frames, so an animation's thumbnail reads the clip's own file. It shows the first visible frame of the approved Revision.
