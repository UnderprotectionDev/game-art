# 34 Animation reskin

Open Goblin’s **Character Card** and choose **Reskin animation**. Select **Knight walk** under **Approved source clip**, pick **Motion frame 3**, and fill in **Motion description**. **Generate Goblin walk** sends the target Character Revision, the selected frame of the approved source Clip Revision, and the description.

Choose **Alevli** under **Style Profile** to include its rules and palette. **What's sent** shows that selection alongside the two image roles.

When Codex can take one image, choose **Send Goblin** to send the approved Character Revision or **Send this step** to send the selected frame. **Send Goblin** starts selected. The motion description accompanies either choice; with **Send this step** it must also describe how Goblin looks.

If the capacity falls before submission, **Choose references in Generate** reopens the draft from Jobs with **Send Goblin** selected. That failed attempt sends zero images.

## Review

Play the source and the new clip together. Use **Side by side** or **Overlay** to compare their steps. Choose **Yes** for both **Is this still Goblin?** and **Does it step like Knight?** to enable **Approve new Goblin clip**.

Choose **No** and mark the motion problems. **Reject and redo in Generate** carries those reasons into the description for the next request. The approved Goblin image and Knight clip keep their original files.

## Journey

[animation-reskin.verify.ts](../journeys/animation-reskin.verify.ts) drives hidden compiled Electron with fake Codex and Paper sprite fixtures. The comparison uses six playback cells from four drawn poses per clip.

| Evidence | Check |
| --- | --- |
| `paper-generate-two-references`, `request-2.generation.json` | The saved Style Profile appears in **What's sent** and both images have a role, Revision ID, and confirmed PNG hash. |
| `paper-review-identity-motion` | Both tracks play and seek together. Approving identity leaves clip approval disabled until motion is also approved. |
| `paper-review-motion-mismatch`, `request-3.generation.json` | Two checked reasons carry into the redo. The redo needs both approval answers and preserves both approved inputs. |
| `paper-generate-one-reference`, `request-4.generation.json` | Fake Codex reports a limit of one just before submission. Jobs offers the original draft and Generate sends the motion frame after the user switches from Goblin to the step. |

## Character consistency and Godot delivery

The [34.02 journey](../journeys/direction-delivery.verify.ts) uses the same scratch project to generate Goblin with the approved Knight as a Style reference, approve Goblin and the reskin, compare the Knight’s eight views and directional walks, and deliver to Godot. Fake Codex returns the existing Goblin and walk fixtures. The journey keeps the sent PNGs, the Style and reskin receipts, the approved result, the character card screenshots, and both Godot 4.8 reports. The delivery comparison covers the seven unchanged approved Clip Revisions, atlases, and SpriteFrames animations.
