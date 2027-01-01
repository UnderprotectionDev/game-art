# 35 UI kits and state images

In **Review Ready**, the checkerboard marks transparent pixels. Check that the label area has a solid surface before approving it as the reference for the other states.

For Waiting or Unavailable, turn on **Overlay Ready** to compare the frame and corners with the approved Ready image at half opacity. Press Space again to hide it. Switching candidates resets the overlay. Approval saves the candidate alone.

The overlay requires a prepared candidate and a readable Ready image of the same size. If the Ready PNG is missing, the candidate stays visible with **Ready preview unavailable.** The source preview alone does not enable the switch.

**Shape compared with Ready** counts pixels at or above 50% opacity. Outside pixels appear only on the candidate, missing pixels only on Ready. **Same shape** covers the silhouette alone. The comparison does not change the PNG or block approval.

For older requests without a piece plan, reopen a kit whose local job journal contains only Waiting and Unavailable. With Ready already approved in the project, the Jobs rail should show **1 of 3 approved**. Each piece counts once even if it has multiple attempts.

When Codex is missing or signed out, the reason under **Generate** ends with **Open AI Connection**. **Effect** has the same link.

In **Generate**, choose **UI kit**, describe the look, and pick the parts and button states. Use **Add other graphic** to include an additional text-free picture. The request count covers the selected initial pieces. Waiting and Unavailable follow the approved Ready picture.

**Resolution** defaults to **Detailed** with 96 × 96 square pieces and a 120 × 40 button. **Compact** uses the Paper reference dimensions of 48 × 48 and 72 × 24. Both button states follow the resolution of the approved Ready image.

In **Jobs**, open a kit Candidate. For the panel, compare the enlarged PNG, the real-size picture, and your game’s title overlay. **Bring out faint marks** lifts dark details and dims bright edges in the enlarged preview. The setting follows you between Candidates in the same Job. **Erase them in Editor** opens the existing editor. **Keep** opens approval for the selected Candidate.

In **Library**, open a kit under **UI kits**. Choose a missing button state and select **Generate Waiting** or **Generate Unavailable**. **What changes** opens with words for that state, selected to be typed over. **Candidates** starts with the largest count used in the kit. When Ready was made with the saved Style Profile, the state uses its palette and Palette Lock, and **Art direction** reads **Follows Ready · Palette Lock on**. Review the selected state beside the approved pictures in Jobs. A piece whose job failed reads **Failed · can be retried** in the kit's list. Its row opens the job, and after the last review the next step is **Open <piece> to retry…**. Library shows the completed kit after the last approval.

The [compiled Electron journey](../journeys/ui-kit.verify.ts) uses the original Paper PNGs as fake Codex responses. It captures eight screens in both resolutions, counts provider requests, and verifies the dimensions and saved bytes of the approved PNGs. The Detailed route exports all six parts and checks their bytes and alpha at the corner and center. The journey also checks that the draft survives a tab switch and that filling Unavailable preserves the earlier approved files. The [Paper design](https://app.paper.design/file/01MABXDH7DPYMYQC3Y50PWMNVV/Pa1) supplies the 1440 × 900 references. Real Codex evidence belongs to ticket 35.01.

In **Library**, a piece without an approval says where its job stands: **Drawing**, **Not sent yet**, **To review**, **Failed · can be retried** or **Outcome unknown**. Its main button follows, for example **Review Ready** or **Open Frame to retry…**.
