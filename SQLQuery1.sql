USE KlinikArastirmaDB;
GO

SELECT 'Hastalar' AS Tablo, COUNT(*) AS KayitSayisi FROM Hastalar
UNION ALL SELECT 'Doktorlar', COUNT(*) FROM Doktorlar
UNION ALL SELECT 'Ilaclar', COUNT(*) FROM Ilaclar
UNION ALL SELECT 'KlinikDeneyler', COUNT(*) FROM KlinikDeneyler
UNION ALL SELECT 'HastaDeneyKayitlari', COUNT(*) FROM HastaDeneyKayitlari
UNION ALL SELECT 'IlacDozlari', COUNT(*) FROM IlacDozlari
UNION ALL SELECT 'DozAsimlari', COUNT(*) FROM DozAsimlari
UNION ALL SELECT 'YanEtkilerVeTepkiler', COUNT(*) FROM YanEtkilerVeTepkiler;