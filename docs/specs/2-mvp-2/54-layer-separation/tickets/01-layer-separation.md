# 01 — Layer Separation

**What to build:** Görsel bileşenleri ayrı katmanlara ayrılır; yöntem 54.02’de seçilir.

**Blocked by:**

- [07.01 Single PNG Import](../../../1-mvp/07-png-import/tickets/01-single-png-import.md) — yerel düzenlemeye alınmış PNG ve korunmuş kaynak.
- [21.03 Verify the Packaged MVP in a Game](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.
- [54.02 Evaluate Layer Separation Methods](02-evaluate-layer-separation-methods.md) — seçilen katman ayırma yöntemi.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../1-mvp/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) Bu çalışmanın teslim sırasındaki başlangıç koşulu önceki dilimin kabulüdür. [39.04 Verify UI and VFX Delivery](../../39-vfx/tickets/04-verify-ui-and-vfx-delivery.md)

**Scope condition:** [54.02 kararı](02-evaluate-layer-separation-methods.md) yerel yöntemi seçerse ayırma çevrimdışı çalışır; AI yöntemini seçerse Generation Job olarak yürür ve bağlantı gerektirir.

- [ ] Örnek görsel ağaç, dağ ve gökyüzü gibi ayrı kullanılabilir katmanlara ayrılır ve kullanıcı her katmanın doğruluğunu inceleyebilir.
- [ ] Her katman ayrı saydam PNG olarak saklanır; katmanlar üst üste konduğunda özgün görsel yeniden oluşur ve Source değişmez.
- [ ] Ayrılan katmanlar Parallax ve PSD teslimi tarafından girdi olarak seçilebilir.
- [ ] Görünür piksel reassembly exact, maske değişimi yalnız seçilen etiketleri etkiler; gizli gerçek texture geri kazanıldı denmez.

[Phase Specification](../spec.md)
