# 01 — Asset Manifest

**What to build:** Manifest teslim edilen onaylı dosyaları ve durumlarını gerçek yollarıyla eşler. Tek durum yeniden teslim edildiğinde o durumun bir güncel kaydı kalır.

**Blocked by:**

- [35.02 Approve Each State Image Separately](../../35-ui-kit/tickets/02-approve-each-state-image-separately.md) — ayrı ayrı onaylanabilen düğme durumları.
- [25.02 Redeliver to the Same Path](../../25-godot-delivery/tickets/02-redeliver-to-the-same-path.md) — kararlı yola yeniden teslim ve korunmuş sahne bağlantıları.

**Status:** completed — yerel kabul doğrulandı (30 Aralık 2026, Windows, derlenmiş Electron, sahte Codex, Godot 4.8). [Godot kaydı](../evidence/37-01-godot.md)

**Start condition:** Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [34.02 Verify Character Consistency Across Views and Motion](../../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md)

- [x] Üç onaylı UI durumunun manifestteki yolları gerçek PNG'leri açar.
- [x] Bir durum yeniden teslim edildiğinde o duruma tek güncel kayıt düşer ve diğer yollar değişmez.

[Phase Specification](../spec.md)
