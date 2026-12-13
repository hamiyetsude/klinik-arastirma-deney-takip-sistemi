// ============================================================================
// Klinik Araştırma ve Deney Takip Sistemi - Tarayıcı SQLite Şema & Veri Katmanı
// SQL Server (sql/*.sql) dosyalarının birebir SQLite WASM karşılığı
// ============================================================================

window.KlinikSchema = (() => {
  const SCHEMA_SQL = `
PRAGMA foreign_keys = ON;

DROP VIEW IF EXISTS vw_KritikGuvenlikUyarilari;
DROP VIEW IF EXISTS vw_HastaGuvenlikTakibi;
DROP VIEW IF EXISTS vw_KlinikDeneyOzeti;

DROP TRIGGER IF EXISTS trg_YanEtkiler_KritikDurumKontrol_Update;
DROP TRIGGER IF EXISTS trg_YanEtkiler_KritikDurumKontrol_Insert;
DROP TRIGGER IF EXISTS trg_IlacDozlari_DozAsimiKontrol;

DROP TABLE IF EXISTS YanEtkilerVeTepkiler;
DROP TABLE IF EXISTS DozAsimlari;
DROP TABLE IF EXISTS IlacDozlari;
DROP TABLE IF EXISTS HastaDeneyKayitlari;
DROP TABLE IF EXISTS KlinikDeneyler;
DROP TABLE IF EXISTS Ilaclar;
DROP TABLE IF EXISTS Doktorlar;
DROP TABLE IF EXISTS Hastalar;

CREATE TABLE Hastalar (
    HastaID INTEGER PRIMARY KEY,
    Ad TEXT NOT NULL,
    Soyad TEXT NOT NULL,
    Yas INTEGER NOT NULL CHECK (Yas BETWEEN 1 AND 120),
    Kilo REAL NOT NULL CHECK (Kilo > 0),
    Cinsiyet TEXT NOT NULL CHECK (Cinsiyet IN ('E', 'K', 'Diğer')),
    KanGrubu TEXT,
    Alerjiler TEXT DEFAULT 'Yok'
);

CREATE TABLE Doktorlar (
    DoktorID INTEGER PRIMARY KEY,
    Ad TEXT NOT NULL,
    Soyad TEXT NOT NULL,
    Unvan TEXT NOT NULL,
    UzmanlikAlani TEXT NOT NULL,
    Telefon TEXT UNIQUE
);

CREATE TABLE Ilaclar (
    IlacID INTEGER PRIMARY KEY,
    IlacAdi TEXT NOT NULL UNIQUE,
    EtkenMadde TEXT NOT NULL,
    StandartDozMG REAL NOT NULL CHECK (StandartDozMG > 0),
    MaksimumGuvenliDozMG REAL NOT NULL CHECK (MaksimumGuvenliDozMG >= StandartDozMG)
);

CREATE TABLE KlinikDeneyler (
    DeneyID INTEGER PRIMARY KEY,
    IlacID INTEGER NOT NULL,
    SorumluDoktorID INTEGER NOT NULL,
    DeneyAdi TEXT NOT NULL,
    Faz TEXT NOT NULL CHECK (Faz IN ('Faz 1', 'Faz 2', 'Faz 3', 'Faz 4')),
    BaslangicTarihi TEXT NOT NULL,
    Durum TEXT NOT NULL DEFAULT 'Devam Ediyor' CHECK (Durum IN ('Planlandı', 'Devam Ediyor', 'Tamamlandı', 'Durduruldu')),
    FOREIGN KEY (IlacID) REFERENCES Ilaclar(IlacID),
    FOREIGN KEY (SorumluDoktorID) REFERENCES Doktorlar(DoktorID)
);

CREATE TABLE HastaDeneyKayitlari (
    KayitID INTEGER PRIMARY KEY,
    DeneyID INTEGER NOT NULL,
    HastaID INTEGER NOT NULL,
    BaslangicTarihi TEXT NOT NULL,
    Durum TEXT NOT NULL DEFAULT 'Aktif' CHECK (Durum IN ('Aktif', 'Tamamlandı', 'Tamamlandi', 'Doz Durduruldu', 'Ayrıldı')),
    FOREIGN KEY (DeneyID) REFERENCES KlinikDeneyler(DeneyID),
    FOREIGN KEY (HastaID) REFERENCES Hastalar(HastaID),
    UNIQUE (DeneyID, HastaID)
);

CREATE TABLE IlacDozlari (
    DozTakipID INTEGER PRIMARY KEY,
    KayitID INTEGER NOT NULL,
    VerilenDozMG REAL NOT NULL CHECK (VerilenDozMG > 0),
    VerilmeZamani TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    UygulayanPersonel TEXT NOT NULL,
    FOREIGN KEY (KayitID) REFERENCES HastaDeneyKayitlari(KayitID)
);

CREATE TABLE DozAsimlari (
    AsimID INTEGER PRIMARY KEY,
    DozTakipID INTEGER NOT NULL UNIQUE,
    AsimMiktariMG REAL NOT NULL CHECK (AsimMiktariMG > 0),
    TespitTarihi TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    MudahaleEdildiMi INTEGER NOT NULL DEFAULT 0 CHECK (MudahaleEdildiMi IN (0, 1)),
    MudahaleNotu TEXT,
    FOREIGN KEY (DozTakipID) REFERENCES IlacDozlari(DozTakipID)
);

CREATE TABLE YanEtkilerVeTepkiler (
    YanEtkiID INTEGER PRIMARY KEY,
    DozTakipID INTEGER NOT NULL,
    Belirti TEXT NOT NULL,
    CiddiyetSeviyesi TEXT NOT NULL CHECK (CiddiyetSeviyesi IN ('Hafif', 'Orta', 'Kritik')),
    DozDurdurulduMu INTEGER NOT NULL DEFAULT 0 CHECK (DozDurdurulduMu IN (0, 1)),
    RaporTarihi TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
    FOREIGN KEY (DozTakipID) REFERENCES IlacDozlari(DozTakipID)
);

CREATE INDEX IX_KlinikDeneyler_IlacID ON KlinikDeneyler(IlacID);
CREATE INDEX IX_KlinikDeneyler_SorumluDoktorID ON KlinikDeneyler(SorumluDoktorID);
CREATE INDEX IX_HastaDeneyKayitlari_DeneyID ON HastaDeneyKayitlari(DeneyID);
CREATE INDEX IX_HastaDeneyKayitlari_HastaID ON HastaDeneyKayitlari(HastaID);
CREATE INDEX IX_IlacDozlari_KayitID ON IlacDozlari(KayitID);
CREATE INDEX IX_DozAsimlari_DozTakipID ON DozAsimlari(DozTakipID);
CREATE INDEX IX_YanEtkiler_DozTakipID ON YanEtkilerVeTepkiler(DozTakipID);

CREATE VIEW vw_KlinikDeneyOzeti AS
SELECT
    kd.DeneyID,
    kd.DeneyAdi,
    kd.Faz,
    kd.Durum AS DeneyDurumu,
    kd.BaslangicTarihi,
    i.IlacID,
    i.IlacAdi,
    i.EtkenMadde,
    i.StandartDozMG,
    i.MaksimumGuvenliDozMG,
    d.DoktorID,
    (d.Unvan || ' ' || d.Ad || ' ' || d.Soyad) AS SorumluHekim,
    d.UzmanlikAlani,
    COUNT(DISTINCT hdk.KayitID) AS KayitliHastaSayisi
FROM KlinikDeneyler kd
INNER JOIN Ilaclar i ON kd.IlacID = i.IlacID
INNER JOIN Doktorlar d ON kd.SorumluDoktorID = d.DoktorID
LEFT JOIN HastaDeneyKayitlari hdk ON kd.DeneyID = hdk.DeneyID
GROUP BY
    kd.DeneyID, kd.DeneyAdi, kd.Faz, kd.Durum, kd.BaslangicTarihi,
    i.IlacID, i.IlacAdi, i.EtkenMadde, i.StandartDozMG, i.MaksimumGuvenliDozMG,
    d.DoktorID, d.Unvan, d.Ad, d.Soyad, d.UzmanlikAlani;

CREATE VIEW vw_HastaGuvenlikTakibi AS
SELECT
    h.HastaID,
    h.Ad,
    h.Soyad,
    (h.Ad || ' ' || h.Soyad) AS HastaAdSoyad,
    h.Yas,
    h.Kilo,
    h.Cinsiyet,
    h.KanGrubu,
    h.Alerjiler,
    hdk.KayitID,
    kd.DeneyID,
    kd.DeneyAdi,
    i.IlacAdi,
    hdk.Durum AS DeneyKayitDurumu,
    COALESCE((SELECT COUNT(*) FROM IlacDozlari idd WHERE idd.KayitID = hdk.KayitID), 0) AS UygulananDozSayisi,
    COALESCE((SELECT ROUND(SUM(idd.VerilenDozMG), 2) FROM IlacDozlari idd WHERE idd.KayitID = hdk.KayitID), 0) AS ToplamVerilenDozMG,
    COALESCE((SELECT COUNT(*) FROM DozAsimlari da INNER JOIN IlacDozlari idd ON da.DozTakipID = idd.DozTakipID WHERE idd.KayitID = hdk.KayitID), 0) AS DozAsimiSayisi,
    COALESCE((SELECT COUNT(*) FROM YanEtkilerVeTepkiler ye INNER JOIN IlacDozlari idd ON ye.DozTakipID = idd.DozTakipID WHERE idd.KayitID = hdk.KayitID), 0) AS YanEtkiSayisi
FROM Hastalar h
INNER JOIN HastaDeneyKayitlari hdk ON h.HastaID = hdk.HastaID
INNER JOIN KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
INNER JOIN Ilaclar i ON kd.IlacID = i.IlacID;

CREATE VIEW vw_KritikGuvenlikUyarilari AS
SELECT
    'Doz Aşımı' AS UyariTipi,
    da.AsimID AS KayitNo,
    (h.Ad || ' ' || h.Soyad) AS HastaAdSoyad,
    kd.DeneyAdi,
    i.IlacAdi,
    ('Aşım: ' || printf('%.2f', da.AsimMiktariMG) || ' mg') AS Detay,
    CASE WHEN da.MudahaleEdildiMi = 1 THEN 'Müdahale Edildi' ELSE 'Müdahale Bekliyor' END AS DurumBilgisi,
    da.TespitTarihi AS Tarih
FROM DozAsimlari da
INNER JOIN IlacDozlari idd ON da.DozTakipID = idd.DozTakipID
INNER JOIN HastaDeneyKayitlari hdk ON idd.KayitID = hdk.KayitID
INNER JOIN Hastalar h ON hdk.HastaID = h.HastaID
INNER JOIN KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
INNER JOIN Ilaclar i ON kd.IlacID = i.IlacID

UNION ALL

SELECT
    'Yan Etki' AS UyariTipi,
    ye.YanEtkiID AS KayitNo,
    (h.Ad || ' ' || h.Soyad) AS HastaAdSoyad,
    kd.DeneyAdi,
    i.IlacAdi,
    (ye.Belirti || ' (' || ye.CiddiyetSeviyesi || ')') AS Detay,
    CASE WHEN ye.DozDurdurulduMu = 1 THEN 'Doz Durduruldu' ELSE 'Takip Devam Ediyor' END AS DurumBilgisi,
    ye.RaporTarihi AS Tarih
FROM YanEtkilerVeTepkiler ye
INNER JOIN IlacDozlari idd ON ye.DozTakipID = idd.DozTakipID
INNER JOIN HastaDeneyKayitlari hdk ON idd.KayitID = hdk.KayitID
INNER JOIN Hastalar h ON hdk.HastaID = h.HastaID
INNER JOIN KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
INNER JOIN Ilaclar i ON kd.IlacID = i.IlacID;
`;

  const SEED_SQL = `
INSERT INTO Hastalar (Ad, Soyad, Yas, Kilo, Cinsiyet, KanGrubu, Alerjiler) VALUES
('Ahmet', 'Yılmaz', 48, 78.50, 'E', 'A Rh+', 'Penisilin'),
('Ayşe', 'Kaya', 54, 64.20, 'K', '0 Rh+', 'Yok'),
('Mehmet', 'Demir', 62, 85.00, 'E', 'B Rh+', 'Aspirin, Sülfonamid'),
('Fatma', 'Çelik', 41, 58.70, 'K', 'AB Rh-', 'Yok'),
('Mustafa', 'Öztürk', 59, 92.10, 'E', '0 Rh-', 'İyotlu Kontrast Madde'),
('Zeynep', 'Arslan', 36, 55.40, 'K', 'A Rh-', 'Lateks'),
('Emre', 'Koç', 45, 81.30, 'E', 'B Rh-', 'Yok'),
('Elif', 'Şahin', 50, 68.00, 'K', 'A Rh+', 'NSAİİ (Ağrı Kesiciler)'),
('Burak', 'Yıldız', 29, 74.00, 'E', '0 Rh+', 'Yok'),
('Seda', 'Aydın', 43, 61.50, 'K', 'B Rh+', 'Polen, Toz'),
('Murat', 'Güler', 67, 88.20, 'E', 'A Rh+', 'Siprofloksasin'),
('Hülya', 'Aksoy', 38, 59.00, 'K', 'AB Rh+', 'Yok'),
('Serkan', 'Özdemir', 52, 83.40, 'E', '0 Rh+', 'Morfin türevleri'),
('Büşra', 'Polat', 31, 52.80, 'K', 'A Rh-', 'Yok'),
('Deniz', 'Kurt', 47, 76.20, 'E', 'B Rh+', 'Fıstık'),
('Ece', 'Bulut', 55, 69.30, 'K', '0 Rh-', 'Penisilin'),
('Ali', 'Yalçın', 64, 91.00, 'E', 'A Rh+', 'Yok'),
('Merve', 'Kılıç', 33, 56.10, 'K', 'B Rh-', 'Yok'),
('Kemal', 'Aslan', 58, 84.70, 'E', 'AB Rh+', 'ACE İnhibitörleri'),
('Derya', 'Güneş', 46, 63.80, 'K', '0 Rh+', 'Yok'),
('Cem', 'Turan', 39, 79.50, 'E', 'A Rh-', 'Yok'),
('Özlem', 'Erdoğan', 61, 71.20, 'K', 'B Rh+', 'Yok'),
('Hakan', 'Çetin', 53, 86.40, 'E', '0 Rh+', 'Sülfitler'),
('Gamze', 'Bozkurt', 27, 54.00, 'K', 'A Rh+', 'Yok'),
('Tolga', 'Avcı', 49, 82.00, 'E', 'AB Rh-', 'Yok'),
('Sevgi', 'Karaca', 57, 67.50, 'K', '0 Rh-', 'Beta Bloker'),
('Onur', 'Taş', 44, 77.80, 'E', 'B Rh+', 'Yok'),
('Ebru', 'Yavuz', 35, 58.20, 'K', 'A Rh+', 'Yok'),
('Volkan', 'Gök', 63, 89.60, 'E', '0 Rh+', 'Kortizon'),
('Gizem', 'Coşkun', 40, 62.00, 'K', 'AB Rh+', 'Yok');

INSERT INTO Doktorlar (Ad, Soyad, Unvan, UzmanlikAlani, Telefon) VALUES
('Kemal', 'Sunal', 'Prof. Dr.', 'Tıbbi Onkoloji', '05321112233'),
('Canan', 'Dağdeviren', 'Doç. Dr.', 'Klinik Farmakoloji', '05332223344'),
('Mehmet', 'Öz', 'Prof. Dr.', 'Kardiyoloji', '05343334455'),
('Gülse', 'Birsel', 'Uzm. Dr.', 'Göğüs Hastalıkları', '05354445566'),
('Aziz', 'Sancar', 'Prof. Dr.', 'Moleküler Biyoloji ve Biyokimya', '05365556677'),
('Türkan', 'Saylan', 'Prof. Dr.', 'Dermatoloji ve Enfeksiyon', '05376667788'),
('Gazi', 'Yaşargil', 'Prof. Dr.', 'Beyin ve Sinir Cerrahisi', '05387778899'),
('Ahmet', 'Rasim', 'Doç. Dr.', 'İç Hastalıkları', '05398889900'),
('İlknur', 'Kaya', 'Uzm. Dr.', 'Nöroloji', '05301234567'),
('Oğuz', 'Baran', 'Uzm. Dr.', 'Hematoloji', '05319876543');

INSERT INTO Ilaclar (IlacAdi, EtkenMadde, StandartDozMG, MaksimumGuvenliDozMG) VALUES
('OncoFree-X', 'Pembrolizumab', 200.00, 400.00),
('CardioPulse', 'Metoprolol Süksinat', 50.00, 200.00),
('NeuroProtect', 'Riluzol', 50.00, 100.00),
('DiabeShield', 'Metformin Hidroklorür', 850.00, 2550.00),
('RheumaStop', 'Adalimumab', 40.00, 80.00),
('PulmoClear', 'Salmeterol / Flutikazon', 50.00, 100.00),
('VasoTens', 'Amlodipin Besilat', 5.00, 10.00),
('LeukoTarget', 'İmatinib Mesilat', 400.00, 800.00),
('ImmunoMod', 'Takrolimus', 2.00, 5.00),
('CephaloZil', 'Sefotaksim Sodyum', 1000.00, 4000.00);

INSERT INTO KlinikDeneyler (IlacID, SorumluDoktorID, DeneyAdi, Faz, BaslangicTarihi, Durum) VALUES
(1, 1, 'İleri Evre Akciğer Kanserinde Pembrolizumab Etkinliği', 'Faz 2', '2026-01-15', 'Devam Ediyor'),
(2, 3, 'Dirençli Hipertansiyonda Yeni Nesil Salımlı Metoprolol', 'Faz 3', '2025-11-01', 'Devam Ediyor'),
(3, 9, 'Erken Evre ALS Hastalarında Nöroprotektif Riluzol Analizi', 'Faz 1', '2026-03-10', 'Devam Ediyor'),
(4, 8, 'Tip-2 Diyabetik Obez Hastalarda Kombine Metformin Tedavisi', 'Faz 3', '2025-08-20', 'Tamamlandı'),
(5, 2, 'Romatoid Artritte Adalimumab Doz Escalation Protokolü', 'Faz 2', '2026-02-01', 'Devam Ediyor'),
(6, 4, 'Kronik Astım Hastalarında Salmeterol Güvenlik Taraması', 'Faz 3', '2025-12-10', 'Devam Ediyor'),
(7, 3, 'Geriatrik Popülasyonda Amlodipin Hipotansif İzlemi', 'Faz 4', '2025-09-01', 'Tamamlandı'),
(8, 10, 'Kronik Miyeloid Lösemide İmatinib Doz Güvenliği', 'Faz 2', '2026-01-05', 'Devam Ediyor'),
(9, 5, 'Organ Nakli Sonrası Takrolimus Toksisite Eşik Analizi', 'Faz 1', '2026-04-01', 'Devam Ediyor'),
(10, 6, 'Dirençli Bakteriyel Enfeksiyonlarda Yüksek Doz Sefotaksim', 'Faz 2', '2026-02-15', 'Devam Ediyor');

INSERT INTO HastaDeneyKayitlari (DeneyID, HastaID, BaslangicTarihi, Durum) VALUES
(1, 1, '2026-01-20', 'Aktif'),
(1, 2, '2026-01-22', 'Aktif'),
(1, 3, '2026-01-25', 'Aktif'),
(2, 4, '2025-11-05', 'Aktif'),
(2, 5, '2025-11-10', 'Doz Durduruldu'),
(2, 6, '2025-11-12', 'Aktif'),
(2, 7, '2025-11-15', 'Aktif'),
(3, 8, '2026-03-15', 'Aktif'),
(3, 9, '2026-03-18', 'Doz Durduruldu'),
(3, 10, '2026-03-20', 'Aktif'),
(4, 11, '2025-08-25', 'Tamamlandı'),
(4, 12, '2025-08-26', 'Tamamlandı'),
(4, 13, '2025-08-30', 'Tamamlandı'),
(5, 14, '2026-02-05', 'Aktif'),
(5, 15, '2026-02-07', 'Doz Durduruldu'),
(5, 16, '2026-02-10', 'Aktif'),
(6, 17, '2025-12-15', 'Aktif'),
(6, 18, '2025-12-18', 'Aktif'),
(6, 19, '2025-12-20', 'Doz Durduruldu'),
(7, 20, '2025-09-05', 'Tamamlandı'),
(7, 21, '2025-09-08', 'Tamamlandı'),
(8, 22, '2026-01-10', 'Aktif'),
(8, 23, '2026-01-12', 'Aktif'),
(8, 24, '2026-01-15', 'Doz Durduruldu'),
(9, 25, '2026-04-05', 'Aktif'),
(9, 26, '2026-04-08', 'Doz Durduruldu'),
(10, 27, '2026-02-20', 'Aktif'),
(10, 28, '2026-02-22', 'Aktif'),
(10, 29, '2026-02-25', 'Doz Durduruldu'),
(1, 30, '2026-02-01', 'Aktif'),
(2, 1, '2026-04-10', 'Aktif'),
(3, 2, '2026-04-12', 'Aktif'),
(4, 3, '2025-09-15', 'Tamamlandı'),
(5, 4, '2026-04-15', 'Aktif'),
(6, 5, '2026-04-18', 'Aktif');

INSERT INTO IlacDozlari (KayitID, VerilenDozMG, VerilmeZamani, UygulayanPersonel) VALUES
(1, 200.00, '2026-02-01 09:30:00', 'Hemşire Selin Ak'),
(1, 200.00, '2026-02-15 09:15:00', 'Hemşire Selin Ak'),
(2, 200.00, '2026-02-02 10:00:00', 'Hemşire Gizem Yurt'),
(3, 450.00, '2026-02-05 11:30:00', 'Hemşire Hakan Bal'),
(4, 50.00,  '2025-11-15 08:30:00', 'Hemşire Selin Ak'),
(5, 250.00, '2025-11-20 14:00:00', 'Hemşire Hakan Bal'),
(6, 50.00,  '2025-11-22 09:00:00', 'Hemşire Gizem Yurt'),
(7, 50.00,  '2025-11-25 09:30:00', 'Hemşire Gizem Yurt'),
(8, 50.00,  '2026-03-20 11:00:00', 'Hemşire Selin Ak'),
(9, 130.00, '2026-03-22 10:30:00', 'Hemşire Hakan Bal'),
(10, 50.00, '2026-03-25 10:00:00', 'Hemşire Selin Ak'),
(11, 850.00, '2025-09-01 08:00:00', 'Hemşire Gizem Yurt'),
(12, 850.00, '2025-09-01 08:15:00', 'Hemşire Gizem Yurt'),
(13, 2800.00, '2025-09-05 12:00:00', 'Hemşire Hakan Bal'),
(14, 40.00, '2026-02-10 13:00:00', 'Hemşire Selin Ak'),
(15, 100.00, '2026-02-12 15:30:00', 'Hemşire Hakan Bal'),
(16, 40.00, '2026-02-15 13:30:00', 'Hemşire Gizem Yurt'),
(17, 50.00, '2025-12-20 09:00:00', 'Hemşire Selin Ak'),
(18, 50.00, '2025-12-22 09:30:00', 'Hemşire Selin Ak'),
(19, 125.00, '2025-12-25 10:15:00', 'Hemşire Hakan Bal'),
(20, 5.00,  '2025-09-10 08:30:00', 'Hemşire Gizem Yurt'),
(21, 15.00, '2025-09-12 09:00:00', 'Hemşire Hakan Bal'),
(22, 400.00, '2026-01-18 10:00:00', 'Hemşire Selin Ak'),
(23, 400.00, '2026-01-20 10:30:00', 'Hemşire Gizem Yurt'),
(24, 900.00, '2026-01-22 14:00:00', 'Hemşire Hakan Bal'),
(25, 2.00,  '2026-04-10 08:00:00', 'Hemşire Selin Ak'),
(26, 7.50,  '2026-04-12 08:30:00', 'Hemşire Hakan Bal'),
(27, 1000.00, '2026-02-25 11:00:00', 'Hemşire Gizem Yurt'),
(28, 2000.00, '2026-02-27 11:30:00', 'Hemşire Selin Ak'),
(29, 5000.00, '2026-03-01 16:00:00', 'Hemşire Hakan Bal'),
(30, 200.00, '2026-02-10 10:00:00', 'Hemşire Selin Ak'),
(31, 50.00,  '2026-04-15 09:00:00', 'Hemşire Gizem Yurt'),
(32, 50.00,  '2026-04-16 09:30:00', 'Hemşire Selin Ak'),
(33, 850.00, '2025-09-20 08:30:00', 'Hemşire Gizem Yurt'),
(34, 40.00,  '2026-04-20 14:00:00', 'Hemşire Selin Ak'),
(35, 50.00,  '2026-04-22 09:00:00', 'Hemşire Hakan Bal'),
(1, 200.00,  '2026-03-01 09:30:00', 'Hemşire Selin Ak'),
(2, 420.00,  '2026-03-02 10:15:00', 'Hemşire Hakan Bal'),
(4, 50.00,   '2025-12-01 08:30:00', 'Hemşire Selin Ak'),
(6, 220.00,  '2025-12-05 14:00:00', 'Hemşire Hakan Bal');

INSERT INTO DozAsimlari (DozTakipID, AsimMiktariMG, TespitTarihi, MudahaleEdildiMi, MudahaleNotu) VALUES
(4, 50.00, '2026-02-05 11:35:00', 1, 'İnfüzyon hızı kesildi. Antihistaminik ve kortikosteroid tedavisi uygulandı.'),
(6, 50.00, '2025-11-20 14:05:00', 1, 'Hasta monitörize edildi. IV sıvı desteği ve atropin hazırlandı. Doz hemen kesildi.'),
(10, 30.00, '2026-03-22 10:35:00', 1, 'Akut bulantı ve baş dönmesi gözlendi. Karaciğer enzimleri takibe alındı.'),
(14, 250.00, '2025-09-05 12:05:00', 1, 'Laktik asidoz riski nedeniyle hidrasyon tedavisi başlatıldı.'),
(16, 20.00, '2026-02-12 15:35:00', 1, 'Lokal enjeksiyon reaksiyonu gelişti, topikal tedavi uygulandı.'),
(20, 25.00, '2025-12-25 10:20:00', 1, 'Taşikardi ve bronkospazm riski gözlendi, oksijen desteği verildi.'),
(22, 5.00, '2025-09-12 09:05:00', 1, 'Akut hipotansiyon gelişti, hasta Trendelenburg pozisyonuna alındı.'),
(25, 100.00, '2026-01-22 14:05:00', 1, 'Ciddi miyelosupresyon şüphesiyle kan transfüzyon hazırlığı yapıldı.'),
(27, 2.50, '2026-04-12 08:35:00', 1, 'Nefrotoksisite riski; serum takrolimus düzeyi saatlik takip ediliyor.'),
(30, 1000.00, '2026-03-01 16:05:00', 1, 'Böbrek klirensi kontrol edildi, diüretik tedavisi uygulandı.'),
(38, 20.00, '2026-03-02 10:20:00', 1, 'Hafif ateş yükselmesi izlendi, parasetamol verildi ve gözlem altına alındı.'),
(40, 20.00, '2025-12-05 14:05:00', 1, 'Bradikardi tablosu gelişti, EKG kontrolü yapıldı.');

INSERT INTO YanEtkilerVeTepkiler (DozTakipID, Belirti, CiddiyetSeviyesi, DozDurdurulduMu, RaporTarihi) VALUES
(6, 'Şiddetli Bradikardi ve Senkop (Bayılma)', 'Kritik', 1, '2025-11-20 14:15:00'),
(10, 'Akut Karaciğer Enzim Yüksekliği (ALT/AST)', 'Orta', 1, '2026-03-22 11:00:00'),
(1, 'Hafif Cilt Döküntüsü ve Kaşıntı', 'Hafif', 0, '2026-02-01 11:00:00'),
(5, 'Hafif Baş Ağrısı ve Yorgunluk', 'Hafif', 0, '2025-11-15 10:00:00'),
(4, 'Solunum Güçlüğü ve Anjiyoödem', 'Kritik', 1, '2026-02-05 11:45:00'),
(14, 'Mide Krampları ve Şiddetli Diyare', 'Orta', 0, '2025-09-05 13:00:00'),
(16, 'Enjeksiyon Bölgesinde Yaygın Eritem ve Ağrı', 'Hafif', 0, '2026-02-12 16:00:00'),
(20, 'Titreme ve Çarpıntı', 'Orta', 1, '2025-12-25 10:45:00'),
(22, 'Ortostatik Hipotansiyon ve Soğuk Terleme', 'Kritik', 1, '2025-09-12 09:15:00'),
(25, 'Trombositopeni ve Burun Kanaması', 'Kritik', 1, '2026-01-22 14:30:00'),
(27, 'Ellerde Şiddetli Tremor ve Serum Kreatinin Artışı', 'Kritik', 1, '2026-04-12 09:00:00'),
(30, 'Ciltte Kızarıklık ve İlaca Bağlı Ateş', 'Orta', 1, '2026-03-01 16:30:00'),
(2, 'Eklem Ağrısı (Artralji)', 'Hafif', 0, '2026-02-15 12:00:00'),
(8, 'Kas Seyirmesi ve Yorgunluk', 'Hafif', 0, '2025-11-25 11:00:00'),
(12, 'Hafif Dispepsi (Hazımsızlık)', 'Hafif', 0, '2025-09-01 10:00:00'),
(18, 'Ağız Kuruluğu', 'Hafif', 0, '2025-12-20 11:00:00'),
(28, 'Venöz Tahriş ve Flebit', 'Orta', 0, '2026-02-25 13:00:00'),
(40, 'Halsizlik ve Göğüste Baskı Hissi', 'Orta', 1, '2025-12-05 14:20:00');
`;

  // Seed sonrasında oluşturulur (böylece 12 hazır DozAsimlari kaydıyla çakışmaz)
  const TRIGGERS_SQL = `
CREATE TRIGGER trg_IlacDozlari_DozAsimiKontrol
AFTER INSERT ON IlacDozlari
FOR EACH ROW
WHEN NEW.VerilenDozMG > (
    SELECT il.MaksimumGuvenliDozMG
    FROM HastaDeneyKayitlari hdk
    INNER JOIN KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
    INNER JOIN Ilaclar il ON kd.IlacID = il.IlacID
    WHERE hdk.KayitID = NEW.KayitID
)
AND NOT EXISTS (
    SELECT 1 FROM DozAsimlari da WHERE da.DozTakipID = NEW.DozTakipID
)
BEGIN
    INSERT INTO DozAsimlari (DozTakipID, AsimMiktariMG, TespitTarihi, MudahaleEdildiMi, MudahaleNotu)
    SELECT
        NEW.DozTakipID,
        ROUND(NEW.VerilenDozMG - il.MaksimumGuvenliDozMG, 2),
        datetime('now', 'localtime'),
        0,
        'Trigger tarafından otomatik tespit edilen doz aşımı.'
    FROM HastaDeneyKayitlari hdk
    INNER JOIN KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
    INNER JOIN Ilaclar il ON kd.IlacID = il.IlacID
    WHERE hdk.KayitID = NEW.KayitID;
END;

CREATE TRIGGER trg_YanEtkiler_KritikDurumKontrol_Insert
AFTER INSERT ON YanEtkilerVeTepkiler
FOR EACH ROW
WHEN NEW.CiddiyetSeviyesi = 'Kritik'
BEGIN
    UPDATE YanEtkilerVeTepkiler
    SET DozDurdurulduMu = 1
    WHERE YanEtkiID = NEW.YanEtkiID AND DozDurdurulduMu = 0;

    UPDATE HastaDeneyKayitlari
    SET Durum = 'Doz Durduruldu'
    WHERE KayitID = (SELECT KayitID FROM IlacDozlari WHERE DozTakipID = NEW.DozTakipID)
      AND Durum <> 'Doz Durduruldu';
END;

CREATE TRIGGER trg_YanEtkiler_KritikDurumKontrol_Update
AFTER UPDATE ON YanEtkilerVeTepkiler
FOR EACH ROW
WHEN NEW.CiddiyetSeviyesi = 'Kritik'
BEGIN
    UPDATE YanEtkilerVeTepkiler
    SET DozDurdurulduMu = 1
    WHERE YanEtkiID = NEW.YanEtkiID AND DozDurdurulduMu = 0;

    UPDATE HastaDeneyKayitlari
    SET Durum = 'Doz Durduruldu'
    WHERE KayitID = (SELECT KayitID FROM IlacDozlari WHERE DozTakipID = NEW.DozTakipID)
      AND Durum <> 'Doz Durduruldu';
END;
`;

  const PRESET_QUERIES = [
    {
      id: 'q1',
      title: '1. Klinik Deneyler, İlaçlar ve Hekimler (JOIN)',
      category: 'sorgular.sql',
      sql: `SELECT
    kd.DeneyID,
    kd.DeneyAdi,
    kd.Faz,
    kd.Durum AS DeneyDurumu,
    kd.BaslangicTarihi,
    i.IlacAdi,
    i.EtkenMadde,
    i.StandartDozMG,
    i.MaksimumGuvenliDozMG,
    (d.Unvan || ' ' || d.Ad || ' ' || d.Soyad) AS SorumluHekim,
    d.UzmanlikAlani
FROM KlinikDeneyler kd
INNER JOIN Ilaclar i ON kd.IlacID = i.IlacID
INNER JOIN Doktorlar d ON kd.SorumluDoktorID = d.DoktorID
ORDER BY kd.DeneyID;`
    },
    {
      id: 'q2',
      title: '2. Deney Bazında Hasta Durum Dağılımı (GROUP BY + CASE)',
      category: 'sorgular.sql',
      sql: `SELECT
    kd.DeneyAdi,
    kd.Faz,
    COUNT(hdk.KayitID) AS ToplamHastaKaydi,
    SUM(CASE WHEN hdk.Durum = 'Aktif' THEN 1 ELSE 0 END) AS AktifHasta,
    SUM(CASE WHEN hdk.Durum IN ('Tamamlandı', 'Tamamlandi') THEN 1 ELSE 0 END) AS TamamlayanHasta,
    SUM(CASE WHEN hdk.Durum = 'Doz Durduruldu' THEN 1 ELSE 0 END) AS DozuDurdurulanHasta
FROM KlinikDeneyler kd
LEFT JOIN HastaDeneyKayitlari hdk ON kd.DeneyID = hdk.DeneyID
GROUP BY kd.DeneyID, kd.DeneyAdi, kd.Faz
ORDER BY ToplamHastaKaydi DESC;`
    },
    {
      id: 'q3',
      title: '3. Doz Aşımı Kayıtları ve Müdahale Durumu',
      category: 'sorgular.sql',
      sql: `SELECT
    da.AsimID,
    (h.Ad || ' ' || h.Soyad) AS HastaAdSoyad,
    h.Kilo,
    kd.DeneyAdi,
    i.IlacAdi,
    idd.VerilenDozMG,
    i.MaksimumGuvenliDozMG,
    da.AsimMiktariMG,
    CASE WHEN da.MudahaleEdildiMi = 1 THEN 'Evet' ELSE 'Hayır' END AS MudahaleEdildiMi,
    da.MudahaleNotu,
    da.TespitTarihi
FROM DozAsimlari da
INNER JOIN IlacDozlari idd ON da.DozTakipID = idd.DozTakipID
INNER JOIN HastaDeneyKayitlari hdk ON idd.KayitID = hdk.KayitID
INNER JOIN Hastalar h ON hdk.HastaID = h.HastaID
INNER JOIN KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
INNER JOIN Ilaclar i ON kd.IlacID = i.IlacID
ORDER BY da.TespitTarihi DESC;`
    },
    {
      id: 'q4',
      title: '4. Orta ve Kritik Şiddette Yan Etkiler',
      category: 'sorgular.sql',
      sql: `SELECT
    ye.YanEtkiID,
    (h.Ad || ' ' || h.Soyad) AS HastaAdSoyad,
    h.Alerjiler,
    kd.DeneyAdi,
    i.IlacAdi,
    ye.Belirti,
    ye.CiddiyetSeviyesi,
    CASE WHEN ye.DozDurdurulduMu = 1 THEN 'Durduruldu' ELSE 'Devam' END AS DozDurumu,
    ye.RaporTarihi
FROM YanEtkilerVeTepkiler ye
INNER JOIN IlacDozlari idd ON ye.DozTakipID = idd.DozTakipID
INNER JOIN HastaDeneyKayitlari hdk ON idd.KayitID = hdk.KayitID
INNER JOIN Hastalar h ON hdk.HastaID = h.HastaID
INNER JOIN KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
INNER JOIN Ilaclar i ON kd.IlacID = i.IlacID
WHERE ye.CiddiyetSeviyesi IN ('Orta', 'Kritik')
ORDER BY
    CASE ye.CiddiyetSeviyesi WHEN 'Kritik' THEN 1 WHEN 'Orta' THEN 2 ELSE 3 END,
    ye.RaporTarihi DESC;`
    },
    {
      id: 'q5',
      title: '5. Doz Aşımı veya Yan Etki Görülen Hastalar (HAVING)',
      category: 'sorgular.sql',
      sql: `SELECT
    h.HastaID,
    (h.Ad || ' ' || h.Soyad) AS HastaAdSoyad,
    COUNT(DISTINCT da.AsimID) AS AsimSayisi,
    COUNT(DISTINCT ye.YanEtkiID) AS YanEtkiSayisi
FROM Hastalar h
INNER JOIN HastaDeneyKayitlari hdk ON h.HastaID = hdk.HastaID
INNER JOIN IlacDozlari idd ON hdk.KayitID = idd.KayitID
LEFT JOIN DozAsimlari da ON idd.DozTakipID = da.DozTakipID
LEFT JOIN YanEtkilerVeTepkiler ye ON idd.DozTakipID = ye.DozTakipID
GROUP BY h.HastaID, h.Ad, h.Soyad
HAVING COUNT(DISTINCT da.AsimID) > 0 OR COUNT(DISTINCT ye.YanEtkiID) > 0
ORDER BY AsimSayisi DESC, YanEtkiSayisi DESC;`
    },
    {
      id: 'q6',
      title: '6. İlaç Bazlı Doz Aşım Oranı Analizi',
      category: 'sorgular.sql',
      sql: `SELECT
    i.IlacAdi,
    i.EtkenMadde,
    i.StandartDozMG,
    i.MaksimumGuvenliDozMG,
    COUNT(idd.DozTakipID) AS ToplamUygulama,
    COALESCE(MAX(idd.VerilenDozMG), 0) AS EnYuksekVerilenDozMG,
    COUNT(da.AsimID) AS AsimSayisi,
    ROUND(CASE WHEN COUNT(idd.DozTakipID) = 0 THEN 0 ELSE (COUNT(da.AsimID) * 100.0) / COUNT(idd.DozTakipID) END, 2) AS AsimOraniYuzde
FROM Ilaclar i
LEFT JOIN KlinikDeneyler kd ON i.IlacID = kd.IlacID
LEFT JOIN HastaDeneyKayitlari hdk ON kd.DeneyID = hdk.DeneyID
LEFT JOIN IlacDozlari idd ON hdk.KayitID = idd.KayitID
LEFT JOIN DozAsimlari da ON idd.DozTakipID = da.DozTakipID
GROUP BY i.IlacID, i.IlacAdi, i.EtkenMadde, i.StandartDozMG, i.MaksimumGuvenliDozMG
ORDER BY AsimOraniYuzde DESC, ToplamUygulama DESC;`
    },
    {
      id: 'v1',
      title: 'View: vw_KlinikDeneyOzeti',
      category: 'viewlar.sql',
      sql: `SELECT * FROM vw_KlinikDeneyOzeti ORDER BY DeneyID;`
    },
    {
      id: 'v2',
      title: 'View: vw_HastaGuvenlikTakibi',
      category: 'viewlar.sql',
      sql: `SELECT * FROM vw_HastaGuvenlikTakibi ORDER BY DozAsimiSayisi DESC, YanEtkiSayisi DESC;`
    },
    {
      id: 'v3',
      title: 'View: vw_KritikGuvenlikUyarilari',
      category: 'viewlar.sql',
      sql: `SELECT * FROM vw_KritikGuvenlikUyarilari ORDER BY Tarih DESC;`
    },
    {
      id: 'm1',
      title: 'Şema Meta: Tüm Tablo, View ve Trigger Nesneleri',
      category: 'sqlite_master',
      sql: `SELECT type AS NesneTipi, name AS NesneAdi, tbl_name AS BagliTablo
FROM sqlite_master
WHERE type IN ('table', 'view', 'trigger', 'index')
  AND name NOT LIKE 'sqlite_%'
ORDER BY type, name;`
    }
  ];

  const TSQL_REFERENCE = [
    {
      kind: 'View',
      name: 'dbo.vw_KlinikDeneyOzeti',
      desc: 'Klinik deneylerin ilaç, sorumlu hekim ve kayıtlı hasta sayısı özetini döner.'
    },
    {
      kind: 'View',
      name: 'dbo.vw_HastaGuvenlikTakibi',
      desc: 'Hasta bazında uygulanan toplam doz, doz aşımı sayısı ve yan etki sayısını izler.'
    },
    {
      kind: 'View',
      name: 'dbo.vw_KritikGuvenlikUyarilari',
      desc: 'Doz aşımı ve yan etki kayıtlarını UNION ALL ile tek güvenlik akışında birleştirir.'
    },
    {
      kind: 'Function',
      name: 'dbo.fn_HastaToplamAsimSayisi(@HastaID)',
      desc: 'Bir hastanın tüm deneylerdeki toplam doz aşımı sayısını döndüren skaler fonksiyon.'
    },
    {
      kind: 'Function',
      name: 'dbo.fn_AsimMiktariHesapla(@IlacID, @VerilenDozMG)',
      desc: 'Verilen dozun ilacın MaksimumGuvenliDozMG sınırını ne kadar aştığını hesaplar.'
    },
    {
      kind: 'Stored Procedure',
      name: 'dbo.sp_IlacDozKaydiEkle',
      desc: 'Yeni doz kaydı ekler, güvenli sınır aşıldıysa DozAsimlari kaydını ve müdahale notunu yönetir.'
    },
    {
      kind: 'Stored Procedure',
      name: 'dbo.sp_DeneyRaporuGetir',
      desc: 'Belirli veya tüm klinik deneylerin özet güvenlik raporunu getirir.'
    },
    {
      kind: 'Trigger',
      name: 'dbo.trg_IlacDozlari_DozAsimiKontrol',
      desc: 'AFTER INSERT: VerilenDozMG > MaksimumGuvenliDozMG ise otomatik DozAsimlari kaydı üretir.'
    },
    {
      kind: 'Trigger',
      name: 'dbo.trg_YanEtkiler_KritikDurumKontrol',
      desc: 'AFTER INSERT, UPDATE: CiddiyetSeviyesi = Kritik ise DozDurdurulduMu=1 ve kaydı Doz Durduruldu yapar.'
    }
  ];

  const SCHEMA_TABLES = [
    {
      name: 'Hastalar',
      role: 'Gönüllü / Hasta Ana Tablosu',
      columns: [
        { name: 'HastaID', type: 'INT IDENTITY', key: 'PK' },
        { name: 'Ad', type: 'NVARCHAR(50)', key: '' },
        { name: 'Soyad', type: 'NVARCHAR(50)', key: '' },
        { name: 'Yas', type: 'INT CHECK (1..120)', key: 'CHK' },
        { name: 'Kilo', type: 'DECIMAL(5,2) > 0', key: 'CHK' },
        { name: 'Cinsiyet', type: 'NVARCHAR(10)', key: 'CHK' },
        { name: 'KanGrubu', type: 'NVARCHAR(10)', key: '' },
        { name: 'Alerjiler', type: 'NVARCHAR(200)', key: '' }
      ]
    },
    {
      name: 'Doktorlar',
      role: 'Sorumlu Araştırmacı Hekimler',
      columns: [
        { name: 'DoktorID', type: 'INT IDENTITY', key: 'PK' },
        { name: 'Ad', type: 'NVARCHAR(50)', key: '' },
        { name: 'Soyad', type: 'NVARCHAR(50)', key: '' },
        { name: 'Unvan', type: 'NVARCHAR(50)', key: '' },
        { name: 'UzmanlikAlani', type: 'NVARCHAR(100)', key: '' },
        { name: 'Telefon', type: 'VARCHAR(20)', key: 'UQ' }
      ]
    },
    {
      name: 'Ilaclar',
      role: 'Deney İlaçları & Güvenli Doz Sınırları',
      columns: [
        { name: 'IlacID', type: 'INT IDENTITY', key: 'PK' },
        { name: 'IlacAdi', type: 'NVARCHAR(100)', key: 'UQ' },
        { name: 'EtkenMadde', type: 'NVARCHAR(100)', key: '' },
        { name: 'StandartDozMG', type: 'DECIMAL(8,2) > 0', key: 'CHK' },
        { name: 'MaksimumGuvenliDozMG', type: 'DECIMAL(8,2) >= Std', key: 'CHK' }
      ]
    },
    {
      name: 'KlinikDeneyler',
      role: 'Klinik Araştırma Protokolleri',
      columns: [
        { name: 'DeneyID', type: 'INT IDENTITY', key: 'PK' },
        { name: 'IlacID', type: 'INT -> Ilaclar', key: 'FK' },
        { name: 'SorumluDoktorID', type: 'INT -> Doktorlar', key: 'FK' },
        { name: 'DeneyAdi', type: 'NVARCHAR(150)', key: '' },
        { name: 'Faz', type: 'Faz 1..Faz 4', key: 'CHK' },
        { name: 'BaslangicTarihi', type: 'DATE', key: '' },
        { name: 'Durum', type: 'NVARCHAR(30)', key: 'CHK' }
      ]
    },
    {
      name: 'HastaDeneyKayitlari',
      role: 'Hasta - Deney Eşleştirme (Katılım)',
      columns: [
        { name: 'KayitID', type: 'INT IDENTITY', key: 'PK' },
        { name: 'DeneyID', type: 'INT -> KlinikDeneyler', key: 'FK,UQ' },
        { name: 'HastaID', type: 'INT -> Hastalar', key: 'FK,UQ' },
        { name: 'BaslangicTarihi', type: 'DATE', key: '' },
        { name: 'Durum', type: 'Aktif / Tamamlandı / Doz Durduruldu', key: 'CHK' }
      ]
    },
    {
      name: 'IlacDozlari',
      role: 'Uygulanan Fiili Doz Kayıtları',
      columns: [
        { name: 'DozTakipID', type: 'INT IDENTITY', key: 'PK' },
        { name: 'KayitID', type: 'INT -> HastaDeneyKayitlari', key: 'FK' },
        { name: 'VerilenDozMG', type: 'DECIMAL(8,2) > 0', key: 'CHK' },
        { name: 'VerilmeZamani', type: 'DATETIME', key: '' },
        { name: 'UygulayanPersonel', type: 'NVARCHAR(100)', key: '' }
      ]
    },
    {
      name: 'DozAsimlari',
      role: 'Otomatik Doz Aşımı & Müdahale Takibi',
      columns: [
        { name: 'AsimID', type: 'INT IDENTITY', key: 'PK' },
        { name: 'DozTakipID', type: 'INT -> IlacDozlari', key: 'FK,UQ' },
        { name: 'AsimMiktariMG', type: 'DECIMAL(8,2) > 0', key: 'CHK' },
        { name: 'TespitTarihi', type: 'DATETIME', key: '' },
        { name: 'MudahaleEdildiMi', type: 'BIT (0/1)', key: '' },
        { name: 'MudahaleNotu', type: 'NVARCHAR(MAX)', key: '' }
      ]
    },
    {
      name: 'YanEtkilerVeTepkiler',
      role: 'Farmakovijilans Yan Etki Kayıtları',
      columns: [
        { name: 'YanEtkiID', type: 'INT IDENTITY', key: 'PK' },
        { name: 'DozTakipID', type: 'INT -> IlacDozlari', key: 'FK' },
        { name: 'Belirti', type: 'NVARCHAR(150)', key: '' },
        { name: 'CiddiyetSeviyesi', type: 'Hafif / Orta / Kritik', key: 'CHK' },
        { name: 'DozDurdurulduMu', type: 'BIT (0/1)', key: '' },
        { name: 'RaporTarihi', type: 'DATETIME', key: '' }
      ]
    }
  ];

  return {
    SCHEMA_SQL,
    SEED_SQL,
    TRIGGERS_SQL,
    PRESET_QUERIES,
    TSQL_REFERENCE,
    SCHEMA_TABLES
  };
})();
