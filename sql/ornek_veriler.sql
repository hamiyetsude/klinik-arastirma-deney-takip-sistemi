-- ============================================================================
-- Dosya: sql/ornek_veriler.sql
-- Proje: Klinik Araştırma ve Deney Takip Sistemi
-- Açıklama: Tüm tablolar için ilişkisel olarak tutarlı örnek ve test verileri
-- ============================================================================

USE KlinikArastirmaDB;
GO

-- Seed sırasında triggerlar varsa mükerrer kayıt oluşmaması için geçici olarak devre dışı bırak
IF OBJECT_ID(N'dbo.trg_IlacDozlari_DozAsimiKontrol', N'TR') IS NOT NULL
    DISABLE TRIGGER dbo.trg_IlacDozlari_DozAsimiKontrol ON dbo.IlacDozlari;
IF OBJECT_ID(N'dbo.trg_YanEtkiler_KritikDurumKontrol', N'TR') IS NOT NULL
    DISABLE TRIGGER dbo.trg_YanEtkiler_KritikDurumKontrol ON dbo.YanEtkilerVeTepkiler;
GO

-- Eski verileri ilişkisel sıraya göre temizleme ve ID sayaçlarını sıfırlama
DELETE FROM dbo.YanEtkilerVeTepkiler;
DELETE FROM dbo.DozAsimlari;
DELETE FROM dbo.IlacDozlari;
DELETE FROM dbo.HastaDeneyKayitlari;
DELETE FROM dbo.KlinikDeneyler;
DELETE FROM dbo.Ilaclar;
DELETE FROM dbo.Doktorlar;
DELETE FROM dbo.Hastalar;

DBCC CHECKIDENT ('dbo.YanEtkilerVeTepkiler', RESEED, 0);
DBCC CHECKIDENT ('dbo.DozAsimlari', RESEED, 0);
DBCC CHECKIDENT ('dbo.IlacDozlari', RESEED, 0);
DBCC CHECKIDENT ('dbo.HastaDeneyKayitlari', RESEED, 0);
DBCC CHECKIDENT ('dbo.KlinikDeneyler', RESEED, 0);
DBCC CHECKIDENT ('dbo.Ilaclar', RESEED, 0);
DBCC CHECKIDENT ('dbo.Doktorlar', RESEED, 0);
DBCC CHECKIDENT ('dbo.Hastalar', RESEED, 0);
GO

-- 1. HASTALAR (30 Kayıt)
INSERT INTO dbo.Hastalar (Ad, Soyad, Yas, Kilo, Cinsiyet, KanGrubu, Alerjiler) VALUES
(N'Ahmet', N'Yılmaz', 48, 78.50, N'E', N'A Rh+', N'Penisilin'),
(N'Ayşe', N'Kaya', 54, 64.20, N'K', N'0 Rh+', N'Yok'),
(N'Mehmet', N'Demir', 62, 85.00, N'E', N'B Rh+', N'Aspirin, Sülfonamid'),
(N'Fatma', N'Çelik', 41, 58.70, N'K', N'AB Rh-', N'Yok'),
(N'Mustafa', N'Öztürk', 59, 92.10, N'E', N'0 Rh-', N'İyotlu Kontrast Madde'),
(N'Zeynep', N'Arslan', 36, 55.40, N'K', N'A Rh-', N'Lateks'),
(N'Emre', N'Koç', 45, 81.30, N'E', N'B Rh-', N'Yok'),
(N'Elif', N'Şahin', 50, 68.00, N'K', N'A Rh+', N'NSAİİ (Ağrı Kesiciler)'),
(N'Burak', N'Yıldız', 29, 74.00, N'E', N'0 Rh+', N'Yok'),
(N'Seda', N'Aydın', 43, 61.50, N'K', N'B Rh+', N'Polen, Toz'),
(N'Murat', N'Güler', 67, 88.20, N'E', N'A Rh+', N'Siprofloksasin'),
(N'Hülya', N'Aksoy', 38, 59.00, N'K', N'AB Rh+', N'Yok'),
(N'Serkan', N'Özdemir', 52, 83.40, N'E', N'0 Rh+', N'Morfin türevleri'),
(N'Büşra', N'Polat', 31, 52.80, N'K', N'A Rh-', N'Yok'),
(N'Deniz', N'Kurt', 47, 76.20, N'E', N'B Rh+', N'Fıstık'),
(N'Ece', N'Bulut', 55, 69.30, N'K', N'0 Rh-', N'Penisilin'),
(N'Ali', N'Yalçın', 64, 91.00, N'E', N'A Rh+', N'Yok'),
(N'Merve', N'Kılıç', 33, 56.10, N'K', N'B Rh-', N'Yok'),
(N'Kemal', N'Aslan', 58, 84.70, N'E', N'AB Rh+', N'ACE İnhibitörleri'),
(N'Derya', N'Güneş', 46, 63.80, N'K', N'0 Rh+', N'Yok'),
(N'Cem', N'Turan', 39, 79.50, N'E', N'A Rh-', N'Yok'),
(N'Özlem', N'Erdoğan', 61, 71.20, N'K', N'B Rh+', N'Yok'),
(N'Hakan', N'Çetin', 53, 86.40, N'E', N'0 Rh+', N'Sülfitler'),
(N'Gamze', N'Bozkurt', 27, 54.00, N'K', N'A Rh+', N'Yok'),
(N'Tolga', N'Avcı', 49, 82.00, N'E', N'AB Rh-', N'Yok'),
(N'Sevgi', N'Karaca', 57, 67.50, N'K', N'0 Rh-', N'Beta Bloker'),
(N'Onur', N'Taş', 44, 77.80, N'E', N'B Rh+', N'Yok'),
(N'Ebru', N'Yavuz', 35, 58.20, N'K', N'A Rh+', N'Yok'),
(N'Volkan', N'Gök', 63, 89.60, N'E', N'0 Rh+', N'Kortizon'),
(N'Gizem', N'Coşkun', 40, 62.00, N'K', N'AB Rh+', N'Yok');
GO

