# 01 — Track Queue and Candidate Slot Progress

**What to build:** Generation Job başlatılırken istenen aday sayısına göre Candidate Slot oluşturulur, her slotun ilerlemesi diğerlerinden bağımsızdır.

**Blocked by:**

- [04.02 Enforce Single-Writer Ownership](../../04-projects/tickets/02-enforce-single-writer-ownership.md) — tek yazma sahipliği ve güvenli devir.
- [03.03 Verify Image Tool Availability](../../03-codex-connection/tickets/03-verify-image-tool-availability.md) — oturumdaki görsel aracının doğrulama durumu.

**Status:** ready-for-agent

- [ ] Kalıcı iş kimliği, ilerleme ve aday sıraları görünür; aynı istek kimliği yalnız bir iş oluşturur.
- [ ] İlk süreçte bir aday sırası için istek sürerken ikinci süreç aynı projede yazmayı dener. İş günlüğü ve sağlayıcının aldığı istekler karşılaştırılır. İkinci süreç yeni bir deneme veya ikinci bir AI isteği oluşturamaz.
- [ ] Araç durumu önceden sorgulanamıyorsa sahte sağlayıcıyla ilk işin başarı ve araç hatası sonuçları denenir. Bağlantı ekranı sonucu yansıtır. Gerçek sağlayıcıyla aynı davranış 06.02’de doğrulanır.
- [ ] Gerçek araç tamamlanma olayı PNG doğrulamasından sonra aday artifact’ını hazır gösterir; turn tamamlanmadan iş tam başarı sayılmaz.
- [ ] Farklı veya yinelenen thread/turn/imageGeneration bildirimi yalnız doğru denemeye bağlanır; aynı artifact için ikinci Candidate ya da yeni iş oluşmaz.
- [ ] Turn completed ancak görüntü hatalı/eksik olduğunda başarı gösterilmez; gerçek araç PNG’si ile terminal olay ayrı ayrı doğrulanır.
- [ ] Sahte sağlayıcıyla PNG hazır/turn bekleniyor, PNG + terminal başarı, PNG mevcut/terminal hata, terminal başarı/PNG yok, kesin başarısız ve sonucu belirsiz durumları ayrı gösterilir. PNG mevcutken onay mümkün; iş sonucu yanlış başarıya dönüşmez.

[Phase Specification](../spec.md)
