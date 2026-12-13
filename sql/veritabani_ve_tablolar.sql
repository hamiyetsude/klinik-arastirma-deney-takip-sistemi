-- ============================================================================
-- Dosya: sql/veritabani_ve_tablolar.sql
-- Proje: Klinik Araştırma ve Deney Takip Sistemi
-- Açıklama: Veritabanı, 8 ana tablo, PK/FK/CHECK/UNIQUE/DEFAULT kısıtları ve indeksler
-- ============================================================================

IF DB_ID(N'KlinikArastirmaDB') IS NULL
BEGIN
    CREATE DATABASE KlinikArastirmaDB;
END;
GO

USE KlinikArastirmaDB;
GO

-- İlişkisel bağımlılık sırasına göre mevcut tabloları temizle
IF OBJECT_ID(N'dbo.YanEtkilerVeTepkiler', N'U') IS NOT NULL DROP TABLE dbo.YanEtkilerVeTepkiler;
IF OBJECT_ID(N'dbo.DozAsimlari', N'U') IS NOT NULL DROP TABLE dbo.DozAsimlari;
IF OBJECT_ID(N'dbo.IlacDozlari', N'U') IS NOT NULL DROP TABLE dbo.IlacDozlari;
IF OBJECT_ID(N'dbo.HastaDeneyKayitlari', N'U') IS NOT NULL DROP TABLE dbo.HastaDeneyKayitlari;
IF OBJECT_ID(N'dbo.KlinikDeneyler', N'U') IS NOT NULL DROP TABLE dbo.KlinikDeneyler;
IF OBJECT_ID(N'dbo.Ilaclar', N'U') IS NOT NULL DROP TABLE dbo.Ilaclar;
IF OBJECT_ID(N'dbo.Doktorlar', N'U') IS NOT NULL DROP TABLE dbo.Doktorlar;
IF OBJECT_ID(N'dbo.Hastalar', N'U') IS NOT NULL DROP TABLE dbo.Hastalar;
GO

-- 1. Tablo: Hastalar
CREATE TABLE dbo.Hastalar (
    HastaID INT IDENTITY(1,1) PRIMARY KEY,
    Ad NVARCHAR(50) NOT NULL,
    Soyad NVARCHAR(50) NOT NULL,
    Yas INT NOT NULL,
    Kilo DECIMAL(5,2) NOT NULL, -- Doz hesabı için kilo kritik
    Cinsiyet NVARCHAR(10) NOT NULL,
    KanGrubu NVARCHAR(10) NULL,
    Alerjiler NVARCHAR(200) NULL CONSTRAINT DF_Hastalar_Alerjiler DEFAULT N'Yok',
    CONSTRAINT CK_Hastalar_Yas CHECK (Yas BETWEEN 1 AND 120),
    CONSTRAINT CK_Hastalar_Kilo CHECK (Kilo > 0),
    CONSTRAINT CK_Hastalar_Cinsiyet CHECK (Cinsiyet IN (N'E', N'K', N'Diğer'))
);
GO

-- 2. Tablo: Doktorlar
CREATE TABLE dbo.Doktorlar (
    DoktorID INT IDENTITY(1,1) PRIMARY KEY,
    Ad NVARCHAR(50) NOT NULL,
    Soyad NVARCHAR(50) NOT NULL,
    Unvan NVARCHAR(50) NOT NULL,
    UzmanlikAlani NVARCHAR(100) NOT NULL,
    Telefon VARCHAR(20) NULL,
    CONSTRAINT UQ_Doktorlar_Telefon UNIQUE (Telefon)
);
GO

-- 3. Tablo: İlaçlar (Maksimum Güvenli Doz Sınırları Dahil)
CREATE TABLE dbo.Ilaclar (
    IlacID INT IDENTITY(1,1) PRIMARY KEY,
    IlacAdi NVARCHAR(100) NOT NULL,
    EtkenMadde NVARCHAR(100) NOT NULL,
    StandartDozMG DECIMAL(8,2) NOT NULL,        -- Normal önerilen günlük doz (mg)
    MaksimumGuvenliDozMG DECIMAL(8,2) NOT NULL, -- Aşım uyarısı için tavan sınır (mg)
    CONSTRAINT UQ_Ilaclar_IlacAdi UNIQUE (IlacAdi),
    CONSTRAINT CK_Ilaclar_StandartDoz CHECK (StandartDozMG > 0),
    CONSTRAINT CK_Ilaclar_MaksDoz CHECK (MaksimumGuvenliDozMG >= StandartDozMG)
);
GO

-- 4. Tablo: Klinik Deneyler
CREATE TABLE dbo.KlinikDeneyler (
    DeneyID INT IDENTITY(1,1) PRIMARY KEY,
    IlacID INT NOT NULL,
    SorumluDoktorID INT NOT NULL,
    DeneyAdi NVARCHAR(150) NOT NULL,
    Faz NVARCHAR(20) NOT NULL, -- Faz 1, Faz 2, Faz 3, Faz 4
    BaslangicTarihi DATE NOT NULL,
    Durum NVARCHAR(30) NOT NULL CONSTRAINT DF_KlinikDeneyler_Durum DEFAULT N'Devam Ediyor',
    CONSTRAINT FK_Deney_Ilac FOREIGN KEY (IlacID) REFERENCES dbo.Ilaclar(IlacID),
    CONSTRAINT FK_Deney_Doktor FOREIGN KEY (SorumluDoktorID) REFERENCES dbo.Doktorlar(DoktorID),
    CONSTRAINT CK_KlinikDeneyler_Faz CHECK (Faz IN (N'Faz 1', N'Faz 2', N'Faz 3', N'Faz 4')),
    CONSTRAINT CK_KlinikDeneyler_Durum CHECK (Durum IN (N'Planlandı', N'Devam Ediyor', N'Tamamlandı', N'Durduruldu'))
);
GO