-- 2. DOKTORLAR (10 Kayıt)
INSERT INTO dbo.Doktorlar (Ad, Soyad, Unvan, UzmanlikAlani, Telefon) VALUES
(N'Kemal', N'Sunal', N'Prof. Dr.', N'Tıbbi Onkoloji', '05321112233'),
(N'Canan', N'Dağdeviren', N'Doç. Dr.', N'Klinik Farmakoloji', '05332223344'),
(N'Mehmet', N'Öz', N'Prof. Dr.', N'Kardiyoloji', '05343334455'),
(N'Gülse', N'Birsel', N'Uzm. Dr.', N'Göğüs Hastalıkları', '05354445566'),
(N'Aziz', N'Sancar', N'Prof. Dr.', N'Moleküler Biyoloji ve Biyokimya', '05365556677'),
(N'Türkan', N'Saylan', N'Prof. Dr.', N'Dermatoloji ve Enfeksiyon', '05376667788'),
(N'Gazi', N'Yaşargil', N'Prof. Dr.', N'Beyin ve Sinir Cerrahisi', '05387778899'),
(N'Ahmet', N'Rasim', N'Doç. Dr.', N'İç Hastalıkları', '05398889900'),
(N'İlknur', N'Kaya', N'Uzm. Dr.', N'Nöroloji', '05301234567'),
(N'Oğuz', N'Baran', N'Uzm. Dr.', N'Hematoloji', '05319876543');
GO

-- 3. İLAÇLAR (10 Kayıt)
INSERT INTO dbo.Ilaclar (IlacAdi, EtkenMadde, StandartDozMG, MaksimumGuvenliDozMG) VALUES
(N'OncoFree-X', N'Pembrolizumab', 200.00, 400.00),
(N'CardioPulse', N'Metoprolol Süksinat', 50.00, 200.00),
(N'NeuroProtect', N'Riluzol', 50.00, 100.00),
(N'DiabeShield', N'Metformin Hidroklorür', 850.00, 2550.00),
(N'RheumaStop', N'Adalimumab', 40.00, 80.00),
(N'PulmoClear', N'Salmeterol / Flutikazon', 50.00, 100.00),
(N'VasoTens', N'Amlodipin Besilat', 5.00, 10.00),
(N'LeukoTarget', N'İmatinib Mesilat', 400.00, 800.00),
(N'ImmunoMod', N'Takrolimus', 2.00, 5.00),
(N'CephaloZil', N'Sefotaksim Sodyum', 1000.00, 4000.00);
GO

