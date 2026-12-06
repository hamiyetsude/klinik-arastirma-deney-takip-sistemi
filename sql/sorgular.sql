-- ============================================================================
-- Dosya: 03_sorgular.sql
-- Proje: Klinik Arastirma ve Deney Takip Sistemi
-- ============================================================================

USE KlinikArastirmaDB;
GO

-- 1. Klinik deneyler, ilaclar ve sorumlu hekimler
SELECT
    kd.DeneyID,
    kd.DeneyAdi,
    kd.Faz,
    kd.Durum AS DeneyDurumu,
    kd.BaslangicTarihi,
    i.IlacAdi,
    i.EtkenMadde,
    i.StandartDozMG,
    i.MaksimumGuvenliDozMG,
    (d.Unvan + N' ' + d.Ad + N' ' + d.Soyad) AS SorumluHekim,
    d.UzmanlikAlani
FROM KlinikDeneyler kd
INNER JOIN Ilaclar i ON kd.IlacID = i.IlacID
INNER JOIN Doktorlar d ON kd.SorumluDoktorID = d.DoktorID
ORDER BY kd.DeneyID;
GO

-- 2. Deney bazinda kayitli hasta sayisi ve durum dagilimi
SELECT
    kd.DeneyAdi,
    kd.Faz,
    COUNT(hdk.KayitID) AS ToplamHastaKaydi,
    SUM(CASE WHEN hdk.Durum = N'Aktif' THEN 1 ELSE 0 END) AS AktifHasta,
    SUM(CASE WHEN hdk.Durum = N'Tamamlandi' THEN 1 ELSE 0 END) AS TamamlayanHasta,
    SUM(CASE WHEN hdk.Durum = N'Doz Durduruldu' THEN 1 ELSE 0 END) AS DozuDurdurulanHasta
FROM KlinikDeneyler kd
LEFT JOIN HastaDeneyKayitlari hdk ON kd.DeneyID = hdk.DeneyID
GROUP BY kd.DeneyID, kd.DeneyAdi, kd.Faz
ORDER BY ToplamHastaKaydi DESC;
GO

-- 3. Doz asimi kayitlari ve mudahale durumlari
SELECT
    da.AsimID,
    (h.Ad + N' ' + h.Soyad) AS HastaAdSoyad,
    h.Kilo,
    kd.DeneyAdi,
    i.IlacAdi,
    idd.VerilenDozMG,
    i.MaksimumGuvenliDozMG,
    da.AsimMiktariMG,
    da.MudahaleEdildiMi,
    da.MudahaleNotu,
    da.TespitTarihi
FROM DozAsimlari da
INNER JOIN IlacDozlari idd ON da.DozTakipID = idd.DozTakipID
INNER JOIN HastaDeneyKayitlari hdk ON idd.KayitID = hdk.KayitID
INNER JOIN Hastalar h ON hdk.HastaID = h.HastaID
INNER JOIN KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
INNER JOIN Ilaclar i ON kd.IlacID = i.IlacID
ORDER BY da.TespitTarihi DESC;
GO

-- 4. Orta ve kritik siddette yan etki bildirimleri
SELECT
    ye.YanEtkiID,
    (h.Ad + N' ' + h.Soyad) AS HastaAdSoyad,
    h.Alerjiler,
    kd.DeneyAdi,
    i.IlacAdi,
    ye.Belirti,
    ye.CiddiyetSeviyesi,
    ye.DozDurdurulduMu,
    ye.RaporTarihi
FROM YanEtkilerVeTepkiler ye
INNER JOIN IlacDozlari idd ON ye.DozTakipID = idd.DozTakipID
INNER JOIN HastaDeneyKayitlari hdk ON idd.KayitID = hdk.KayitID
INNER JOIN Hastalar h ON hdk.HastaID = h.HastaID
INNER JOIN KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
INNER JOIN Ilaclar i ON kd.IlacID = i.IlacID
WHERE ye.CiddiyetSeviyesi IN (N'Orta', N'Kritik')
ORDER BY
    CASE ye.CiddiyetSeviyesi
        WHEN N'Kritik' THEN 1
        WHEN N'Orta' THEN 2
        ELSE 3
    END,
    ye.RaporTarihi DESC;
GO

-- 5. Doz asimi veya yan etki gorulen hastalar (HAVING ile filtreleme)
SELECT
    h.HastaID,
    (h.Ad + N' ' + h.Soyad) AS HastaAdSoyad,
    COUNT(DISTINCT da.AsimID) AS AsimSayisi,
    COUNT(DISTINCT ye.YanEtkiID) AS YanEtkiSayisi
FROM Hastalar h
INNER JOIN HastaDeneyKayitlari hdk ON h.HastaID = hdk.HastaID
INNER JOIN IlacDozlari idd ON hdk.KayitID = idd.KayitID
LEFT JOIN DozAsimlari da ON idd.DozTakipID = da.DozTakipID
LEFT JOIN YanEtkilerVeTepkiler ye ON idd.DozTakipID = ye.DozTakipID
GROUP BY h.HastaID, h.Ad, h.Soyad
HAVING COUNT(DISTINCT da.AsimID) > 0 OR COUNT(DISTINCT ye.YanEtkiID) > 0
ORDER BY AsimSayisi DESC, YanEtkiSayisi DESC;
GO