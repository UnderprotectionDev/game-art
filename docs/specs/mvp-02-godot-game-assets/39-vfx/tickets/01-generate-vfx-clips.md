# 01 — Generate VFX Clips

**What to build:** Büyü veya görsel efekt tarifiyle yeni efekt adayları üretilir ve görünür kareleri incelenir.

**Blocked by:**

- [22.01 Generate Motion from a Preset or Description](../../22-animation-generation/tickets/01-generate-motion-from-a-preset-or-description.md) — karakterden üretilen hareket kareleri ve klip adayı.
- [34.02 Verify Character Consistency Across Views and Motion](../../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md) — önceki teslim diliminin kabul kaydı.

**Status:** implemented — verified locally on compiled macOS Electron with fake Codex; packaged run and a real AI sheet open (31 Dec 2026)

**Start condition:** Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [34.02 Verify Character Consistency Across Views and Motion](../../34-animation-reskin/tickets/02-verify-character-consistency-across-views-and-motion.md)

- [x] Büyü gibi görsel efekt klipleri üretilir.
- [x] Üretilen büyü klibinin görünür kareleri oynatılır ve kullanıcı efekt adayını inceleyebilir.

**Kabul kanıtı (31 Aralık 2026).** Derlenmiş uygulamadaki [`vfx-generate.verify.ts`](../../../../../.claude/skills/verify-gameartcraft/journeys/vfx-generate.verify.ts) koşusu efekti tarif etti, tek istek gönderdi ve Jobs’u açtı. [`vfx.verify.ts`](../../../../../.claude/skills/verify-gameartcraft/journeys/vfx.verify.ts) sekiz karelik adayın kar ve mağarada oynadığını, kare şeridini ve ölçümleri doğruladı. İstek, kayıt ve kare kesimi `crates/core/tests/vfx_generation.rs` içinde sınanır. Bu koşularda görseli sahte Codex verdi. Aynı gün gerçek Codex’e tek istek gönderildi. Gelen 2172 × 724 şeffaf sheet’te parıltı hücresinden 12 piksel uzundu ve ilk derleme onu reddetti. Kare kesimi düzeltildikten sonra aynı kayıtlı PNG paketlenmiş uygulamada sekiz kare olarak oynadı, soluk kopyası onaylandı ve uygulama yeniden açılınca Library’den oynatıldı. Gerçek sheet’te temizlenecek renkli kenar yoktu.

[Phase Specification](../spec.md)