-- 4. KLİNİK DENEYLER (10 Kayıt)
INSERT INTO dbo.KlinikDeneyler (IlacID, SorumluDoktorID, DeneyAdi, Faz, BaslangicTarihi, Durum) VALUES
(1, 1, N'İleri Evre Akciğer Kanserinde Pembrolizumab Etkinliği', N'Faz 2', '2026-01-15', N'Devam Ediyor'),
(2, 3, N'Dirençli Hipertansiyonda Yeni Nesil Salımlı Metoprolol', N'Faz 3', '2025-11-01', N'Devam Ediyor'),
(3, 9, N'Erken Evre ALS Hastalarında Nöroprotektif Riluzol Analizi', N'Faz 1', '2026-03-10', N'Devam Ediyor'),
(4, 8, N'Tip-2 Diyabetik Obez Hastalarda Kombine Metformin Tedavisi', N'Faz 3', '2025-08-20', N'Tamamlandı'),
(5, 2, N'Romatoid Artritte Adalimumab Doz Escalation Protokolü', N'Faz 2', '2026-02-01', N'Devam Ediyor'),
(6, 4, N'Kronik Astım Hastalarında Salmeterol Güvenlik Taraması', N'Faz 3', '2025-12-10', N'Devam Ediyor'),
(7, 3, N'Geriatrik Popülasyonda Amlodipin Hipotansif İzlemi', N'Faz 4', '2025-09-01', N'Tamamlandı'),
(8, 10, N'Kronik Miyeloid Lösemide İmatinib Doz Güvenliği', N'Faz 2', '2026-01-05', N'Devam Ediyor'),
(9, 5, N'Organ Nakli Sonrası Takrolimus Toksisite Eşik Analizi', N'Faz 1', '2026-04-01', N'Devam Ediyor'),
(10, 6, N'Dirençli Bakteriyel Enfeksiyonlarda Yüksek Doz Sefotaksim', N'Faz 2', '2026-02-15', N'Devam Ediyor');
GO

-- 5. HASTA DENEY KAYITLARI (35 Kayıt)
INSERT INTO dbo.HastaDeneyKayitlari (DeneyID, HastaID, BaslangicTarihi, Durum) VALUES
(1, 1, '2026-01-20', N'Aktif'),
(1, 2, '2026-01-22', N'Aktif'),
(1, 3, '2026-01-25', N'Aktif'),
(2, 4, '2025-11-05', N'Aktif'),
(2, 5, '2025-11-10', N'Doz Durduruldu'),
(2, 6, '2025-11-12', N'Aktif'),
(2, 7, '2025-11-15', N'Aktif'),
(3, 8, '2026-03-15', N'Aktif'),
(3, 9, '2026-03-18', N'Doz Durduruldu'),
(3, 10, '2026-03-20', N'Aktif'),
(4, 11, '2025-08-25', N'Tamamlandı'),
(4, 12, '2025-08-26', N'Tamamlandı'),
(4, 13, '2025-08-30', N'Tamamlandı'),
(5, 14, '2026-02-05', N'Aktif'),
(5, 15, '2026-02-07', N'Doz Durduruldu'),
(5, 16, '2026-02-10', N'Aktif'),
(6, 17, '2025-12-15', N'Aktif'),
(6, 18, '2025-12-18', N'Aktif'),
(6, 19, '2025-12-20', N'Doz Durduruldu'),
(7, 20, '2025-09-05', N'Tamamlandı'),
(7, 21, '2025-09-08', N'Tamamlandı'),
(8, 22, '2026-01-10', N'Aktif'),
(8, 23, '2026-01-12', N'Aktif'),
(8, 24, '2026-01-15', N'Doz Durduruldu'),
(9, 25, '2026-04-05', N'Aktif'),
(9, 26, '2026-04-08', N'Doz Durduruldu'),
(10, 27, '2026-02-20', N'Aktif'),
(10, 28, '2026-02-22', N'Aktif'),
(10, 29, '2026-02-25', N'Doz Durduruldu'),
(1, 30, '2026-02-01', N'Aktif'),
(2, 1, '2026-04-10', N'Aktif'),
(3, 2, '2026-04-12', N'Aktif'),
(4, 3, '2025-09-15', N'Tamamlandı'),
(5, 4, '2026-04-15', N'Aktif'),
(6, 5, '2026-04-18', N'Aktif');
GO

