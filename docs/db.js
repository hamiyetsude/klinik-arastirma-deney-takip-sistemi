// ============================================================================
// Klinik Araştırma ve Deney Takip Sistemi - Tarayıcı SQLite Motoru
// WASM birincil + Saf JS (sql-asm.js) yedek motor + Korumalı localStorage
// ============================================================================

window.KlinikDB = (() => {
  const STORAGE_KEY = 'klinik_arastirma_db_v1';
  const LOG_KEY = 'klinik_arastirma_trigger_logs_v1';

  let SQL = null;
  let db = null;
  let triggerLogs = [];
  let engineMode = 'SQLite WASM';
  let storageAvailable = false;

  function detectStorageAvailability() {
    try {
      const testKey = '__klinik_test__';
      window.localStorage.setItem(testKey, '1');
      window.localStorage.removeItem(testKey);
      return true;
    } catch (err) {
      return false;
    }
  }

  function safeStorageGet(key) {
    if (!storageAvailable) return null;
    try {
      return window.localStorage.getItem(key);
    } catch (err) {
      storageAvailable = false;
      return null;
    }
  }

  function safeStorageSet(key, value) {
    if (!storageAvailable) return false;
    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch (err) {
      return false;
    }
  }

  function safeStorageRemove(key) {
    if (!storageAvailable) return;
    try {
      window.localStorage.removeItem(key);
    } catch (err) {
      // Kısıtlı ortamlarda sessizce geç
    }
  }

  function bytesToBase64(bytes) {
    let binary = '';
    const chunkSize = 0x8000;
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  }

  function base64ToBytes(base64) {
    const binary = atob(base64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) {
      bytes[i] = binary.charCodeAt(i);
    }
    return bytes;
  }

  function loadLogs() {
    try {
      const raw = safeStorageGet(LOG_KEY);
      triggerLogs = raw ? JSON.parse(raw) : [];
    } catch (err) {
      triggerLogs = [];
    }
  }

  function addTriggerLog(triggerName, summary, details) {
    const entry = {
      id: Date.now() + Math.random(),
      time: new Date().toLocaleTimeString('tr-TR'),
      triggerName,
      summary,
      details
    };
    triggerLogs.unshift(entry);
    if (triggerLogs.length > 50) triggerLogs = triggerLogs.slice(0, 50);
    try {
      safeStorageSet(LOG_KEY, JSON.stringify(triggerLogs));
    } catch (err) {
      // Depolama dolu veya kısıtlıysa sessizce devam et
    }
    return entry;
  }

  function persist() {
    if (!db) return;
    try {
      const data = db.export();
      safeStorageSet(STORAGE_KEY, bytesToBase64(data));
    } catch (err) {
      console.warn('localStorage kaydı başarısız:', err);
    }
  }

  function createFreshDatabase() {
    const fresh = new SQL.Database();
    fresh.run(window.KlinikSchema.SCHEMA_SQL);
    fresh.run(window.KlinikSchema.SEED_SQL);
    fresh.run(window.KlinikSchema.TRIGGERS_SQL);
    fresh.run('PRAGMA foreign_keys = ON;');
    return fresh;
  }

  function loadScript(src) {
    return new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = src;
      script.async = true;
      script.onload = () => resolve();
      script.onerror = () => reject(new Error('Betik yüklenemedi: ' + src));
      document.head.appendChild(script);
    });
  }

  async function initSqlEngine() {
    const canTryWasm = typeof WebAssembly === 'object' && typeof window.initSqlJs === 'function';
    if (canTryWasm) {
      try {
        const wasmUrl = new URL('./vendor/sql-wasm.wasm', window.location.href).href;
        const resp = await fetch(wasmUrl);
        if (!resp.ok) {
          throw new Error('WASM HTTP ' + resp.status);
        }
        const wasmBinary = await resp.arrayBuffer();
        SQL = await window.initSqlJs({ wasmBinary });
        engineMode = 'SQLite WASM';
        return;
      } catch (wasmErr) {
        console.warn('WASM başlatılamadı, saf JS yedek motora geçiliyor:', wasmErr);
      }
    }

    // Yedek saf JavaScript SQLite motoru (WASM kapalı/engelli cihazlar için)
    window.initSqlJs = undefined;
    const asmUrl = new URL('./vendor/sql-asm.js', window.location.href).href;
    await loadScript(asmUrl);
    if (typeof window.initSqlJs !== 'function') {
      throw new Error('Ne SQLite WASM ne de SQLite JS yedek motoru başlatılabildi.');
    }
    SQL = await window.initSqlJs({});
    engineMode = 'SQLite JS Yedek Motor';
  }

  async function init() {
    storageAvailable = detectStorageAvailability();
    await initSqlEngine();
    loadLogs();

    const saved = safeStorageGet(STORAGE_KEY);
    if (saved) {
      try {
        db = new SQL.Database(base64ToBytes(saved));
        db.run('PRAGMA foreign_keys = ON;');
        const check = query("SELECT COUNT(*) AS cnt FROM sqlite_master WHERE type='table' AND name='Hastalar'");
        if (!check.rows.length || Number(check.rows[0].cnt) === 0) {
          throw new Error('Bozuk yerel veritabanı');
        }
        return { restored: true, engineMode, storageAvailable };
      } catch (err) {
        safeStorageRemove(STORAGE_KEY);
      }
    }

    db = createFreshDatabase();
    persist();
    addTriggerLog(
      'Sistem Başlatıldı',
      `KlinikArastirmaDB (${engineMode}) 8 tablo, 3 view ve 2 trigger ile kuruldu.`,
      '30 Hasta, 10 Doktor, 10 İlaç, 10 Deney, 35 Kayıt, 40 Doz, 12 Aşım, 18 Yan Etki yüklendi.'
    );
    return { restored: false, engineMode, storageAvailable };
  }

  function resetDatabase() {
    if (db) {
      db.close();
    }
    safeStorageRemove(STORAGE_KEY);
    safeStorageRemove(LOG_KEY);
    triggerLogs = [];
    db = createFreshDatabase();
    persist();
    addTriggerLog(
      'Veritabanı Sıfırlandı',
      'Tüm veriler orijinal başlangıç durumuna döndürüldü.',
      'Triggerlar aktif ve yabancı anahtar kısıtları devrede.'
    );
  }

  function query(sql, params = []) {
    const stmt = db.prepare(sql);
    try {
      if (params && params.length) {
        stmt.bind(params);
      }
      const columns = stmt.getColumnNames();
      const rows = [];
      while (stmt.step()) {
        rows.push(stmt.getAsObject());
      }
      return { columns, rows };
    } finally {
      stmt.free();
    }
  }

  function scalar(sql, params = []) {
    const res = query(sql, params);
    if (!res.rows.length || !res.columns.length) return null;
    return res.rows[0][res.columns[0]];
  }

  function run(sql, params = []) {
    db.run('PRAGMA foreign_keys = ON;');
    const stmt = db.prepare(sql);
    try {
      if (params && params.length) {
        stmt.bind(params);
      }
      stmt.step();
    } finally {
      stmt.free();
    }
    const lastId = scalar('SELECT last_insert_rowid() AS id');
    const changes = db.getRowsModified();
    persist();
    return { lastId, changes };
  }

  function runRawSqlConsole(sql) {
    const start = performance.now();
    db.run('PRAGMA foreign_keys = ON;');
    const trimmed = sql.trim();
    if (!trimmed) {
      throw new Error('Lütfen çalıştırılacak bir SQL sorgusu girin.');
    }

    const resultSets = db.exec(trimmed);
    const elapsedMs = (performance.now() - start).toFixed(2);
    const changes = db.getRowsModified();

    if (/^\s*(INSERT|UPDATE|DELETE|CREATE|DROP|ALTER|REPLACE)\b/i.test(trimmed)) {
      persist();
    }

    if (!resultSets.length) {
      return {
        columns: [],
        rows: [],
        rowCount: 0,
        changes,
        elapsedMs
      };
    }

    const lastSet = resultSets[resultSets.length - 1];
    const columns = lastSet.columns;
    const rows = lastSet.values.map((vals) => {
      const obj = {};
      columns.forEach((col, idx) => {
        obj[col] = vals[idx];
      });
      return obj;
    });

    return {
      columns,
      rows,
      rowCount: rows.length,
      changes,
      elapsedMs
    };
  }

  // Skaler Fonksiyon 1: fn_HastaToplamAsimSayisi
  function fn_HastaToplamAsimSayisi(hastaId) {
    return Number(
      scalar(
        `SELECT COUNT(da.AsimID) AS cnt
         FROM DozAsimlari da
         INNER JOIN IlacDozlari idd ON da.DozTakipID = idd.DozTakipID
         INNER JOIN HastaDeneyKayitlari hdk ON idd.KayitID = hdk.KayitID
         WHERE hdk.HastaID = ?`,
        [Number(hastaId)]
      ) || 0
    );
  }

  // Skaler Fonksiyon 2: fn_AsimMiktariHesapla
  function fn_AsimMiktariHesapla(ilacId, verilenDozMg) {
    const maxDoz = scalar('SELECT MaksimumGuvenliDozMG FROM Ilaclar WHERE IlacID = ?', [Number(ilacId)]);
    if (maxDoz === null || maxDoz === undefined) {
      return { maxDoz: 0, asimMiktari: 0, asimVar: false };
    }
    const maxVal = Number(maxDoz);
    const dozVal = Number(verilenDozMg);
    const asim = dozVal > maxVal ? Number((dozVal - maxVal).toFixed(2)) : 0;
    return {
      maxDoz: maxVal,
      asimMiktari: asim,
      asimVar: asim > 0
    };
  }

  // Stored Procedure 1: sp_IlacDozKaydiEkle
  function sp_IlacDozKaydiEkle(kayitId, verilenDozMg, uygulayanPersonel, mudahaleNotu = null) {
    const info = query(
      `SELECT hdk.KayitID, hdk.Durum, kd.IlacID, kd.DeneyAdi, i.IlacAdi, i.MaksimumGuvenliDozMG,
              (h.Ad || ' ' || h.Soyad) AS HastaAdSoyad
       FROM HastaDeneyKayitlari hdk
       INNER JOIN KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
       INNER JOIN Ilaclar i ON kd.IlacID = i.IlacID
       INNER JOIN Hastalar h ON hdk.HastaID = h.HastaID
       WHERE hdk.KayitID = ?`,
      [Number(kayitId)]
    );

    if (!info.rows.length) {
      throw new Error('Geçersiz HastaDeneyKayitID değeri.');
    }

    const row = info.rows[0];
    const dozVal = Number(verilenDozMg);
    if (!(dozVal > 0)) {
      throw new Error('Verilen doz miktarı 0’dan büyük olmalıdır.');
    }

    const nowStr = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const insertRes = run(
      `INSERT INTO IlacDozlari (KayitID, VerilenDozMG, VerilmeZamani, UygulayanPersonel)
       VALUES (?, ?, ?, ?)`,
      [Number(kayitId), dozVal, nowStr, uygulayanPersonel.trim()]
    );

    const newDozTakipId = insertRes.lastId;
    const { asimMiktari, maxDoz } = fn_AsimMiktariHesapla(row.IlacID, dozVal);

    const autoOverdose = query('SELECT * FROM DozAsimlari WHERE DozTakipID = ?', [newDozTakipId]);
    let triggerFired = false;

    if (autoOverdose.rows.length > 0) {
      triggerFired = true;
      if (mudahaleNotu && mudahaleNotu.trim()) {
        run(
          `UPDATE DozAsimlari SET MudahaleEdildiMi = 1, MudahaleNotu = ? WHERE DozTakipID = ?`,
          [mudahaleNotu.trim(), newDozTakipId]
        );
      }
      addTriggerLog(
        'trg_IlacDozlari_DozAsimiKontrol',
        `${row.HastaAdSoyad} (${row.IlacAdi}) için ${asimMiktari} mg doz aşımı otomatik yakalandı!`,
        `DozTakipID #${newDozTakipId}: Verilen ${dozVal} mg > Maks Güvenli ${maxDoz} mg.`
      );
    }

    return {
      eklenenDozTakipId: newDozTakipId,
      hesaplananAsimMg: asimMiktari,
      maksimumGuvenliDozMG: maxDoz,
      triggerFired,
      hastaAdSoyad: row.HastaAdSoyad,
      ilacAdi: row.IlacAdi
    };
  }

  // Stored Procedure 2: sp_DeneyRaporuGetir
  function sp_DeneyRaporuGetir(deneyId = null) {
    const summarySql = deneyId
      ? 'SELECT * FROM vw_KlinikDeneyOzeti WHERE DeneyID = ? ORDER BY DeneyID'
      : 'SELECT * FROM vw_KlinikDeneyOzeti ORDER BY DeneyID';
    const summary = query(summarySql, deneyId ? [Number(deneyId)] : []).rows;

    if (!deneyId) {
      return { summary, participants: [], overDoses: [], sideEffects: [] };
    }

    const participants = query(
      `SELECT hdk.KayitID, h.HastaID, (h.Ad || ' ' || h.Soyad) AS HastaAdSoyad,
              h.Yas, h.Kilo, h.KanGrubu, h.Alerjiler, hdk.BaslangicTarihi, hdk.Durum,
              COUNT(idd.DozTakipID) AS DozSayisi,
              COALESCE(ROUND(SUM(idd.VerilenDozMG), 2), 0) AS ToplamDozMG
       FROM HastaDeneyKayitlari hdk
       INNER JOIN Hastalar h ON hdk.HastaID = h.HastaID
       LEFT JOIN IlacDozlari idd ON hdk.KayitID = idd.KayitID
       WHERE hdk.DeneyID = ?
       GROUP BY hdk.KayitID, h.HastaID, h.Ad, h.Soyad, h.Yas, h.Kilo, h.KanGrubu, h.Alerjiler, hdk.BaslangicTarihi, hdk.Durum
       ORDER BY hdk.KayitID`,
      [Number(deneyId)]
    ).rows;

    const overDoses = query(
      `SELECT da.AsimID, (h.Ad || ' ' || h.Soyad) AS HastaAdSoyad, idd.VerilenDozMG,
              da.AsimMiktariMG, da.MudahaleEdildiMi, da.MudahaleNotu, da.TespitTarihi
       FROM DozAsimlari da
       INNER JOIN IlacDozlari idd ON da.DozTakipID = idd.DozTakipID
       INNER JOIN HastaDeneyKayitlari hdk ON idd.KayitID = hdk.KayitID
       INNER JOIN Hastalar h ON hdk.HastaID = h.HastaID
       WHERE hdk.DeneyID = ?
       ORDER BY da.TespitTarihi DESC`,
      [Number(deneyId)]
    ).rows;

    const sideEffects = query(
      `SELECT ye.YanEtkiID, (h.Ad || ' ' || h.Soyad) AS HastaAdSoyad, ye.Belirti,
              ye.CiddiyetSeviyesi, ye.DozDurdurulduMu, ye.RaporTarihi
       FROM YanEtkilerVeTepkiler ye
       INNER JOIN IlacDozlari idd ON ye.DozTakipID = idd.DozTakipID
       INNER JOIN HastaDeneyKayitlari hdk ON idd.KayitID = hdk.KayitID
       INNER JOIN Hastalar h ON hdk.HastaID = h.HastaID
       WHERE hdk.DeneyID = ?
       ORDER BY ye.RaporTarihi DESC`,
      [Number(deneyId)]
    ).rows;

    return {
      summary: summary[0] || null,
      participants,
      overDoses,
      sideEffects
    };
  }

  // Yan Etki Ekleme (Kritik ciddiyette trg_YanEtkiler_KritikDurumKontrol tetiklenir)
  function addSideEffect(dozTakipId, belirti, ciddiyetSeviyesi) {
    const doseInfo = query(
      `SELECT idd.DozTakipID, hdk.KayitID, (h.Ad || ' ' || h.Soyad) AS HastaAdSoyad, kd.DeneyAdi
       FROM IlacDozlari idd
       INNER JOIN HastaDeneyKayitlari hdk ON idd.KayitID = hdk.KayitID
       INNER JOIN Hastalar h ON hdk.HastaID = h.HastaID
       INNER JOIN KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
       WHERE idd.DozTakipID = ?`,
      [Number(dozTakipId)]
    );
    if (!doseInfo.rows.length) {
      throw new Error('Geçersiz DozTakipID.');
    }

    const row = doseInfo.rows[0];
    const nowStr = new Date().toISOString().slice(0, 19).replace('T', ' ');
    const res = run(
      `INSERT INTO YanEtkilerVeTepkiler (DozTakipID, Belirti, CiddiyetSeviyesi, DozDurdurulduMu, RaporTarihi)
       VALUES (?, ?, ?, 0, ?)`,
      [Number(dozTakipId), belirti.trim(), ciddiyetSeviyesi, nowStr]
    );

    const inserted = query('SELECT * FROM YanEtkilerVeTepkiler WHERE YanEtkiID = ?', [res.lastId]).rows[0];
    const kayitAfter = query('SELECT Durum FROM HastaDeneyKayitlari WHERE KayitID = ?', [row.KayitID]).rows[0];
    const triggerFired = ciddiyetSeviyesi === 'Kritik' && inserted && Number(inserted.DozDurdurulduMu) === 1;

    if (triggerFired) {
      addTriggerLog(
        'trg_YanEtkiler_KritikDurumKontrol',
        `${row.HastaAdSoyad} için KRİTİK yan etki bildirildi; doz otomatik durduruldu!`,
        `Belirti: "${belirti}". HastaDeneyKayitlari #${row.KayitID} durumu -> "${kayitAfter.Durum}".`
      );
    }

    return {
      yanEtkiId: res.lastId,
      triggerFired,
      yeniKayitDurumu: kayitAfter ? kayitAfter.Durum : null,
      hastaAdSoyad: row.HastaAdSoyad
    };
  }

  function exportSQLSnapshot() {
    const tables = [
      'Hastalar',
      'Doktorlar',
      'Ilaclar',
      'KlinikDeneyler',
      'HastaDeneyKayitlari',
      'IlacDozlari',
      'DozAsimlari',
      'YanEtkilerVeTepkiler'
    ];
    let out = `-- Klinik Araştırma ve Deney Takip Sistemi - Canlı SQLite Anlık Görüntü\n`;
    out += `-- Tarih: ${new Date().toLocaleString('tr-TR')}\n\n`;
    out += window.KlinikSchema.SCHEMA_SQL + '\n';

    const esc = (v) => {
      if (v === null || v === undefined) return 'NULL';
      if (typeof v === 'number') return String(v);
      return "'" + String(v).replace(/'/g, "''") + "'";
    };

    for (const tbl of tables) {
      const { columns, rows } = query(`SELECT * FROM ${tbl}`);
      out += `-- ${tbl} (${rows.length} kayıt)\n`;
      for (const r of rows) {
        const vals = columns.map((c) => esc(r[c])).join(', ');
        out += `INSERT INTO ${tbl} (${columns.join(', ')}) VALUES (${vals});\n`;
      }
      out += '\n';
    }
    out += window.KlinikSchema.TRIGGERS_SQL + '\n';
    return out;
  }

  return {
    init,
    resetDatabase,
    query,
    scalar,
    run,
    runRawSqlConsole,
    fn_HastaToplamAsimSayisi,
    fn_AsimMiktariHesapla,
    sp_IlacDozKaydiEkle,
    sp_DeneyRaporuGetir,
    addSideEffect,
    exportSQLSnapshot,
    getTriggerLogs: () => [...triggerLogs],
    getEngineInfo: () => ({ engineMode, storageAvailable })
  };
})();
