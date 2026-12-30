# 01 — Animation Reskinning

**What to build:** Kullanıcı kaynak klibin görsel kareleri ve hareket tarifiyle başka bir karakter için yeni klip üretip oynatarak değerlendirir. Tek görsel desteğinde gönderilecek referansı seçer. İskelet veya uzman hareket aktarımı modeli kullanılmaz.

**Blocked by:**

- [23.04 Align Pivots and Feet](../../23-clip-editing/tickets/04-align-pivots-and-feet.md) — onaylı klibin görünür kareleri, süreleri ve pivotları.
- [22.01 Generate Motion from a Preset or Description](../../22-animation-generation/tickets/01-generate-motion-from-a-preset-or-description.md) — karakterden üretilen hareket kareleri ve klip adayı.
- [30.02 Generate with Character and Pose References](../../30-reference-sets/tickets/02-generate-with-character-and-pose-references.md) — aynı stilde üretilen goblin ve deneyde doğrulanan referans davranışı.

**Status:** implemented — verified locally on compiled and packaged macOS Electron with fake Codex (30 Dec 2026)

**Start condition:** Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [29.02 Verify the Terrain Delivery Slice](../../29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md)

**Scope condition:** App-server iki ayrı referansı destekler; oturum kabiliyeti tekrar denetlenir. Tek görsel yolunda kullanıcı gönderilecek referansı seçer. Çoklu görsel gönderimi yalnız doğrulanmış kapasitede kullanılır.

- [x] Onaylı şövalye yürüyüşünün kareleri ve hareket tarifiyle goblin klibi üretilir ve oynatılarak değerlendirilir.
- [x] Tek görsel destekleniyorsa kullanıcı gönderilecek kareyi seçebilir.
- [x] Yeni klip hareket tarifi ve görsel karelerle üretilir. İki ayrı karakter/poz görseli doğrulanmış örnektir; üçüncü ve sonraki referanslar yalnız 30.02’nin doğrulanmış kapasite ve kayıt sözleşmesine göre etkinleşebilir. Hedef karakter ve seçilen hareket referansı ayrı rol ve kaynak sürümüyle iletilir; kapasite yetersizse kullanıcı gönderilecek görselleri seçer, sessiz kırpma yoktur. Kimlik ve hareket ayrı onaylanır.

## Doğrulama

[Electron yolculuğu](../../../../../.claude/skills/verify-gameartcraft/journeys/animation-reskin.verify.ts) iki referansın PNG özetlerini ve kaynak Revision'larını, tek görsel seçimini, eşzamanlı oynatmayı, gerekçeli yeniden üretimi ve iki olumlu yanıtla yeni klip onayını sınadı. İstekten hemen önce kapasite düştüğünde Jobs gönderim yapılmadığını bildirdi ve Generate taslağına döndü. Tek görsel kapasitesi sahte Codex ile sınandı. Kurulu Codex şemasında bu kapasite bildirimi doğrulanmadı.

[Rust entegrasyonu](../../../../../crates/core/tests/animation_reskin.rs) önceki işin kapasiteyi düşürdüğü kuyruk durumunda gönderim sayısını, geçersiz kayıtların yeniden açılışını ve seçilen Style Profile'ın kuralları ile paletini sınadı.

[Phase Specification](../spec.md)
