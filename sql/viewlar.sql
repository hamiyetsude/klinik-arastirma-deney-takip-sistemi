-- ============================================================================
-- Dosya: 04_viewlar.sql
-- Proje: Klinik Arastirma ve Deney Takip Sistemi
-- ============================================================================

USE KlinikArastirmaDB;
GO

-- 1. Klinik deneylerin ilac, sorumlu hekim ve kayitli hasta ozeti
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

-- 2. Hasta bazinda doz asimi ve yan etki takip gorunumu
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
    COUNT(idd.DozTakipID) AS UygulananDozSayisi,
    COALESCE(SUM(idd.VerilenDozMG), 0) AS ToplamVerilenDozMG,
    COUNT(da.AsimID) AS DozAsimiSayisi,
    COUNT(ye.YanEtkiID) AS YanEtkiSayisi
FROM dbo.Hastalar h
INNER JOIN dbo.HastaDeneyKayitlari hdk ON h.HastaID = hdk.HastaID
INNER JOIN dbo.KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
INNER JOIN dbo.Ilaclar i ON kd.IlacID = i.IlacID
LEFT JOIN dbo.IlacDozlari idd ON hdk.KayitID = idd.KayitID
LEFT JOIN dbo.DozAsimlari da ON idd.DozTakipID = da.DozTakipID
LEFT JOIN dbo.YanEtkilerVeTepkiler ye ON idd.DozTakipID = ye.DozTakipID
GROUP BY
    h.HastaID,
    h.Ad,
    h.Soyad,
    h.Yas,
    h.Kilo,
    h.Cinsiyet,
    h.KanGrubu,
    h.Alerjiler,
    kd.DeneyAdi,
    i.IlacAdi,
    hdk.Durum;
GO

-- 3. Mudahale bekleyen doz asimlari ve kritik yan etkiler
CREATE OR ALTER VIEW dbo.vw_KritikGuvenlikUyarilari
AS
SELECT
    N'Doz Asimi' AS UyariTipi,
    da.AsimID AS KayitNo,
    (h.Ad + N' ' + h.Soyad) AS HastaAdSoyad,
    kd.DeneyAdi,
    i.IlacAdi,
    (N'Asim: ' + CAST(da.AsimMiktariMG AS NVARCHAR(20)) + N' mg') AS Detay,
    CASE WHEN da.MudahaleEdildiMi = 1 THEN N'Mudahale Edildi' ELSE N'Mudahale Bekliyor' END AS DurumBilgisi,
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