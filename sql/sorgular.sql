-- ============================================================================
-- Dosya: sql/sorgular.sql
-- Proje: Klinik Araştırma ve Deney Takip Sistemi
-- Açıklama: JOIN, GROUP BY, HAVING ve CASE içeren raporlama ve analiz sorguları
-- ============================================================================

USE KlinikArastirmaDB;
GO

-- 1. Klinik deneyler, ilaçlar ve sorumlu hekimler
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
FROM dbo.KlinikDeneyler kd
INNER JOIN dbo.Ilaclar i ON kd.IlacID = i.IlacID
INNER JOIN dbo.Doktorlar d ON kd.SorumluDoktorID = d.DoktorID
ORDER BY kd.DeneyID;
GO

-- 2. Deney bazında kayıtlı hasta sayısı ve durum dağılımı
SELECT
    kd.DeneyAdi,
    kd.Faz,
    COUNT(hdk.KayitID) AS ToplamHastaKaydi,
    SUM(CASE WHEN hdk.Durum = N'Aktif' THEN 1 ELSE 0 END) AS AktifHasta,
    SUM(CASE WHEN hdk.Durum IN (N'Tamamlandı', N'Tamamlandi') THEN 1 ELSE 0 END) AS TamamlayanHasta,
    SUM(CASE WHEN hdk.Durum = N'Doz Durduruldu' THEN 1 ELSE 0 END) AS DozuDurdurulanHasta
FROM dbo.KlinikDeneyler kd
LEFT JOIN dbo.HastaDeneyKayitlari hdk ON kd.DeneyID = hdk.DeneyID
GROUP BY kd.DeneyID, kd.DeneyAdi, kd.Faz
ORDER BY ToplamHastaKaydi DESC;
GO

-- 3. Doz aşımı kayıtları ve müdahale durumları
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
FROM dbo.DozAsimlari da
INNER JOIN dbo.IlacDozlari idd ON da.DozTakipID = idd.DozTakipID
INNER JOIN dbo.HastaDeneyKayitlari hdk ON idd.KayitID = hdk.KayitID
INNER JOIN dbo.Hastalar h ON hdk.HastaID = h.HastaID
INNER JOIN dbo.KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
INNER JOIN dbo.Ilaclar i ON kd.IlacID = i.IlacID
ORDER BY da.TespitTarihi DESC;
GO

-- 4. Orta ve kritik şiddette yan etki bildirimleri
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
FROM dbo.YanEtkilerVeTepkiler ye
INNER JOIN dbo.IlacDozlari idd ON ye.DozTakipID = idd.DozTakipID
INNER JOIN dbo.HastaDeneyKayitlari hdk ON idd.KayitID = hdk.KayitID
INNER JOIN dbo.Hastalar h ON hdk.HastaID = h.HastaID
INNER JOIN dbo.KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
INNER JOIN dbo.Ilaclar i ON kd.IlacID = i.IlacID
WHERE ye.CiddiyetSeviyesi IN (N'Orta', N'Kritik')
ORDER BY
    CASE ye.CiddiyetSeviyesi
        WHEN N'Kritik' THEN 1
        WHEN N'Orta' THEN 2
        ELSE 3
    END,
    ye.RaporTarihi DESC;
GO

-- 5. Doz aşımı veya yan etki görülen hastalar (HAVING ile filtreleme)
SELECT
    h.HastaID,
    (h.Ad + N' ' + h.Soyad) AS HastaAdSoyad,
    COUNT(DISTINCT da.AsimID) AS AsimSayisi,
    COUNT(DISTINCT ye.YanEtkiID) AS YanEtkiSayisi
FROM dbo.Hastalar h
INNER JOIN dbo.HastaDeneyKayitlari hdk ON h.HastaID = hdk.HastaID
INNER JOIN dbo.IlacDozlari idd ON hdk.KayitID = idd.KayitID
LEFT JOIN dbo.DozAsimlari da ON idd.DozTakipID = da.DozTakipID
LEFT JOIN dbo.YanEtkilerVeTepkiler ye ON idd.DozTakipID = ye.DozTakipID
GROUP BY h.HastaID, h.Ad, h.Soyad
HAVING COUNT(DISTINCT da.AsimID) > 0 OR COUNT(DISTINCT ye.YanEtkiID) > 0
ORDER BY AsimSayisi DESC, YanEtkiSayisi DESC;
GO

-- 6. İlaç bazlı uygulanan doz sayısı, maksimum verilen doz ve aşım oranı
SELECT
    i.IlacID,
    i.IlacAdi,
    i.EtkenMadde,
    i.StandartDozMG,
    i.MaksimumGuvenliDozMG,
    COUNT(idd.DozTakipID) AS ToplamUygulama,
    COALESCE(MAX(idd.VerilenDozMG), 0) AS EnYuksekVerilenDozMG,
    COUNT(da.AsimID) AS AsimSayisi,
    CAST(
        CASE WHEN COUNT(idd.DozTakipID) = 0 THEN 0
             ELSE (COUNT(da.AsimID) * 100.0) / COUNT(idd.DozTakipID)
        END AS DECIMAL(5,2)
    ) AS AsimOraniYuzde
FROM dbo.Ilaclar i
LEFT JOIN dbo.KlinikDeneyler kd ON i.IlacID = kd.IlacID
LEFT JOIN dbo.HastaDeneyKayitlari hdk ON kd.DeneyID = hdk.DeneyID
LEFT JOIN dbo.IlacDozlari idd ON hdk.KayitID = idd.KayitID
LEFT JOIN dbo.DozAsimlari da ON idd.DozTakipID = da.DozTakipID
GROUP BY i.IlacID, i.IlacAdi, i.EtkenMadde, i.StandartDozMG, i.MaksimumGuvenliDozMG
ORDER BY AsimOraniYuzde DESC, ToplamUygulama DESC;
GO

-- 7. Sorumlu hekim bazlı yürütülen deney ve güvenlik özeti
SELECT
    d.DoktorID,
    (d.Unvan + N' ' + d.Ad + N' ' + d.Soyad) AS Hekim,
    d.UzmanlikAlani,
    COUNT(DISTINCT kd.DeneyID) AS DeneySayisi,
    COUNT(DISTINCT hdk.KayitID) AS ToplamHastaKaydi,
    COUNT(DISTINCT da.AsimID) AS ToplamAsim,
    SUM(CASE WHEN ye.CiddiyetSeviyesi = N'Kritik' THEN 1 ELSE 0 END) AS KritikYanEtkiSayisi
FROM dbo.Doktorlar d
LEFT JOIN dbo.KlinikDeneyler kd ON d.DoktorID = kd.SorumluDoktorID
LEFT JOIN dbo.HastaDeneyKayitlari hdk ON kd.DeneyID = hdk.DeneyID
LEFT JOIN dbo.IlacDozlari idd ON hdk.KayitID = idd.KayitID
LEFT JOIN dbo.DozAsimlari da ON idd.DozTakipID = da.DozTakipID
LEFT JOIN dbo.YanEtkilerVeTepkiler ye ON idd.DozTakipID = ye.DozTakipID
GROUP BY d.DoktorID, d.Unvan, d.Ad, d.Soyad, d.UzmanlikAlani
ORDER BY DeneySayisi DESC, ToplamHastaKaydi DESC;
GO
