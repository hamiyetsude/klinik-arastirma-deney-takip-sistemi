# Klinik Araştırma ve Deney Takip Sistemi

Veritabanı Yönetimi dersi kapsamında geliştirilen **Klinik Araştırma ve Deney Takip Sistemi**, klinik deneylerin, gönüllü/hasta kayıtlarının, uygulanan ilaç dozlarının, güvenli doz sınırlarının (doz aşımları) ve yan etki/tepkilerin SQL Server üzerinde düzenli olarak takip edilmesini sağlar.

## Dosyalar (`sql/` klasörü)

Dosyalar bağımlılık sırasına göre çalıştırılmalıdır:

| Dosya | İçerik |
| :--- | :--- |
| `sql/veritabani_ve_tablolar.sql` | `KlinikArastirmaDB` veritabanı, 8 tablo, `PK`, `FK`, `CHECK`, `UNIQUE`, `DEFAULT` kısıtları ve indeksler |
| `sql/ornek_veriler.sql` | Tablolar için ilişkisel olarak tutarlı örnek ve test verileri |
| `sql/sorgular.sql` | `JOIN`, `GROUP BY`, `HAVING` ve `CASE` içeren raporlama ve analiz sorguları |
| `sql/viewlar.sql` | Özet ve güvenlik takip görünümleri (`vw_KlinikDeneyOzeti`, `vw_HastaGuvenlikTakibi`, `vw_KritikGuvenlikUyarilari`) |
| `sql/fonksiyonlar_ve_procedureler.sql` | Skaler fonksiyonlar (`fn_HastaToplamAsimSayisi`, `fn_AsimMiktariHesapla`) ve stored procedure'ler (`sp_IlacDozKaydiEkle`, `sp_DeneyRaporuGetir`) |
| `sql/triggerlar.sql` | Otomatik doz aşımı ve kritik yan etki tetikleyicileri (`trg_IlacDozlari_DozAsimiKontrol`, `trg_YanEtkiler_KritikDurumKontrol`) |

## Tablolar (8 Ana Tablo)

1. **Hastalar:** Deneye dahil edilen hastaların ad, soyad, yaş, kilo, cinsiyet, kan grubu ve alerji bilgileri.
2. **Doktorlar:** Deney protokollerini yürüten sorumlu hekimlerin unvan, uzmanlık ve iletişim bilgileri.
3. **Ilaclar:** Klinik deneylerde kullanılan ilaçların etken madde, standart doz ve maksimum güvenli doz sınırları.
4. **KlinikDeneyler:** Hangi ilacın hangi fazda, hangi tarihlerde ve hangi sorumlu hekimle yürütüldüğü.
5. **HastaDeneyKayitlari:** Hastaların klinik deneylere katılım ve durum (`Aktif`, `Tamamlandi`, `Doz Durduruldu` vb.) kayıtları.
6. **IlacDozlari:** Hastalara uygulanan fiili doz miktarları, uygulama zamanı ve uygulayan personel bilgileri.
7. **DozAsimlari:** Maksimum güvenli doz aşıldığında oluşan aşım miktarı, müdahale durumu ve notları.
8. **YanEtkilerVeTepkiler:** Uygulama sonrası gelişen yan etkiler, ciddiyet seviyesi ve doz durdurma kayıtları.

## İlişkiler

* `Ilaclar` (1) — (N) `KlinikDeneyler`
* `Doktorlar` (1) — (N) `KlinikDeneyler`
* `KlinikDeneyler` (1) — (N) `HastaDeneyKayitlari`
* `Hastalar` (1) — (N) `HastaDeneyKayitlari`
* `HastaDeneyKayitlari` (1) — (N) `IlacDozlari`
* `IlacDozlari` (1) — (N) `DozAsimlari`
* `IlacDozlari` (1) — (N) `YanEtkilerVeTepkiler`

## View'lar

* `vw_KlinikDeneyOzeti`: Klinik deneylerin ilaç, sorumlu hekim ve kayıtlı hasta sayısı özeti.
* `vw_HastaGuvenlikTakibi`: Hasta bazında uygulanan toplam doz, doz aşımı sayısı ve yan etki sayısı takibi.
* `vw_KritikGuvenlikUyarilari`: Doz aşımı ve yan etki kayıtlarını tek bir güvenlik uyarı akışında birleştirir.

## Fonksiyonlar ve Stored Procedure'ler

* **Fonksiyonlar:** `fn_HastaToplamAsimSayisi`, `fn_AsimMiktariHesapla`
* **Stored Procedure'ler:** `sp_IlacDozKaydiEkle`, `sp_DeneyRaporuGetir`

## Trigger'lar

* `trg_IlacDozlari_DozAsimiKontrol`: Güvenli dozu aşan yeni doz kayıtlarında `DozAsimlari` tablosuna otomatik kayıt ekler.
* `trg_YanEtkiler_KritikDurumKontrol`: `Kritik` şiddetteki yan etki kayıtlarında `DozDurdurulduMu` alanını işaretler ve ilgili deney kaydını `Doz Durduruldu` olarak günceller.