# 01 — Asset Manifest

**What to build:** Manifest teslim edilen onaylı dosyaları ve durumlarını gerçek yollarıyla eşler. Tek durum yeniden teslim edildiğinde o durumun bir güncel kaydı kalır.

**Blocked by:**

- [35.02 Approve Each State Image Separately](../../35-ui-kit/tickets/02-approve-each-state-image-separately.md) — ayrı ayrı onaylanabilen düğme durumları.
- [25.02 Redeliver to the Same Path](../../25-godot-delivery/tickets/02-redeliver-to-the-same-path.md) — kararlı yola yeniden teslim ve korunmuş sahne bağlantıları.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [34.02 Verify Character Consistency Across Views and Motion](../../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md)

- [ ] Üç onaylı UI durumunun manifestteki yolları gerçek PNG'leri açar.
- [ ] Bir durum yeniden teslim edildiğinde o duruma tek güncel kayıt düşer ve diğer yollar değişmez.

[Phase Specification](../spec.md)
