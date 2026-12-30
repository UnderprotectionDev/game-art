# 35 UI kits and state images

In **Generate**, choose **UI kit**, describe the look, and pick the parts and button states. Use **Add other graphic** to include an additional text-free picture. The request count covers the selected initial pieces. Waiting and Unavailable follow the approved Ready picture.

**Resolution** defaults to **Detailed** with 96 × 96 square pieces and a 120 × 40 button. **Compact** uses the Paper reference dimensions of 48 × 48 and 72 × 24. Both button states follow the resolution of the approved Ready image.

In **Jobs**, open a kit Candidate. For the panel, compare the enlarged PNG, the real-size picture, and your game’s title overlay. **Bring out faint marks** lifts dark details and dims bright edges in the enlarged preview. The setting follows you between Candidates in the same Job. **Erase them in Editor** opens the existing editor. **Keep** opens approval for the selected Candidate.

In **Library**, open a kit under **UI kits**. Choose a missing button state and select **Generate Waiting** or **Generate Unavailable**. Review the selected state beside the approved pictures in Jobs. Library shows the completed kit after the last approval.

The [compiled Electron journey](../journeys/ui-kit.verify.ts) uses the original Paper PNGs as fake Codex responses. It captures eight screens in both resolutions, counts provider requests, and verifies the dimensions and saved bytes of the approved PNGs. The Detailed route exports all six parts and checks their bytes and alpha at the corner and center. The journey also checks that the draft survives a tab switch and that filling Unavailable preserves the earlier approved files. The [Paper design](https://app.paper.design/file/01MABXDH7DPYMYQC3Y50PWMNVV/Pa1) supplies the 1440 × 900 references. Real Codex evidence belongs to ticket 35.01.