-- 6. İLAÇ DOZLARI (40 Kayıt)
INSERT INTO dbo.IlacDozlari (KayitID, VerilenDozMG, VerilmeZamani, UygulayanPersonel) VALUES
(1, 200.00, '2026-02-01 09:30:00', N'Hemşire Selin Ak'),
(1, 200.00, '2026-02-15 09:15:00', N'Hemşire Selin Ak'),
(2, 200.00, '2026-02-02 10:00:00', N'Hemşire Gizem Yurt'),
(3, 450.00, '2026-02-05 11:30:00', N'Hemşire Hakan Bal'),   -- AŞIM: Pembrolizumab maks 400mg
(4, 50.00,  '2025-11-15 08:30:00', N'Hemşire Selin Ak'),
(5, 250.00, '2025-11-20 14:00:00', N'Hemşire Hakan Bal'),   -- AŞIM: Metoprolol maks 200mg
(6, 50.00,  '2025-11-22 09:00:00', N'Hemşire Gizem Yurt'),
(7, 50.00,  '2025-11-25 09:30:00', N'Hemşire Gizem Yurt'),
(8, 50.00,  '2026-03-20 11:00:00', N'Hemşire Selin Ak'),
(9, 130.00, '2026-03-22 10:30:00', N'Hemşire Hakan Bal'),   -- AŞIM: Riluzol maks 100mg
(10, 50.00, '2026-03-25 10:00:00', N'Hemşire Selin Ak'),
(11, 850.00, '2025-09-01 08:00:00', N'Hemşire Gizem Yurt'),
(12, 850.00, '2025-09-01 08:15:00', N'Hemşire Gizem Yurt'),
(13, 2800.00, '2025-09-05 12:00:00', N'Hemşire Hakan Bal'), -- AŞIM: Metformin maks 2550mg
(14, 40.00, '2026-02-10 13:00:00', N'Hemşire Selin Ak'),
(15, 100.00, '2026-02-12 15:30:00', N'Hemşire Hakan Bal'),  -- AŞIM: Adalimumab maks 80mg
(16, 40.00, '2026-02-15 13:30:00', N'Hemşire Gizem Yurt'),
(17, 50.00, '2025-12-20 09:00:00', N'Hemşire Selin Ak'),
(18, 50.00, '2025-12-22 09:30:00', N'Hemşire Selin Ak'),
(19, 125.00, '2025-12-25 10:15:00', N'Hemşire Hakan Bal'),  -- AŞIM: Salmeterol maks 100mg
(20, 5.00,  '2025-09-10 08:30:00', N'Hemşire Gizem Yurt'),
(21, 15.00, '2025-09-12 09:00:00', N'Hemşire Hakan Bal'),   -- AŞIM: Amlodipin maks 10mg
(22, 400.00, '2026-01-18 10:00:00', N'Hemşire Selin Ak'),
(23, 400.00, '2026-01-20 10:30:00', N'Hemşire Gizem Yurt'),
(24, 900.00, '2026-01-22 14:00:00', N'Hemşire Hakan Bal'),  -- AŞIM: İmatinib maks 800mg
(25, 2.00,  '2026-04-10 08:00:00', N'Hemşire Selin Ak'),
(26, 7.50,  '2026-04-12 08:30:00', N'Hemşire Hakan Bal'),   -- AŞIM: Takrolimus maks 5mg
(27, 1000.00, '2026-02-25 11:00:00', N'Hemşire Gizem Yurt'),
(28, 2000.00, '2026-02-27 11:30:00', N'Hemşire Selin Ak'),
(29, 5000.00, '2026-03-01 16:00:00', N'Hemşire Hakan Bal'), -- AŞIM: Sefotaksim maks 4000mg
(30, 200.00, '2026-02-10 10:00:00', N'Hemşire Selin Ak'),
(31, 50.00,  '2026-04-15 09:00:00', N'Hemşire Gizem Yurt'),
(32, 50.00,  '2026-04-16 09:30:00', N'Hemşire Selin Ak'),
(33, 850.00, '2025-09-20 08:30:00', N'Hemşire Gizem Yurt'),
(34, 40.00,  '2026-04-20 14:00:00', N'Hemşire Selin Ak'),
(35, 50.00,  '2026-04-22 09:00:00', N'Hemşire Hakan Bal'),
(1, 200.00,  '2026-03-01 09:30:00', N'Hemşire Selin Ak'),
(2, 420.00,  '2026-03-02 10:15:00', N'Hemşire Hakan Bal'),  -- AŞIM: Pembrolizumab maks 400mg
(4, 50.00,   '2025-12-01 08:30:00', N'Hemşire Selin Ak'),
(6, 220.00,  '2025-12-05 14:00:00', N'Hemşire Hakan Bal');  -- AŞIM: Metoprolol maks 200mg
GO

