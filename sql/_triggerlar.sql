-- ============================================================================
-- Dosya: 06_triggerlar.sql
-- Proje: Klinik Arastirma ve Deney Takip Sistemi
-- ============================================================================

USE KlinikArastirmaDB;
GO

-- 1. IlacDozlari tablosuna veri eklendiginde maksimum guvenli doz asilirsa
--    DozAsimlari tablosuna otomatik kayit ekler (henuz kayit olusturulmadiysa)
CREATE OR ALTER TRIGGER dbo.trg_IlacDozlari_DozAsimiKontrol
ON dbo.IlacDozlari
AFTER INSERT
AS
BEGIN
    SET NOCOUNT ON;

    INSERT INTO dbo.DozAsimlari (DozTakipID, AsimMiktariMG, TespitTarihi, MudahaleEdildiMi, MudahaleNotu)
    SELECT
        i_ins.DozTakipID,
        (i_ins.VerilenDozMG - il.MaksimumGuvenliDozMG) AS AsimMiktariMG,
        SYSDATETIME(),
        0,
        N'Trigger tarafindan otomatik tespit edilen doz asimi.'
    FROM inserted i_ins
    INNER JOIN dbo.HastaDeneyKayitlari hdk ON i_ins.KayitID = hdk.KayitID
    INNER JOIN dbo.KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
    INNER JOIN dbo.Ilaclar il ON kd.IlacID = il.IlacID
    WHERE i_ins.VerilenDozMG > il.MaksimumGuvenliDozMG
      AND NOT EXISTS (
          SELECT 1
          FROM dbo.DozAsimlari da
          WHERE da.DozTakipID = i_ins.DozTakipID
      );
END;
GO

-- 2. YanEtkilerVeTepkiler tablosunda 'Kritik' ciddiyette kayit girildiginde
--    DozDurdurulduMu alanini 1 yapar ve ilgili hastanin deney kaydini 'Doz Durduruldu' olarak gunceller
CREATE OR ALTER TRIGGER dbo.trg_YanEtkiler_KritikDurumKontrol
ON dbo.YanEtkilerVeTepkiler
AFTER INSERT, UPDATE
AS
BEGIN
    SET NOCOUNT ON;

    UPDATE ye
    SET ye.DozDurdurulduMu = 1
    FROM dbo.YanEtkilerVeTepkiler ye
    INNER JOIN inserted ins ON ye.YanEtkiID = ins.YanEtkiID
    WHERE ins.CiddiyetSeviyesi = N'Kritik'
      AND ye.DozDurdurulduMu = 0;

    UPDATE hdk
    SET hdk.Durum = N'Doz Durduruldu'
    FROM dbo.HastaDeneyKayitlari hdk
    INNER JOIN dbo.IlacDozlari idd ON hdk.KayitID = idd.KayitID
    INNER JOIN inserted ins ON idd.DozTakipID = ins.DozTakipID
    WHERE ins.CiddiyetSeviyesi = N'Kritik'
      AND hdk.Durum <> N'Doz Durduruldu';
END;
GO