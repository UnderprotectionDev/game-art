# 02 — Generate with Character and Pose References

**What to build:** Onaylı şövalye ile saldırı pozu ayrı görseller olarak destekleniyorsa birlikte seçilir. Tek görsel desteğinde gönderilecek görsel açıkça gösterilir ve değiştirilebilir.

**Blocked by:**

- [30.01 Save Style and Content Reference Sets](01-save-style-and-content-reference-sets.md) — amaçlarıyla saklanmış referans görselleri.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [29.02 Verify the Terrain Delivery Slice](../../29-godot-tileset/tickets/02-verify-the-terrain-delivery-slice.md)

**Scope condition:** App-server iki ayrı referansı destekler; oturum kabiliyeti tekrar denetlenir. İki girdinin ayrı rolü ve gerçek dosya yolu/sürümü gösterilir. Tek görsel yolunda karakter varsayılandır, kullanıcı görseli değiştirebilir ve pozu metinle tarif edebilir.

- [ ] Gönderilecek görsel üretimden önce görünür; tek görsel desteğinde onaylı karakter varsayılandır ve poz metinle tarif edilir.
- [ ] Stil ve poz referansları saklanır; aynı tarz goblin ve şövalye saldırı pozu adayları üretilir. Gönderilecek görseller önceden görülür, tek girişte karakter varsayılanı değiştirilebilir ve poz metinle tarif edilebilir.
- [ ] İki ayrı dosya ve gerçek referans hash’lerini kaydet; kimlik ve pozu ayrı değerlendir, uyuşmayan adayı onaylama.
- [ ] Gerçek karakter ve poz PNG’sinin rolü, sürümü ve SHA’sı iş öncesi/sonrası eşleşir; tek referanslı fallback kullanıcıya açıkça seçtirilir, sessiz referans kaybı yoktur.
- [ ] Varsayılan üst sınır iki referanstır. Üçüncü girdi kanıt yokken engellenir, kullanıcıya seçim sınırı açıklanır; gönderim oluşmaz. Daha yüksek sınır ancak belgelenmiş kapasite ve gerçek izinli oturumda ilgili sayıda rol/girdi eşleşmesi doğrulanıp kabul kaydı tutulursa açılır; sahte sağlayıcıyla iki ve daha fazla seçimin sınırı test edilir.

[Phase Specification](../spec.md)
