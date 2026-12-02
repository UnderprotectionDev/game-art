# 01 — Resuming a Recipe Run

**What to build:** Yeniden açılışta yalnız geçerli ara çıktılar kullanılır, değişen veya kayıp girdilerin etkilediği adımlar yeniden çalışır. Geçerli karelerden paketlemeye devam ederken yeni AI işi açılmaz. Önceki teslimler korunur; ayrı istekler arası genel tekrar önleme kapsam dışıdır.

**Blocked by:**

- [82.02 Set Inputs for a Single Recipe Run](../../82-recipes/tickets/02-set-inputs-for-a-single-recipe-run.md) — Recipe Run’a özgü girdiler.
- [05.03 Handle Cancellation, Shutdown, and Logging](../../../1-mvp/05-generation-jobs/tickets/03-handle-cancellation-shutdown-and-logging.md) — kapanıştan sonra uzlaştırılan iş ve çıktı kayıtları.
- [24.01 Sprite Sheet Creation](../../24-sprite-sheet/tickets/01-sprite-sheet-creation.md) — görünür karelerden paketlenmiş sprite sheet.
- [74.02 Pin the Input Versions Used by a Job](../../74-generation-context/tickets/02-pin-the-input-versions-used-by-a-job.md) — kullanılan girdilerin sabitlenmiş sürümleri.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

- [ ] Goblin kareleri hazırken paketleme hatası oluşturulur.
- [ ] Yeniden açılışta sadece paketleme çalışıp ayrı goblin_attack.png teslimi oluşur.
- [ ] Değişen referans, palet veya eksik ara dosya etkilediği adımları geçersiz kılar.
- [ ] Aynı geçerli tarifi yeniden açtığında artifact SHA eşit ve AI çağrısı sıfır; bozuk/belirsiz kayıt açık kullanıcı kararı ister.

[Phase Specification](../spec.md)
