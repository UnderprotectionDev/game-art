# 01 — Animation Media Export

**What to build:** Kullanıcı animasyonu GIF, WebP veya video olarak dışa aktarır ve döngüyü teslim dosyasında oynatır.

**Blocked by:**

- [23.04 Align Pivots and Feet](../../23-clip-editing/tickets/04-align-pivots-and-feet.md) — onaylı klibin görünür kareleri, süreleri ve pivotları.
- [48.01 Video to Sprite Sheet Conversion](../../48-video-to-sheet/tickets/01-video-to-sprite-sheet-conversion.md) — gerçek medyada doğrulanmış FFmpeg ve ffprobe süreçleri.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Onaylı örnek Animation Clip GIF, WebP ve video olarak alınır.
- [ ] Teslim edilen dosyayla döngü ve görünür kare sırası karşılaştırılır.

- [ ] Rust çekirdeği, yönetilen FFmpeg ve ffprobe süreçleriyle görünür kareleri ve süreleri medya dosyasına taşır.
- [ ] Basış karesi komşusunun iki katı süreyle görünür. FFprobe ile toplam süre kontrol edilir. Video oynatıcıda tekrar açıkken son kareden ilk kareye geçiş önizlemeyle karşılaştırılır.

[Phase Specification](../spec.md)
