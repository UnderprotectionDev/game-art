# 01 — Nine-Slice Panel and Title Preview

**What to build:** Kullanıcı 9-slice sınırlarını ayarlar, aynı PNG üzerinde iki genişlik ve iki örnek başlıkla metnin sığdığını ve köşelerin biçimini koruduğunu görür.

**Blocked by:**

- [35.01 Generate a Text-Free UI Kit](../../35-ui-kit/tickets/01-generate-a-text-free-ui-kit.md) — yazısız panel ve düğme görselleri.

**Status:** implemented — verified locally on compiled Windows Electron with fake Codex; packaged macOS run open (30 Dec 2026)

**Start condition:** Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [34.02 Verify Character Consistency Across Views and Motion](../../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md)

- [x] Aynı yazısız PNG için dilim sınırları ayarlanarak dar Eşyalar ve geniş Görev eşyaları başlığı denenir.
- [x] Her iki örnekte metin sığar ve köşeler biçimini korur.
- [x] İki ölçüde dört köşe piksel eşitliği ve gerçek başlık genişliği sınanır.

**Kabul kanıtı (30 Aralık 2026).** Derlenmiş Windows uygulamasındaki `nine-slice.verify.ts` koşusu onaylı 48 × 48 paneli 8 px paylarla denedi. Mitr 10 px ile Eşyalar 64 px panelde 11 px, Görev eşyaları 112 px panelde 22 px boşlukla sığdı. Koşu ekrandaki başlıkların iç sınırlar içinde kaldığını ölçtü, iki panelin dört köşesini onaylı PNG ile RGBA düzeyinde karşılaştırdı. `crates/core/tests/nine_slice.rs` aynı eşitliği iki ölçüde ve üç uzatma yönteminde sınar. Paketlenmiş macOS uygulamasında koşu yapılmadı. Godot’ta deneme spec 38’e aittir.

[Phase Specification](../spec.md)