-- 7. DOZ AŞIMLARI (12 Kayıt)
INSERT INTO dbo.DozAsimlari (DozTakipID, AsimMiktariMG, MudahaleEdildiMi, MudahaleNotu) VALUES
(4, 50.00, 1, N'İnfüzyon hızı kesildi. Antihistaminik ve kortikosteroid tedavisi uygulandı.'),
(6, 50.00, 1, N'Hasta monitörize edildi. IV sıvı desteği ve atropin hazırlandı. Doz hemen kesildi.'),
(10, 30.00, 1, N'Akut bulantı ve baş dönmesi gözlendi. Karaciğer enzimleri takibe alındı.'),
(14, 250.00, 1, N'Laktik asidoz riski nedeniyle hidrasyon tedavisi başlatıldı.'),
(16, 20.00, 1, N'Lokal enjeksiyon reaksiyonu gelişti, topikal tedavi uygulandı.'),
(20, 25.00, 1, N'Taşikardi ve bronkospazm riski gözlendi, oksijen desteği verildi.'),
(22, 5.00, 1, N'Akut hipotansiyon gelişti, hasta Trendelenburg pozisyonuna alındı.'),
(25, 100.00, 1, N'Ciddi miyelosupresyon şüphesiyle kan transfüzyon hazırlığı yapıldı.'),
(27, 2.50, 1, N'Nefrotoksisite riski; serum takrolimus düzeyi saatlik takip ediliyor.'),
(30, 1000.00, 1, N'Böbrek klirensi kontrol edildi, diüretik tedavisi uygulandı.'),
(38, 20.00, 1, N'Hafif ateş yükselmesi izlendi, parasetamol verildi ve gözlem altına alındı.'),
(40, 20.00, 1, N'Bradikardi tablosu gelişti, EKG kontrolü yapıldı.');
GO

-- 8. YAN ETKİLER VE TEPKİLER (18 Kayıt)
INSERT INTO dbo.YanEtkilerVeTepkiler (DozTakipID, Belirti, CiddiyetSeviyesi, DozDurdurulduMu) VALUES
(6, N'Şiddetli Bradikardi ve Senkop (Bayılma)', N'Kritik', 1),
(10, N'Akut Karaciğer Enzim Yüksekliği (ALT/AST)', N'Orta', 1),
(1, N'Hafif Cilt Döküntüsü ve Kaşıntı', N'Hafif', 0),
(5, N'Hafif Baş Ağrısı ve Yorgunluk', N'Hafif', 0),
(4, N'Solunum Güçlüğü ve Anjiyoödem', N'Kritik', 1),
(14, N'Mide Krampları ve Şiddetli Diyare', N'Orta', 0),
(16, N'Enjeksiyon Bölgesinde Yaygın Eritem ve Ağrı', N'Hafif', 0),
(20, N'Titreme ve Çarpıntı', N'Orta', 1),
(22, N'Ortostatik Hipotansiyon ve Soğuk Terleme', N'Kritik', 1),
(25, N'Trombositopeni ve Burun Kanaması', N'Kritik', 1),
(27, N'Ellerde Şiddetli Tremor ve Serum Kreatinin Artışı', N'Kritik', 1),
(30, N'Ciltte Kızarıklık ve İlaca Bağlı Ateş', N'Orta', 1),
(2, N'Eklem Ağrısı (Artralji)', N'Hafif', 0),
(8, N'Kas Seyirmesi ve Yorgunluk', N'Hafif', 0),
(12, N'Hafif Dispepsi (Hazımsızlık)', N'Hafif', 0),
(18, N'Ağız Kuruluğu', N'Hafif', 0),
(28, N'Venöz Tahriş ve Flebit', N'Orta', 0),
(40, N'Halsizlik ve Göğüste Baskı Hissi', N'Orta', 1);
GO

-- Triggerları tekrar etkinleştir
IF OBJECT_ID(N'dbo.trg_IlacDozlari_DozAsimiKontrol', N'TR') IS NOT NULL
    ENABLE TRIGGER dbo.trg_IlacDozlari_DozAsimiKontrol ON dbo.IlacDozlari;
IF OBJECT_ID(N'dbo.trg_YanEtkiler_KritikDurumKontrol', N'TR') IS NOT NULL
    ENABLE TRIGGER dbo.trg_YanEtkiler_KritikDurumKontrol ON dbo.YanEtkilerVeTepkiler;
GO
