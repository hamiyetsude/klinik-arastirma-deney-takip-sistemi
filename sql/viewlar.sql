-- ============================================================================
-- Dosya: sql/viewlar.sql
-- Proje: Klinik Araştırma ve Deney Takip Sistemi
-- Açıklama: Özet ve güvenlik takip görünümleri (View'lar)
-- ============================================================================

USE KlinikArastirmaDB;
GO

-- 1. Klinik deneylerin ilaç, sorumlu hekim ve kayıtlı hasta özeti
CREATE OR ALTER VIEW dbo.vw_KlinikDeneyOzeti
AS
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
    (d.Unvan + N' ' + d.Ad + N' ' + d.Soyad) AS SorumluHekim,
    d.UzmanlikAlani,
    COUNT(DISTINCT hdk.KayitID) AS KayitliHastaSayisi
FROM dbo.KlinikDeneyler kd
INNER JOIN dbo.Ilaclar i ON kd.IlacID = i.IlacID
INNER JOIN dbo.Doktorlar d ON kd.SorumluDoktorID = d.DoktorID
LEFT JOIN dbo.HastaDeneyKayitlari hdk ON kd.DeneyID = hdk.DeneyID
GROUP BY
    kd.DeneyID,
    kd.DeneyAdi,
    kd.Faz,
    kd.Durum,
    kd.BaslangicTarihi,
    i.IlacID,
    i.IlacAdi,
    i.EtkenMadde,
    i.StandartDozMG,
    i.MaksimumGuvenliDozMG,
    d.DoktorID,
    d.Unvan,
    d.Ad,
    d.Soyad,
    d.UzmanlikAlani;
GO

-- 2. Hasta bazında doz aşımı ve yan etki takip görünümü (cartesian fan-out korumalı)
CREATE OR ALTER VIEW dbo.vw_HastaGuvenlikTakibi
AS
SELECT
    h.HastaID,
    h.Ad,
    h.Soyad,
    (h.Ad + N' ' + h.Soyad) AS HastaAdSoyad,
    h.Yas,
    h.Kilo,
    h.Cinsiyet,
    h.KanGrubu,
    h.Alerjiler,
    kd.DeneyAdi,
    i.IlacAdi,
    hdk.Durum AS DeneyKayitDurumu,
    COALESCE(doz_ozet.UygulananDozSayisi, 0) AS UygulananDozSayisi,
    COALESCE(doz_ozet.ToplamVerilenDozMG, 0) AS ToplamVerilenDozMG,
    COALESCE(doz_ozet.DozAsimiSayisi, 0) AS DozAsimiSayisi,
    COALESCE(doz_ozet.YanEtkiSayisi, 0) AS YanEtkiSayisi
FROM dbo.Hastalar h
INNER JOIN dbo.HastaDeneyKayitlari hdk ON h.HastaID = hdk.HastaID
INNER JOIN dbo.KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
INNER JOIN dbo.Ilaclar i ON kd.IlacID = i.IlacID
OUTER APPLY (
    SELECT
        COUNT(DISTINCT idd.DozTakipID) AS UygulananDozSayisi,
        SUM(idd.VerilenDozMG) AS ToplamVerilenDozMG,
        (
            SELECT COUNT(*)
            FROM dbo.DozAsimlari da
            INNER JOIN dbo.IlacDozlari idd2 ON da.DozTakipID = idd2.DozTakipID
            WHERE idd2.KayitID = hdk.KayitID
        ) AS DozAsimiSayisi,
        (
            SELECT COUNT(*)
            FROM dbo.YanEtkilerVeTepkiler ye
            INNER JOIN dbo.IlacDozlari idd3 ON ye.DozTakipID = idd3.DozTakipID
            WHERE idd3.KayitID = hdk.KayitID
        ) AS YanEtkiSayisi
    FROM dbo.IlacDozlari idd
    WHERE idd.KayitID = hdk.KayitID
) doz_ozet;
GO

-- 3. Müdahale bekleyen doz aşımları ve yan etkiler
CREATE OR ALTER VIEW dbo.vw_KritikGuvenlikUyarilari
AS
SELECT
    N'Doz Aşımı' AS UyariTipi,
    da.AsimID AS KayitNo,
    (h.Ad + N' ' + h.Soyad) AS HastaAdSoyad,
    kd.DeneyAdi,
    i.IlacAdi,
    (N'Aşım: ' + CAST(da.AsimMiktariMG AS NVARCHAR(20)) + N' mg') AS Detay,
    CASE WHEN da.MudahaleEdildiMi = 1 THEN N'Müdahale Edildi' ELSE N'Müdahale Bekliyor' END AS DurumBilgisi,
    da.TespitTarihi AS Tarih
FROM dbo.DozAsimlari da
INNER JOIN dbo.IlacDozlari idd ON da.DozTakipID = idd.DozTakipID
INNER JOIN dbo.HastaDeneyKayitlari hdk ON idd.KayitID = hdk.KayitID
INNER JOIN dbo.Hastalar h ON hdk.HastaID = h.HastaID
INNER JOIN dbo.KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
INNER JOIN dbo.Ilaclar i ON kd.IlacID = i.IlacID

UNION ALL

SELECT
    N'Yan Etki' AS UyariTipi,
    ye.YanEtkiID AS KayitNo,
    (h.Ad + N' ' + h.Soyad) AS HastaAdSoyad,
    kd.DeneyAdi,
    i.IlacAdi,
    (ye.Belirti + N' (' + ye.CiddiyetSeviyesi + N')') AS Detay,
    CASE WHEN ye.DozDurdurulduMu = 1 THEN N'Doz Durduruldu' ELSE N'Takip Devam Ediyor' END AS DurumBilgisi,
    ye.RaporTarihi AS Tarih
FROM dbo.YanEtkilerVeTepkiler ye
INNER JOIN dbo.IlacDozlari idd ON ye.DozTakipID = idd.DozTakipID
INNER JOIN dbo.HastaDeneyKayitlari hdk ON idd.KayitID = hdk.KayitID
INNER JOIN dbo.Hastalar h ON hdk.HastaID = h.HastaID
INNER JOIN dbo.KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
INNER JOIN dbo.Ilaclar i ON kd.IlacID = i.IlacID;
GO
