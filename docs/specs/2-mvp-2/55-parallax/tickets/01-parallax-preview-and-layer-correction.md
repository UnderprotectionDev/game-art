# 01 — Parallax Preview and Layer Correction

**What to build:** Kullanıcı aynı kamera hareketiyle katmanların farklı kaydırma hızlarını önizler, kusur gördüğü konumda tek katmanı değiştirip tekrar sınar. Diğer onaylı katmanlar korunur.

**Blocked by:**

- [54.01 Layer Separation](../../54-layer-separation/tickets/01-layer-separation.md) — bağımsız kullanılabilen görsel katmanları.
- [13.02 Approve a Correction as a Revision](../../../1-mvp/13-candidate-approval/tickets/02-approve-a-correction-as-a-revision.md) — aynı Asset’e ait değişmez revizyonlar.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Kaydırma sırasında ağaç arkasındaki dağ boşluğu görülür.
- [ ] Dağ katmanı düzeltilip aynı hız ve kamera hareketi tekrarlanır.
- [ ] Diğer iki PNG önceki onaylı içerikleriyle aynıdır.
- [ ] Manuel kanıt: Ağacın arkasında kalan dağ dokusunun komşu piksellerle uyumlu biçimde tamamlanabildiği seçilen Codex yoluyla denenir.

[Phase Specification](../spec.md)
