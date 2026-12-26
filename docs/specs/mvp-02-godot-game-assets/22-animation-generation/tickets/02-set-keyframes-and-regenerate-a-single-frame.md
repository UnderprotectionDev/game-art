# 02 — Set Keyframes and Regenerate a Single Frame

**What to build:** Başlangıç, orta veya bitiş gibi anahtar kareler hareket için seçilir; kareye özgü tarifle sadece sorunlu kare yenilenebilir.

**Blocked by:**

- [22.01 Generate Motion from a Preset or Description](01-generate-motion-from-a-preset-or-description.md) — karakterden üretilen hareket kareleri ve klip adayı.

**Status:** implemented. Local Windows verification complete. Packaged macOS acceptance pending.

**Start condition:** [MVP 2 yerel geliştirmesi](../../../../prd/mvp-02-godot-game-assets.md) onaylandı.

- [x] Anahtar kareler belirlenir ve klipteki tek bir kare yeniden üretilir.
- [x] Onaylı şövalyeden yürüyüş preseti ve özel hareket tarifiyle ayrı klip adayları elde edilir; anahtar kare ve tek kare yenileme ile hareket değerlendirilebilir.
- [x] Tek kare yenilemede diğer karelerin decode RGBA değerleri değişmez; yeni karenin kimlik/poz onayı ayrı gerekir.

## Yerel doğrulama

- Gizli derlenmiş Windows Electron yolculuğu **Walk** ve özel hareket için ayrı klipler oluşturdu. 1, 3 ve 4 numaralı pozlar anahtar kare seçildi. 2 numaralı poz için tek App-server isteği gönderildi. **Approve character identity** ve **Approve motion pose** işaretlenince **Apply replacement** açıldı. Yeniden açılışta anahtar kareler, 2 numaralı pozun onayı ve oynatma sırası korundu. Diğer üç pozun decode RGBA değerleri birebir eşleşti. [Masaüstü yolculuğu](../../../../../.claude/skills/verify-gameartcraft/features/22-animation-generation.md)
- Rust Jobs testi aynı istek kimliğinin tek iş açtığını doğrular. Belirsiz bir denemede yeni bir istek engellenir. Kullanıcı aynı slotun son Attempt kimliğiyle açıkça yeniden deneyebilir. Tekrarlanan komut ikinci bir deneme açmaz. TS ve Rust hedef, onay ve hata örneklerini paylaşır. [Ortak sözleşme örnekleri](../../../../../packages/contracts/tests/fixtures/motion-generation.json)
- Tam, ölçekli ve kısmi baş çekirdeği önizlemeleri onaylı şövalyenin sabit görüşlü yürüyüşü için açılır. Yerel maske, aday silüetinin içinde kalmalı ve maske renklerinin en az üçte biri hedef pikselle eşleşmelidir. Uyumsuz seçenek incelemede kapalı görünür. Uyumlu seçenek de kimlik ve poz onayı bekler. [22.03 karar ve görselleri](03-decide-the-frame-generation-strategy.md)
- Codex CLI 0.180.0 ile 22.03 yürüyüş sheet'i tekrar açıldı. Onaylı Revision'a referans veren tek yeni istek, bir Attempt ile 2 numaralı poz için önizleme oluşturdu. Yeni silüet daha küçük göründüğü için gerçek aday incelemede bırakıldı. Gizli masaüstü testi onay akışını kayıtlı örnekle tamamladı.

Paketli macOS Electron kabulü açık.

[Phase Specification](../spec.md)