-- 5. Tablo: Hasta Deney Kayıtları
CREATE TABLE dbo.HastaDeneyKayitlari (
    KayitID INT IDENTITY(1,1) PRIMARY KEY,
    DeneyID INT NOT NULL,
    HastaID INT NOT NULL,
    BaslangicTarihi DATE NOT NULL,
    Durum NVARCHAR(30) NOT NULL CONSTRAINT DF_HastaDeneyKayitlari_Durum DEFAULT N'Aktif',
    CONSTRAINT FK_Kayit_Deney FOREIGN KEY (DeneyID) REFERENCES dbo.KlinikDeneyler(DeneyID),
    CONSTRAINT FK_Kayit_Hasta FOREIGN KEY (HastaID) REFERENCES dbo.Hastalar(HastaID),
    CONSTRAINT UQ_HastaDeney UNIQUE (DeneyID, HastaID),
    CONSTRAINT CK_HastaDeneyKayitlari_Durum CHECK (Durum IN (N'Aktif', N'Tamamlandı', N'Tamamlandi', N'Doz Durduruldu', N'Ayrıldı'))
);
GO

-- 6. Tablo: İlaç Dozları (Uygulanan Doz Takibi)
CREATE TABLE dbo.IlacDozlari (
    DozTakipID INT IDENTITY(1,1) PRIMARY KEY,
    KayitID INT NOT NULL,
    VerilenDozMG DECIMAL(8,2) NOT NULL,
    VerilmeZamani DATETIME NOT NULL CONSTRAINT DF_IlacDozlari_VerilmeZamani DEFAULT SYSDATETIME(),
    UygulayanPersonel NVARCHAR(100) NOT NULL,
    CONSTRAINT FK_Doz_Kayit FOREIGN KEY (KayitID) REFERENCES dbo.HastaDeneyKayitlari(KayitID),
    CONSTRAINT CK_IlacDozlari_VerilenDoz CHECK (VerilenDozMG > 0)
);
GO

-- 7. Tablo: Doz Aşımları (Sınır Aşıldığında Düşen Kayıtlar)
CREATE TABLE dbo.DozAsimlari (
    AsimID INT IDENTITY(1,1) PRIMARY KEY,
    DozTakipID INT NOT NULL,
    AsimMiktariMG DECIMAL(8,2) NOT NULL,
    TespitTarihi DATETIME NOT NULL CONSTRAINT DF_DozAsimlari_TespitTarihi DEFAULT SYSDATETIME(),
    MudahaleEdildiMi BIT NOT NULL CONSTRAINT DF_DozAsimlari_Mudahale DEFAULT 0, -- 0: Hayır, 1: Evet
    MudahaleNotu NVARCHAR(MAX) NULL,
    CONSTRAINT FK_Asim_Doz FOREIGN KEY (DozTakipID) REFERENCES dbo.IlacDozlari(DozTakipID),
    CONSTRAINT UQ_DozAsimlari_DozTakip UNIQUE (DozTakipID),
    CONSTRAINT CK_DozAsimlari_AsimMiktari CHECK (AsimMiktariMG > 0)
);
GO

-- 8. Tablo: Yan Etkiler ve Tepkiler
CREATE TABLE dbo.YanEtkilerVeTepkiler (
    YanEtkiID INT IDENTITY(1,1) PRIMARY KEY,
    DozTakipID INT NOT NULL,
    Belirti NVARCHAR(150) NOT NULL,
    CiddiyetSeviyesi NVARCHAR(20) NOT NULL,
    DozDurdurulduMu BIT NOT NULL CONSTRAINT DF_YanEtkiler_DozDurduruldu DEFAULT 0, -- Kritikse dozu kesme takibi
    RaporTarihi DATETIME NOT NULL CONSTRAINT DF_YanEtkiler_RaporTarihi DEFAULT SYSDATETIME(),
    CONSTRAINT FK_YanEtki_Doz FOREIGN KEY (DozTakipID) REFERENCES dbo.IlacDozlari(DozTakipID),
    CONSTRAINT CK_YanEtkiler_Ciddiyet CHECK (CiddiyetSeviyesi IN (N'Hafif', N'Orta', N'Kritik'))
);
GO

-- Performans İndeksleri
CREATE INDEX IX_KlinikDeneyler_IlacID ON dbo.KlinikDeneyler(IlacID);
CREATE INDEX IX_KlinikDeneyler_SorumluDoktorID ON dbo.KlinikDeneyler(SorumluDoktorID);
CREATE INDEX IX_HastaDeneyKayitlari_DeneyID ON dbo.HastaDeneyKayitlari(DeneyID);
CREATE INDEX IX_HastaDeneyKayitlari_HastaID ON dbo.HastaDeneyKayitlari(HastaID);
CREATE INDEX IX_IlacDozlari_KayitID ON dbo.IlacDozlari(KayitID);
CREATE INDEX IX_DozAsimlari_DozTakipID ON dbo.DozAsimlari(DozTakipID);
CREATE INDEX IX_YanEtkiler_DozTakipID ON dbo.YanEtkilerVeTepkiler(DozTakipID);
GO
