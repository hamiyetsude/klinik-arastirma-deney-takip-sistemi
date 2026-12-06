USE KlinikArastirmaDB;
GO

SELECT 'Tablo' AS NesneTipi, name AS NesneAdi FROM sys.tables
UNION ALL
SELECT 'View', name FROM sys.views
UNION ALL
SELECT 'Procedure/Function', name FROM sys.objects WHERE type IN ('P', 'FN', 'IF', 'TF')
UNION ALL
SELECT 'Trigger', name FROM sys.triggers WHERE parent_class = 1
ORDER BY NesneTipi, NesneAdi;