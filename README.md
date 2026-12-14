# Klinik Araştırma ve Deney Takip Sistemi (`KlinikArastirmaDB`)

Veritabanı Yönetimi dersi kapsamında geliştirilen **Klinik Araştırma ve Deney Takip Sistemi**; klinik deney protokollerini, gönüllü/hasta kayıtlarını, uygulanan ilaç dozlarını, güvenli doz aşımı denetimlerini ve yan etki/farmakovijilans tepkilerini yöneten tam kapsamlı bir **SQL Server veritabanı projesi** ve **tarayıcı içi gerçek SQLite WASM web uygulamasıdır**.

🌐 **Canlı Web Uygulaması (GitHub Pages):**  
👉 **[https://hamiyetsude.github.io/klinik-arastirma-deney-takip-sistemi/](https://hamiyetsude.github.io/klinik-arastirma-deney-takip-sistemi/)**

> Kurulum gerektirmez! Web uygulaması tarayıcı içinde gerçek bir **SQLite WebAssembly (`sql.js`)** motoru ve WebAssembly kapalı/kısıtlı cihazlar için otomatik **Saf JavaScript SQLite (`sql-asm.js`) yedek motoru** çalıştırır; masaüstü, mobil, gizli sekme ve uygulama içi tarayıcılarda doğrudan açılır. Tüm tablo kısıtları (`PK`, `FK`, `CHECK`, `UNIQUE`), `View` nesneleri, `Trigger` otomasyonları ve canlı SQL sorguları sorunsuz çalışır.

---

## Web Uygulaması Özellikleri (`docs/`)

- **Genel Bakış (Dashboard):** 6 canlı KPI kartı, deney bazında hasta durum dağılımı (SVG yığılmış çubuk), yan etki ciddiyet dağılımı (halka grafik), ilaç güvenli eşik grafiği ve `vw_KritikGuvenlikUyarilari` canlı uyarı akışı.
- **Klinik Deneyler:** Faz ve durum filtreleme, yeni deney oluşturma, deney durum güncelleme ve `sp_DeneyRaporuGetir` detaylı protokol raporu.
- **Hastalar & Deney Kayıtları:** Alerji ve kan grubu takibi, `fn_HastaToplamAsimSayisi` rozeti, `vw_HastaGuvenlikTakibi` özet tablosu, hasta ekleme/düzenleme, FK korumalı silme ve deneye hasta kaydetme.
- **İlaçlar & Sorumlu Doktorlar:** Standart vs maksimum güvenli doz görselleştirmesi, etkileşimli `fn_AsimMiktariHesapla` doz güvenlik hesaplayıcısı ve doktor yönetimi.
- **Doz & Güvenlik Takibi (Canlı Trigger Demo):**
  - `sp_IlacDozKaydiEkle`: Maksimum güvenli dozu aşan bir doz girildiğinde `trg_IlacDozlari_DozAsimiKontrol` tetiklenir ve `DozAsimlari` tablosuna otomatik kayıt ekler.
  - `YanEtkilerVeTepkiler`: `Kritik` ciddiyette yan etki bildirildiğinde `trg_YanEtkiler_KritikDurumKontrol` tetiklenir, `DozDurdurulduMu = 1` yapar ve ilgili hastanın deney kaydını `Doz Durduruldu` durumuna çeker.
- **Canlı SQL Konsolu:** `sql/sorgular.sql` ve `sql/viewlar.sql` sorgularını tek tıkla çalıştırma veya kendi `SELECT / JOIN / GROUP BY / HAVING` sorgularınızı deneme.
- **Etkileşimli ER Diyagramı:** 8 tablonun tüm ilişkilerini ve sütun kısıtlarını inceleme, güncel veritabanını `.sql` olarak dışa aktarma ve tek tıkla başlangıç verilerine sıfırlama.

---

## Veritabanı Mimarisi (ER Diyagramı)

```mermaid
erDiagram
    Ilaclar ||--o{ KlinikDeneyler : "kullanilir"
    Doktorlar ||--o{ KlinikDeneyler : "yonetir"
    KlinikDeneyler ||--o{ HastaDeneyKayitlari : "icerir"
    Hastalar ||--o{ HastaDeneyKayitlari : "katilir"
    HastaDeneyKayitlari ||--o{ IlacDozlari : "uygulanir"
    IlacDozlari ||--o| DozAsimlari : "tetikler"
    IlacDozlari ||--o{ YanEtkilerVeTepkiler : "olusturur"

    Hastalar {
        int HastaID PK
        nvarchar Ad
        nvarchar Soyad
        int Yas
        decimal Kilo
        nvarchar Cinsiyet
        nvarchar KanGrubu
        nvarchar Alerjiler
    }
    Doktorlar {
        int DoktorID PK
        nvarchar Ad
        nvarchar Soyad
        nvarchar Unvan
        nvarchar UzmanlikAlani
        varchar Telefon UK
    }
    Ilaclar {
        int IlacID PK
        nvarchar IlacAdi UK
        nvarchar EtkenMadde
        decimal StandartDozMG
        decimal MaksimumGuvenliDozMG
    }
    KlinikDeneyler {
        int DeneyID PK
        int IlacID FK
        int SorumluDoktorID FK
        nvarchar DeneyAdi
        nvarchar Faz
        date BaslangicTarihi
        nvarchar Durum
    }
    HastaDeneyKayitlari {
        int KayitID PK
        int DeneyID FK
        int HastaID FK
        date BaslangicTarihi
        nvarchar Durum
    }
    IlacDozlari {
        int DozTakipID PK
        int KayitID FK
        decimal VerilenDozMG
        datetime VerilmeZamani
        nvarchar UygulayanPersonel
    }
    DozAsimlari {
        int AsimID PK
        int DozTakipID FK
        decimal AsimMiktariMG
        datetime TespitTarihi
        bit MudahaleEdildiMi
        nvarchar MudahaleNotu
    }
    YanEtkilerVeTepkiler {
        int YanEtkiID PK
        int DozTakipID FK
        nvarchar Belirti
        nvarchar CiddiyetSeviyesi
        bit DozDurdurulduMu
        datetime RaporTarihi
    }
```

---

## Klasör Yapısı

| Klasör / Dosya | Açıklama |
| :--- | :--- |
| `sql/veritabani_ve_tablolar.sql` | `KlinikArastirmaDB` veritabanı, 8 tablo, `PK`, `FK`, `CHECK`, `UNIQUE`, `DEFAULT` kısıtları ve performans indeksleri |
| `sql/ornek_veriler.sql` | 30 hasta, 10 doktor, 10 ilaç, 10 deney, 35 deney kaydı, 40 doz, 12 doz aşımı ve 18 yan etki örnek verisi |
| `sql/sorgular.sql` | `JOIN`, `GROUP BY`, `HAVING` ve `CASE` içeren 7 analiz/raporlama sorgusu |
| `sql/viewlar.sql` | `vw_KlinikDeneyOzeti`, `vw_HastaGuvenlikTakibi`, `vw_KritikGuvenlikUyarilari` |
| `sql/fonksiyonlar_ve_procedureler.sql` | `fn_HastaToplamAsimSayisi`, `fn_AsimMiktariHesapla`, `sp_IlacDozKaydiEkle`, `sp_DeneyRaporuGetir` |
| `sql/triggerlar.sql` | `trg_IlacDozlari_DozAsimiKontrol`, `trg_YanEtkiler_KritikDurumKontrol` |
| `docs/` | GitHub Pages uyumlu responsive web uygulaması (`sql.js` SQLite WASM motoru dahil) |
| `backend/` | Sıfır dış bağımlılıklı Python API & web sunucusu (`server.py`, `schema_sqlite.sql`) |
| `.github/workflows/pages.yml` | `main` dalına her push sonrası `docs/` klasörünü otomatik GitHub Pages'e dağıtan CI iş akışı |

---

## Kurulum ve Çalıştırma

### 1. SQL Server Üzerinde Çalıştırma (SSMS / `sqlcmd`)
Dosyaları bağımlılık sırasına göre çalıştırın:
1. `sql/veritabani_ve_tablolar.sql`
2. `sql/ornek_veriler.sql`
3. `sql/viewlar.sql`
4. `sql/fonksiyonlar_ve_procedureler.sql`
5. `sql/triggerlar.sql`
6. `sql/sorgular.sql` (raporları test etmek için)

### 2. Yerel Python Sunucusu ile Çalıştırma
```bash
python backend/server.py --port 8000
```
Tarayıcıdan `http://127.0.0.1:8000` adresini açın. (Opsiyonel olarak `--mssql --mssql-conn "..."` parametresiyle doğrudan SQL Server'a da bağlanabilir.)
