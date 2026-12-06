-- ============================================================================
-- Dosya: 05_fonksiyonlar_ve_procedureler.sql
-- Proje: Klinik Arastirma ve Deney Takip Sistemi
-- ============================================================================

USE KlinikArastirmaDB;
GO

-- 1. Skaler Fonksiyon: Hastanin toplam doz asimi sayisini dondurur
CREATE OR ALTER FUNCTION dbo.fn_HastaToplamAsimSayisi
(
    @HastaID INT
)
RETURNS INT
AS
BEGIN
    DECLARE @AsimSayisi INT;

    SELECT @AsimSayisi = COUNT(da.AsimID)
    FROM dbo.DozAsimlari da
    INNER JOIN dbo.IlacDozlari idd ON da.DozTakipID = idd.DozTakipID
    INNER JOIN dbo.HastaDeneyKayitlari hdk ON idd.KayitID = hdk.KayitID
    WHERE hdk.HastaID = @HastaID;

    RETURN ISNULL(@AsimSayisi, 0);
END;
GO

-- 2. Skaler Fonksiyon: Belirli bir ilac icin guvenli doz asim miktarini hesaplar
CREATE OR ALTER FUNCTION dbo.fn_AsimMiktariHesapla
(
    @IlacID INT,
    @VerilenDozMG DECIMAL(8,2)
)
RETURNS DECIMAL(8,2)
AS
BEGIN
    DECLARE @MaxDoz DECIMAL(8,2);

    SELECT @MaxDoz = MaksimumGuvenliDozMG
    FROM dbo.Ilaclar
    WHERE IlacID = @IlacID;

    IF @MaxDoz IS NULL OR @VerilenDozMG <= @MaxDoz
        RETURN 0.00;

    RETURN @VerilenDozMG - @MaxDoz;
END;
GO

-- 3. Stored Procedure: Yeni ilac dozu ekler ve guvenli sinir asilirsa DozAsimlari tablosuna kaydeder
CREATE OR ALTER PROCEDURE dbo.sp_IlacDozKaydiEkle
    @KayitID INT,
    @VerilenDozMG DECIMAL(8,2),
    @UygulayanPersonel NVARCHAR(100),
    @MudahaleNotu NVARCHAR(MAX) = NULL
AS
BEGIN
    SET NOCOUNT ON;

    DECLARE @IlacID INT;
    DECLARE @MaxDoz DECIMAL(8,2);
    DECLARE @AsimMiktari DECIMAL(8,2);
    DECLARE @YeniDozTakipID INT;

    SELECT
        @IlacID = kd.IlacID,
        @MaxDoz = i.MaksimumGuvenliDozMG
    FROM dbo.HastaDeneyKayitlari hdk
    INNER JOIN dbo.KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
    INNER JOIN dbo.Ilaclar i ON kd.IlacID = i.IlacID
    WHERE hdk.KayitID = @KayitID;

    IF @IlacID IS NULL
    BEGIN
        THROW 50001, N'Gecersiz HastaDeneyKayitID degeri.', 1;
    END

    INSERT INTO dbo.IlacDozlari (KayitID, VerilenDozMG, VerilmeZamani, UygulayanPersonel)
    VALUES (@KayitID, @VerilenDozMG, SYSDATETIME(), @UygulayanPersonel);

    SET @YeniDozTakipID = SCOPE_IDENTITY();
    SET @AsimMiktari = dbo.fn_AsimMiktariHesapla(@IlacID, @VerilenDozMG);

    IF @AsimMiktari > 0
    BEGIN
        INSERT INTO dbo.DozAsimlari (DozTakipID, AsimMiktariMG, TespitTarihi, MudahaleEdildiMi, MudahaleNotu)
        VALUES (
            @YeniDozTakipID,
            @AsimMiktari,
            SYSDATETIME(),
            CASE WHEN @MudahaleNotu IS NULL THEN 0 ELSE 1 END,
            COALESCE(@MudahaleNotu, N'Otomatik doz asimi uyarisi olusturuldu.')
        );
    END

    SELECT
        @YeniDozTakipID AS EklenenDozTakipID,
        @AsimMiktari AS HesaplananAsimMG,
        @MaxDoz AS MaksimumGuvenliDozMG;
END;
GO

-- 4. Stored Procedure: Deney bazinda ozet raporu getirir
CREATE OR ALTER PROCEDURE dbo.sp_DeneyRaporuGetir
    @DeneyID INT = NULL
AS
BEGIN
    SET NOCOUNT ON;

    SELECT
        DeneyID,
        DeneyAdi,
        Faz,
        DeneyDurumu,
        BaslangicTarihi,
        IlacAdi,
        EtkenMadde,
        StandartDozMG,
        MaksimumGuvenliDozMG,
        SorumluHekim,
        UzmanlikAlani,
        KayitliHastaSayisi
    FROM dbo.vw_KlinikDeneyOzeti
    WHERE (@DeneyID IS NULL OR DeneyID = @DeneyID)
    ORDER BY DeneyID;
END;
GO