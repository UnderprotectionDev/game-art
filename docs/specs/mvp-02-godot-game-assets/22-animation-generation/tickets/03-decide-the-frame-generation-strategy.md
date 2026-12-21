# 03 — Decide the Frame Generation Strategy

**What to build:** Sheet-first, ortak palet/ölçek/pivot ve yalnız hatalı kareyi yenileme varsayılan yöntemdir. Onaylı şövalye ile tekli ve sheet yaklaşımı ürün akışında doğrulanır, istisnalar ve onay sınırı yazılı kaydedilir.

**Blocked by:**

- [06.03 Generate a Candidate from a Reference](../../../mvp-01-single-image-production/06-generation/tickets/03-generate-a-candidate-from-a-reference.md) — onaylı karakteri referans olarak kullanan üretim.
- [21.03 Verify the Packaged MVP in a Game](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md) — paketlenmiş MVP’nin tamamlanmış kabul kaydı.

**Status:** ready-for-agent

**Start condition:** MVP 2 çalışması, paketlenmiş MVP’nin çevrimiçi ve çevrimdışı kabul senaryoları tamamlandıktan sonra başlar. [Acceptance Record](../../../mvp-01-single-image-production/21-offline-local-work/tickets/03-verify-the-packaged-mvp-in-a-game.md)

- [ ] Onaylı şövalyeyle yürüyüş klibi hem kare kare hem tek sheet isteğiyle üretilir ve çıktılar kaydedilir.
- [ ] Her yol için karakterin kareler arasındaki görünüm tutarlılığı, AI istek sayısı ve tek kareyi yeniden üretebilme imkânı karşılaştırılır.
- [ ] Yazılı karar seçilen yolu ve tutarlılık yöntemini içerir; açık kararlar belgesindeki madde güncellenmek üzere işaretlenir.
- [ ] Sheet-first ile ayrı kare üretimini ürün akışında karşılaştır; ortak palet, ayak/root hareketi, loop eşitliği ve piksel kilidinin tam/kısmi/başarısız sonuçlarını ayrı kaydet.
- [ ] 64×64 sheet-first örneğinde kaynak keypose sayısı ile playback hücre sayısı ayrı, ground/root offset ve loop son-ilk karşılaştırması kayıtlıdır. Tam, ölçekli ve kısmi baş kilidi ayrı; uygun olmayan çekirdek otomatik onaylanmaz.

[Phase Specification](../spec.md)
