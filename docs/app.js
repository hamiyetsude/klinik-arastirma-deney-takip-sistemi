// ============================================================================
// Klinik Araştırma ve Deney Takip Sistemi - İnteraktif Arayüz Kontrolcüsü
// ============================================================================

(() => {
  const state = {
    activeSection: 'dashboard',
    drugsSubTab: 'drugs',
    safetySubTab: 'doses',
    selectedSchemaTable: 'KlinikDeneyler',
    lastConsoleResult: null,
    lastConsoleSql: window.KlinikSchema.PRESET_QUERIES[0].sql
  };

  const SECTION_TITLES = {
    dashboard: 'Genel Bakış & Güvenlik Özeti',
    trials: 'Klinik Deneyler (vw_KlinikDeneyOzeti)',
    patients: 'Hastalar & Deney Kayıtları',
    drugs: 'İlaçlar & Sorumlu Doktorlar',
    safety: 'Doz Uygulama, Aşım & Yan Etki Takibi',
    console: 'Canlı SQL Konsolu & T-SQL Referansı',
    schema: 'Etkileşimli ER Diyagramı & Şema'
  };

  // Yardımcılar
  function esc(val) {
    if (val === null || val === undefined) return '';
    return String(val)
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }

  function fmtNum(n, dec = 2) {
    const num = Number(n || 0);
    return num.toLocaleString('tr-TR', { minimumFractionDigits: dec, maximumFractionDigits: dec });
  }

  function statusBadge(text) {
    const t = String(text || '');
    if (['Aktif', 'Devam Ediyor', 'Tamamlandı', 'Tamamlandi', 'Müdahale Edildi', 'Hafif'].includes(t)) {
      if (t === 'Tamamlandı' || t === 'Tamamlandi') return `<span class="badge badge-info">${esc(t)}</span>`;
      return `<span class="badge badge-success">${esc(t)}</span>`;
    }
    if (['Orta', 'Planlandı', 'Takip Devam Ediyor'].includes(t)) {
      return `<span class="badge badge-warning">${esc(t)}</span>`;
    }
    if (['Kritik', 'Doz Durduruldu', 'Durduruldu', 'Müdahale Bekliyor', 'Doz Aşımı'].includes(t)) {
      return `<span class="badge badge-danger">${esc(t)}</span>`;
    }
    return `<span class="badge badge-neutral">${esc(t)}</span>`;
  }

  function showToast(title, message, variant = 'default') {
    const container = document.getElementById('toastContainer');
    const el = document.createElement('div');
    el.className = `toast ${variant === 'trigger' ? 'toast-trigger' : variant === 'success' ? 'toast-success' : ''}`;
    el.innerHTML = `<div class="toast-title">${esc(title)}</div><div>${esc(message)}</div>`;
    container.appendChild(el);
    setTimeout(() => {
      el.style.opacity = '0';
      el.style.transition = 'opacity 0.25s';
      setTimeout(() => el.remove(), 260);
    }, 5000);
  }

  function openModal(title, bodyHtml, footerHtml = '', large = false) {
    const overlay = document.getElementById('modalOverlay');
    const card = document.getElementById('modalCard');
    card.classList.toggle('modal-lg', !!large);
    document.getElementById('modalTitle').textContent = title;
    document.getElementById('modalBody').innerHTML = bodyHtml;
    document.getElementById('modalFooter').innerHTML = footerHtml;
    overlay.classList.add('open');
  }

  function closeModal() {
    document.getElementById('modalOverlay').classList.remove('open');
  }

  function updateSidebarBadges() {
    const trials = KlinikDB.scalar('SELECT COUNT(*) FROM KlinikDeneyler') || 0;
    const patients = KlinikDB.scalar('SELECT COUNT(*) FROM Hastalar') || 0;
    const drugs = KlinikDB.scalar('SELECT COUNT(*) FROM Ilaclar') || 0;
    const overdoses = KlinikDB.scalar('SELECT COUNT(*) FROM DozAsimlari') || 0;
    const pendingAlerts = KlinikDB.scalar(
      `SELECT (SELECT COUNT(*) FROM DozAsimlari WHERE MudahaleEdildiMi = 0)
            + (SELECT COUNT(*) FROM YanEtkilerVeTepkiler WHERE CiddiyetSeviyesi = 'Kritik')`
    ) || 0;

    document.getElementById('badge-trials').textContent = trials;
    document.getElementById('badge-patients').textContent = patients;
    document.getElementById('badge-drugs').textContent = drugs;
    document.getElementById('badge-overdoses').textContent = overdoses;
    document.getElementById('badge-alerts').textContent = pendingAlerts;
    document.getElementById('triggerLogCount').textContent = KlinikDB.getTriggerLogs().length;
  }

  function switchSection(section) {
    state.activeSection = section;
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.classList.toggle('active', btn.dataset.section === section);
    });
    document.getElementById('pageHeading').textContent = SECTION_TITLES[section] || 'KlinikArastirmaDB';
    // Mobil menüyü kapat
    document.getElementById('sidebar').classList.remove('open');
    document.getElementById('sidebarBackdrop').classList.remove('open');
    renderActiveSection();
  }

  function renderActiveSection() {
    updateSidebarBadges();
    const container = document.getElementById('pageContent');
    switch (state.activeSection) {
      case 'dashboard': renderDashboard(container); break;
      case 'trials': renderTrials(container); break;
      case 'patients': renderPatients(container); break;
      case 'drugs': renderDrugsAndDoctors(container); break;
      case 'safety': renderSafety(container); break;
      case 'console': renderConsole(container); break;
      case 'schema': renderSchema(container); break;
      default: renderDashboard(container);
    }
  }

  // ==========================================================================
  // 1. GENEL BAKIŞ (DASHBOARD)
  // ==========================================================================
  function renderDashboard(container) {
    const kpi = {
      trials: KlinikDB.scalar('SELECT COUNT(*) FROM KlinikDeneyler'),
      activeTrials: KlinikDB.scalar("SELECT COUNT(*) FROM KlinikDeneyler WHERE Durum = 'Devam Ediyor'"),
      patients: KlinikDB.scalar('SELECT COUNT(*) FROM Hastalar'),
      enrollments: KlinikDB.scalar('SELECT COUNT(*) FROM HastaDeneyKayitlari'),
      doses: KlinikDB.scalar('SELECT COUNT(*) FROM IlacDozlari'),
      overdoses: KlinikDB.scalar('SELECT COUNT(*) FROM DozAsimlari'),
      pendingOverdoses: KlinikDB.scalar('SELECT COUNT(*) FROM DozAsimlari WHERE MudahaleEdildiMi = 0'),
      sideEffects: KlinikDB.scalar('SELECT COUNT(*) FROM YanEtkilerVeTepkiler'),
      criticalSideEffects: KlinikDB.scalar("SELECT COUNT(*) FROM YanEtkilerVeTepkiler WHERE CiddiyetSeviyesi = 'Kritik'"),
      stoppedEnrollments: KlinikDB.scalar("SELECT COUNT(*) FROM HastaDeneyKayitlari WHERE Durum = 'Doz Durduruldu'")
    };

    // Grafik 1 verisi: Deney bazında hasta durum dağılımı
    const trialDist = KlinikDB.query(`
      SELECT kd.DeneyID, kd.DeneyAdi, kd.Faz,
             SUM(CASE WHEN hdk.Durum = 'Aktif' THEN 1 ELSE 0 END) AS Aktif,
             SUM(CASE WHEN hdk.Durum IN ('Tamamlandı','Tamamlandi') THEN 1 ELSE 0 END) AS Tamamlandi,
             SUM(CASE WHEN hdk.Durum = 'Doz Durduruldu' THEN 1 ELSE 0 END) AS Durduruldu,
             COUNT(hdk.KayitID) AS Toplam
      FROM KlinikDeneyler kd
      LEFT JOIN HastaDeneyKayitlari hdk ON kd.DeneyID = hdk.DeneyID
      GROUP BY kd.DeneyID, kd.DeneyAdi, kd.Faz
      ORDER BY kd.DeneyID
    `).rows;

    // Grafik 2 verisi: Yan etki ciddiyet dağılımı
    const seDist = KlinikDB.query(`
      SELECT CiddiyetSeviyesi, COUNT(*) AS Adet
      FROM YanEtkilerVeTepkiler
      GROUP BY CiddiyetSeviyesi
    `).rows;
    const seMap = { Hafif: 0, Orta: 0, Kritik: 0 };
    seDist.forEach((r) => { seMap[r.CiddiyetSeviyesi] = Number(r.Adet); });

    // Grafik 3 verisi: İlaç bazında güvenli doz vs en yüksek verilen doz (% oran)
    const drugMaxRatio = KlinikDB.query(`
      SELECT i.IlacAdi, i.MaksimumGuvenliDozMG,
             COALESCE(MAX(idd.VerilenDozMG), 0) AS MaxVerilen,
             COUNT(da.AsimID) AS AsimSayisi
      FROM Ilaclar i
      LEFT JOIN KlinikDeneyler kd ON i.IlacID = kd.IlacID
      LEFT JOIN HastaDeneyKayitlari hdk ON kd.DeneyID = hdk.DeneyID
      LEFT JOIN IlacDozlari idd ON hdk.KayitID = idd.KayitID
      LEFT JOIN DozAsimlari da ON idd.DozTakipID = da.DozTakipID
      GROUP BY i.IlacID, i.IlacAdi, i.MaksimumGuvenliDozMG
      ORDER BY i.IlacID
    `).rows;

    // Uyarı akışı
    const alerts = KlinikDB.query('SELECT * FROM vw_KritikGuvenlikUyarilari ORDER BY Tarih DESC LIMIT 15').rows;

    container.innerHTML = `
      <div class="kpi-grid">
        <div class="kpi-card kpi-primary">
          <div class="kpi-label">Klinik Deneyler <span>🧪</span></div>
          <div class="kpi-value">${kpi.trials}</div>
          <div class="kpi-sub">${kpi.activeTrials} aktif devam eden protokol</div>
        </div>
        <div class="kpi-card kpi-accent">
          <div class="kpi-label">Kayıtlı Hastalar <span>🧑‍⚕️</span></div>
          <div class="kpi-value">${kpi.patients}</div>
          <div class="kpi-sub">${kpi.enrollments} toplam deney kaydı</div>
        </div>
        <div class="kpi-card kpi-primary">
          <div class="kpi-label">Uygulanan Dozlar <span>💉</span></div>
          <div class="kpi-value">${kpi.doses}</div>
          <div class="kpi-sub">Anlık trigger koruması devrede</div>
        </div>
        <div class="kpi-card kpi-warning">
          <div class="kpi-label">Doz Aşımları <span>⚠️</span></div>
          <div class="kpi-value">${kpi.overdoses}</div>
          <div class="kpi-sub">${kpi.pendingOverdoses} müdahale bekliyor</div>
        </div>
        <div class="kpi-card kpi-danger">
          <div class="kpi-label">Yan Etkiler <span>🚨</span></div>
          <div class="kpi-value">${kpi.sideEffects}</div>
          <div class="kpi-sub">${kpi.criticalSideEffects} kritik seviye tepki</div>
        </div>
        <div class="kpi-card kpi-danger">
          <div class="kpi-label">Dozu Durdurulan <span>🛑</span></div>
          <div class="kpi-value">${kpi.stoppedEnrollments}</div>
          <div class="kpi-sub">Trigger ile durdurulan kayıt</div>
        </div>
      </div>

      <div class="grid-2">
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Deney Bazında Hasta Durum Dağılımı</h3>
              <p class="card-subtitle">Aktif, Tamamlandı ve Doz Durduruldu hasta sayıları</p>
            </div>
          </div>
          <div class="card-body">
            ${buildTrialStackedSvg(trialDist)}
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Yan Etki Ciddiyet Dağılımı</h3>
              <p class="card-subtitle">YanEtkilerVeTepkiler ciddiyet kırılımı</p>
            </div>
          </div>
          <div class="card-body">
            ${buildSideEffectDonutSvg(seMap)}
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">İlaç Güvenlik Eşiği vs En Yüksek Uygulanan Doz</h3>
            <p class="card-subtitle">%100 üzeri kırmızı çubuklar MaksimumGuvenliDozMG sınırının aşıldığını gösterir</p>
          </div>
          <button class="btn btn-primary btn-sm" id="dashGoToDose">+ Yeni Doz Uygula (Trigger Testi)</button>
        </div>
        <div class="card-body">
          ${buildDrugThresholdSvg(drugMaxRatio)}
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Canlı Güvenlik Uyarı Akışı <span class="badge badge-info">vw_KritikGuvenlikUyarilari</span></h3>
            <p class="card-subtitle">Doz aşımları ve yan etki bildirimlerinin birleşik görünümü</p>
          </div>
          <div class="toolbar-group">
            <select class="select" id="dashAlertFilter">
              <option value="ALL">Tüm Uyarılar</option>
              <option value="Doz Aşımı">Sadece Doz Aşımı</option>
              <option value="Yan Etki">Sadece Yan Etki</option>
            </select>
          </div>
        </div>
        <div class="card-body">
          <div class="table-wrap" id="dashAlertsTableWrap">
            ${renderAlertsTable(alerts)}
          </div>
        </div>
      </div>
    `;

    document.getElementById('dashGoToDose').addEventListener('click', () => {
      state.safetySubTab = 'doses';
      switchSection('safety');
    });

    document.getElementById('dashAlertFilter').addEventListener('change', (e) => {
      const val = e.target.value;
      const sql = val === 'ALL'
        ? 'SELECT * FROM vw_KritikGuvenlikUyarilari ORDER BY Tarih DESC LIMIT 15'
        : 'SELECT * FROM vw_KritikGuvenlikUyarilari WHERE UyariTipi = ? ORDER BY Tarih DESC LIMIT 15';
      const rows = KlinikDB.query(sql, val === 'ALL' ? [] : [val]).rows;
      document.getElementById('dashAlertsTableWrap').innerHTML = renderAlertsTable(rows);
    });
  }

  function renderAlertsTable(rows) {
    if (!rows.length) return '<div class="empty-state">Kayıtlı uyarı bulunamadı.</div>';
    return `
      <table>
        <thead>
          <tr>
            <th>Tip</th>
            <th>Hasta</th>
            <th>Klinik Deney</th>
            <th>İlaç</th>
            <th>Detay</th>
            <th>Durum</th>
            <th>Tarih</th>
          </tr>
        </thead>
        <tbody>
          ${rows.map((r) => `
            <tr>
              <td>${statusBadge(r.UyariTipi)}</td>
              <td><strong>${esc(r.HastaAdSoyad)}</strong></td>
              <td>${esc(r.DeneyAdi)}</td>
              <td><span class="badge badge-purple">${esc(r.IlacAdi)}</span></td>
              <td>${esc(r.Detay)}</td>
              <td>${statusBadge(r.DurumBilgisi)}</td>
              <td class="mono">${esc(r.Tarih)}</td>
            </tr>
          `).join('')}
        </tbody>
      </table>
    `;
  }

  function buildTrialStackedSvg(rows) {
    const maxTotal = Math.max(1, ...rows.map((r) => Number(r.Toplam || 0)));
    const rowH = 28;
    const height = rows.length * rowH + 34;
    const barStart = 215;
    const barMaxW = 240;

    let bars = '';
    rows.forEach((r, idx) => {
      const y = idx * rowH + 8;
      const label = r.DeneyAdi.length > 28 ? r.DeneyAdi.slice(0, 27) + '…' : r.DeneyAdi;
      const aW = (Number(r.Aktif) / maxTotal) * barMaxW;
      const tW = (Number(r.Tamamlandi) / maxTotal) * barMaxW;
      const dW = (Number(r.Durduruldu) / maxTotal) * barMaxW;
      bars += `
        <text x="4" y="${y + 15}" font-size="11" fill="#334155">${esc(label)}</text>
        <rect x="${barStart}" y="${y + 3}" width="${barMaxW}" height="15" rx="4" fill="#f1f5f9"/>
        <rect x="${barStart}" y="${y + 3}" width="${aW}" height="15" fill="#10b981"/>
        <rect x="${barStart + aW}" y="${y + 3}" width="${tW}" height="15" fill="#0284c7"/>
        <rect x="${barStart + aW + tW}" y="${y + 3}" width="${dW}" height="15" fill="#ef4444"/>
        <text x="${barStart + barMaxW + 8}" y="${y + 15}" font-size="11" font-weight="700" fill="#0f172a">${r.Toplam}</text>
      `;
    });

    return `
      <svg viewBox="0 0 490 ${height}" width="100%" style="max-height:320px;">
        ${bars}
        <g transform="translate(4, ${height - 16})">
          <rect x="0" y="0" width="10" height="10" rx="2" fill="#10b981"/><text x="14" y="9" font-size="11" fill="#475569">Aktif</text>
          <rect x="64" y="0" width="10" height="10" rx="2" fill="#0284c7"/><text x="78" y="9" font-size="11" fill="#475569">Tamamlandı</text>
          <rect x="160" y="0" width="10" height="10" rx="2" fill="#ef4444"/><text x="174" y="9" font-size="11" fill="#475569">Doz Durduruldu</text>
        </g>
      </svg>
    `;
  }

  function buildSideEffectDonutSvg(seMap) {
    const total = seMap.Hafif + seMap.Orta + seMap.Kritik || 1;
    const radius = 56;
    const circ = 2 * Math.PI * radius;
    const segments = [
      { label: 'Hafif', count: seMap.Hafif, color: '#10b981' },
      { label: 'Orta', count: seMap.Orta, color: '#f59e0b' },
      { label: 'Kritik', count: seMap.Kritik, color: '#ef4444' }
    ];

    let offset = 0;
    const arcs = segments.map((seg) => {
      const len = (seg.count / total) * circ;
      const arc = `<circle cx="90" cy="90" r="${radius}" fill="none" stroke="${seg.color}" stroke-width="24"
        stroke-dasharray="${len} ${circ - len}" stroke-dashoffset="-${offset}" transform="rotate(-90 90 90)" />`;
      offset += len;
      return arc;
    }).join('');

    return `
      <div style="display:flex;align-items:center;justify-content:space-around;flex-wrap:wrap;gap:16px;">
        <svg viewBox="0 0 180 180" width="180" height="180">
          ${arcs}
          <text x="90" y="86" text-anchor="middle" font-size="24" font-weight="800" fill="#0f172a">${seMap.Hafif + seMap.Orta + seMap.Kritik}</text>
          <text x="90" y="105" text-anchor="middle" font-size="11" fill="#64748b">Toplam Tepki</text>
        </svg>
        <div style="display:flex;flex-direction:column;gap:10px;min-width:170px;">
          ${segments.map((s) => `
            <div style="display:flex;align-items:center;justify-content:space-between;gap:12px;padding:8px 12px;border-radius:8px;background:#f8fafc;border:1px solid #e2e8f0;">
              <span style="display:flex;align-items:center;gap:8px;font-weight:600;">
                <span style="width:10px;height:10px;border-radius:50%;background:${s.color};display:inline-block;"></span>
                ${s.label}
              </span>
              <strong>${s.count} (%${Math.round((s.count / total) * 100)})</strong>
            </div>
          `).join('')}
        </div>
      </div>
    `;
  }

  function buildDrugThresholdSvg(rows) {
    const rowH = 26;
    const height = rows.length * rowH + 22;
    const labelW = 115;
    const maxW = 460; // 150% ölçeği
    const scaleX = (pct) => Math.min(pct, 160) / 160 * maxW;
    const line100 = labelW + scaleX(100);

    let items = '';
    rows.forEach((r, idx) => {
      const y = idx * rowH + 14;
      const pct = r.MaksimumGuvenliDozMG > 0 ? (Number(r.MaxVerilen) / Number(r.MaksimumGuvenliDozMG)) * 100 : 0;
      const fill = pct > 100 ? '#ef4444' : '#0f766e';
      items += `
        <text x="2" y="${y + 12}" font-size="11" font-weight="600" fill="#334155">${esc(r.IlacAdi)}</text>
        <rect x="${labelW}" y="${y + 2}" width="${maxW}" height="12" rx="4" fill="#f1f5f9"/>
        <rect x="${labelW}" y="${y + 2}" width="${scaleX(pct)}" height="12" rx="4" fill="${fill}"/>
        <text x="${labelW + maxW + 10}" y="${y + 12}" font-size="11" font-weight="700" fill="${fill}">
          ${fmtNum(r.MaxVerilen, 0)} / ${fmtNum(r.MaksimumGuvenliDozMG, 0)} mg (${Math.round(pct)}%)
        </text>
      `;
    });

    return `
      <svg viewBox="0 0 740 ${height}" width="100%" style="min-width:520px;">
        <line x1="${line100}" y1="6" x2="${line100}" y2="${height - 4}" stroke="#f59e0b" stroke-width="1.5" stroke-dasharray="4 3"/>
        <text x="${line100}" y="10" text-anchor="middle" font-size="10" font-weight="700" fill="#b45309">%100 Güvenli Sınır</text>
        ${items}
      </svg>
    `;
  }

  // ==========================================================================
  // 2. KLİNİK DENEYLER
  // ==========================================================================
  function renderTrials(container) {
    const trials = KlinikDB.query('SELECT * FROM vw_KlinikDeneyOzeti ORDER BY DeneyID').rows;

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Klinik Deney Protokolleri</h3>
            <p class="card-subtitle">Kayıt kaynağı: <code>vw_KlinikDeneyOzeti</code> &bull; Detay için <code>sp_DeneyRaporuGetir</code> kullanın</p>
          </div>
          <button class="btn btn-primary" id="btnAddTrial">+ Yeni Klinik Deney</button>
        </div>
        <div class="card-body">
          <div class="toolbar">
            <div class="toolbar-group">
              <input type="text" class="input" id="trialSearch" placeholder="Deney, ilaç veya hekim ara..." style="min-width:220px;" />
              <select class="select" id="trialPhaseFilter">
                <option value="">Tüm Fazlar</option>
                <option value="Faz 1">Faz 1</option>
                <option value="Faz 2">Faz 2</option>
                <option value="Faz 3">Faz 3</option>
                <option value="Faz 4">Faz 4</option>
              </select>
              <select class="select" id="trialStatusFilter">
                <option value="">Tüm Durumlar</option>
                <option value="Devam Ediyor">Devam Ediyor</option>
                <option value="Tamamlandı">Tamamlandı</option>
                <option value="Planlandı">Planlandı</option>
                <option value="Durduruldu">Durduruldu</option>
              </select>
            </div>
          </div>
          <div class="table-wrap" id="trialsTableWrap"></div>
        </div>
      </div>
    `;

    const drawTable = () => {
      const q = document.getElementById('trialSearch').value.toLowerCase();
      const faz = document.getElementById('trialPhaseFilter').value;
      const durum = document.getElementById('trialStatusFilter').value;

      const filtered = trials.filter((t) => {
        const matchQ = !q || [t.DeneyAdi, t.IlacAdi, t.EtkenMadde, t.SorumluHekim].some((f) => String(f).toLowerCase().includes(q));
        const matchF = !faz || t.Faz === faz;
        const matchD = !durum || t.DeneyDurumu === durum;
        return matchQ && matchF && matchD;
      });

      document.getElementById('trialsTableWrap').innerHTML = filtered.length ? `
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Deney Adı</th>
              <th>Faz</th>
              <th>İlaç (Maks Güvenli)</th>
              <th>Sorumlu Hekim</th>
              <th>Başlangıç</th>
              <th>Hasta</th>
              <th>Durum</th>
              <th>İşlemler</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.map((t) => `
              <tr>
                <td class="mono">${t.DeneyID}</td>
                <td><strong>${esc(t.DeneyAdi)}</strong></td>
                <td><span class="badge badge-purple">${esc(t.Faz)}</span></td>
                <td>${esc(t.IlacAdi)} <span class="badge badge-neutral">${fmtNum(t.MaksimumGuvenliDozMG, 0)} mg</span></td>
                <td>${esc(t.SorumluHekim)}<br><small style="color:#64748b">${esc(t.UzmanlikAlani)}</small></td>
                <td class="mono">${esc(t.BaslangicTarihi)}</td>
                <td><strong>${t.KayitliHastaSayisi}</strong></td>
                <td>${statusBadge(t.DeneyDurumu)}</td>
                <td>
                  <div class="toolbar-group">
                    <button class="btn btn-secondary btn-sm btn-trial-report" data-id="${t.DeneyID}">📄 Rapor</button>
                    <button class="btn btn-secondary btn-sm btn-trial-status" data-id="${t.DeneyID}" data-durum="${esc(t.DeneyDurumu)}">Durum</button>
                  </div>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      ` : '<div class="empty-state">Filtreye uygun klinik deney bulunamadı.</div>';

      document.querySelectorAll('.btn-trial-report').forEach((btn) => {
        btn.addEventListener('click', () => showTrialReportModal(Number(btn.dataset.id)));
      });
      document.querySelectorAll('.btn-trial-status').forEach((btn) => {
        btn.addEventListener('click', () => showTrialStatusModal(Number(btn.dataset.id), btn.dataset.durum));
      });
    };

    drawTable();
    document.getElementById('trialSearch').addEventListener('input', drawTable);
    document.getElementById('trialPhaseFilter').addEventListener('change', drawTable);
    document.getElementById('trialStatusFilter').addEventListener('change', drawTable);
    document.getElementById('btnAddTrial').addEventListener('click', showAddTrialModal);
  }

  function showTrialReportModal(deneyId) {
    const rep = KlinikDB.sp_DeneyRaporuGetir(deneyId);
    const s = rep.summary;
    if (!s) return;

    const body = `
      <div class="alert-box alert-info">
        <div><strong>SP Çağrısı:</strong> <code>EXEC dbo.sp_DeneyRaporuGetir @DeneyID = ${deneyId}</code></div>
      </div>
      <div class="kpi-grid" style="margin-bottom:14px;">
        <div class="kpi-card"><div class="kpi-label">İlaç</div><div class="kpi-value" style="font-size:17px;">${esc(s.IlacAdi)}</div><div class="kpi-sub">Maks: ${fmtNum(s.MaksimumGuvenliDozMG)} mg</div></div>
        <div class="kpi-card"><div class="kpi-label">Sorumlu Hekim</div><div class="kpi-value" style="font-size:16px;">${esc(s.SorumluHekim)}</div><div class="kpi-sub">${esc(s.UzmanlikAlani)}</div></div>
        <div class="kpi-card"><div class="kpi-label">Katılımcı</div><div class="kpi-value">${rep.participants.length}</div><div class="kpi-sub">${rep.overDoses.length} aşım &bull; ${rep.sideEffects.length} yan etki</div></div>
      </div>
      <h4 style="margin:12px 0 6px;">Kayıtlı Hastalar</h4>
      <div class="table-wrap">
        <table>
          <thead><tr><th>Hasta</th><th>Yaş / Kilo</th><th>Alerji</th><th>Doz Sayısı</th><th>Toplam mg</th><th>Durum</th></tr></thead>
          <tbody>
            ${rep.participants.length ? rep.participants.map((p) => `
              <tr>
                <td><strong>${esc(p.HastaAdSoyad)}</strong></td>
                <td>${p.Yas} yaş / ${p.Kilo} kg</td>
                <td>${esc(p.Alerjiler)}</td>
                <td>${p.DozSayisi}</td>
                <td>${fmtNum(p.ToplamDozMG)} mg</td>
                <td>${statusBadge(p.Durum)}</td>
              </tr>
            `).join('') : '<tr><td colspan="6" class="empty-state">Kayıtlı hasta yok.</td></tr>'}
          </tbody>
        </table>
      </div>
    `;
    openModal(`Deney Raporu #${s.DeneyID}: ${s.DeneyAdi}`, body, `<button class="btn btn-primary" id="mClose">Kapat</button>`, true);
    document.getElementById('mClose').addEventListener('click', closeModal);
  }

  function showTrialStatusModal(deneyId, currentDurum) {
    openModal(
      'Deney Durumunu Güncelle',
      `<div class="form-field">
        <label>Yeni Deney Durumu</label>
        <select class="select" id="newTrialStatus">
          ${['Planlandı', 'Devam Ediyor', 'Tamamlandı', 'Durduruldu'].map((d) => `<option value="${d}" ${d === currentDurum ? 'selected' : ''}>${d}</option>`).join('')}
        </select>
      </div>`,
      `<button class="btn btn-secondary" id="mCancel">İptal</button>
       <button class="btn btn-primary" id="mSave">Kaydet</button>`
    );
    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mSave').addEventListener('click', () => {
      const val = document.getElementById('newTrialStatus').value;
      KlinikDB.run('UPDATE KlinikDeneyler SET Durum = ? WHERE DeneyID = ?', [val, deneyId]);
      closeModal();
      showToast('Deney Güncellendi', `Deney #${deneyId} durumu "${val}" olarak kaydedildi.`, 'success');
      renderActiveSection();
    });
  }

  function showAddTrialModal() {
    const drugs = KlinikDB.query('SELECT IlacID, IlacAdi, MaksimumGuvenliDozMG FROM Ilaclar ORDER BY IlacAdi').rows;
    const docs = KlinikDB.query("SELECT DoktorID, (Unvan || ' ' || Ad || ' ' || Soyad) AS AdSoyad FROM Doktorlar ORDER BY Ad").rows;
    const today = new Date().toISOString().slice(0, 10);

    openModal(
      'Yeni Klinik Deney Oluştur',
      `<form id="formAddTrial" class="form-grid">
        <div class="form-field full">
          <label>Deney Adı *</label>
          <input class="input" id="tName" required placeholder="Örn: Faz 2 İmmünoterapi Güvenlik Çalışması" />
        </div>
        <div class="form-field">
          <label>İlaç *</label>
          <select class="select" id="tDrug">
            ${drugs.map((d) => `<option value="${d.IlacID}">${esc(d.IlacAdi)} (Maks ${d.MaksimumGuvenliDozMG} mg)</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label>Sorumlu Hekim *</label>
          <select class="select" id="tDoc">
            ${docs.map((d) => `<option value="${d.DoktorID}">${esc(d.AdSoyad)}</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label>Faz *</label>
          <select class="select" id="tFaz">
            <option>Faz 1</option><option selected>Faz 2</option><option>Faz 3</option><option>Faz 4</option>
          </select>
        </div>
        <div class="form-field">
          <label>Başlangıç Tarihi *</label>
          <input type="date" class="input" id="tDate" value="${today}" required />
        </div>
      </form>`,
      `<button class="btn btn-secondary" id="mCancel">İptal</button>
       <button class="btn btn-primary" id="mSave">Deney Ekle</button>`
    );

    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mSave').addEventListener('click', () => {
      try {
        const name = document.getElementById('tName').value.trim();
        if (!name) throw new Error('Deney adı zorunludur.');
        KlinikDB.run(
          `INSERT INTO KlinikDeneyler (IlacID, SorumluDoktorID, DeneyAdi, Faz, BaslangicTarihi, Durum) VALUES (?, ?, ?, ?, ?, 'Devam Ediyor')`,
          [
            Number(document.getElementById('tDrug').value),
            Number(document.getElementById('tDoc').value),
            name,
            document.getElementById('tFaz').value,
            document.getElementById('tDate').value
          ]
        );
        closeModal();
        showToast('Klinik Deney Eklendi', `"${name}" oluşturuldu.`, 'success');
        renderActiveSection();
      } catch (err) {
        showToast('Hata', err.message, 'trigger');
      }
    });
  }

  // ==========================================================================
  // 3. HASTALAR & KAYITLAR
  // ==========================================================================
  function renderPatients(container) {
    const patients = KlinikDB.query(`
      SELECT h.*,
             (SELECT COUNT(*) FROM HastaDeneyKayitlari hdk WHERE hdk.HastaID = h.HastaID) AS DeneySayisi
      FROM Hastalar h
      ORDER BY h.HastaID DESC
    `).rows;

    const enrollments = KlinikDB.query('SELECT * FROM vw_HastaGuvenlikTakibi ORDER BY KayitID DESC').rows;

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Hasta Kataloğu &amp; Alerji Takibi</h3>
            <p class="card-subtitle"><code>fn_HastaToplamAsimSayisi</code> ile hasta bazlı aşım rozetleri hesaplanır</p>
          </div>
          <div class="toolbar-group">
            <button class="btn btn-secondary" id="btnEnrollPatient">+ Deneye Hasta Kaydet</button>
            <button class="btn btn-primary" id="btnAddPatient">+ Yeni Hasta Ekle</button>
          </div>
        </div>
        <div class="card-body">
          <div class="toolbar">
            <input type="text" class="input" id="patientSearch" placeholder="Ad, soyad, kan grubu veya alerji ara..." style="min-width:260px;" />
          </div>
          <div class="table-wrap" id="patientsTableWrap"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Hasta Güvenlik Takip Görünümü <span class="badge badge-info">vw_HastaGuvenlikTakibi</span></h3>
            <p class="card-subtitle">Deney kayıtları bazında toplam uygulanan doz, aşım ve yan etki sayıları</p>
          </div>
        </div>
        <div class="card-body">
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Kayıt #</th>
                  <th>Hasta</th>
                  <th>Deney</th>
                  <th>İlaç</th>
                  <th>Doz Sayısı</th>
                  <th>Toplam mg</th>
                  <th>Aşım</th>
                  <th>Yan Etki</th>
                  <th>Kayıt Durumu</th>
                </tr>
              </thead>
              <tbody>
                ${enrollments.map((e) => `
                  <tr>
                    <td class="mono">${e.KayitID}</td>
                    <td><strong>${esc(e.HastaAdSoyad)}</strong><br><small style="color:#64748b">${e.Yas} yaş, ${e.Kilo} kg</small></td>
                    <td>${esc(e.DeneyAdi)}</td>
                    <td><span class="badge badge-purple">${esc(e.IlacAdi)}</span></td>
                    <td>${e.UygulananDozSayisi}</td>
                    <td class="mono">${fmtNum(e.ToplamVerilenDozMG)} mg</td>
                    <td>${e.DozAsimiSayisi > 0 ? `<span class="badge badge-danger">${e.DozAsimiSayisi}</span>` : '<span class="badge badge-neutral">0</span>'}</td>
                    <td>${e.YanEtkiSayisi > 0 ? `<span class="badge badge-warning">${e.YanEtkiSayisi}</span>` : '<span class="badge badge-neutral">0</span>'}</td>
                    <td>${statusBadge(e.DeneyKayitDurumu)}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    const drawPatients = () => {
      const q = document.getElementById('patientSearch').value.toLowerCase();
      const filtered = patients.filter((p) => !q || `${p.Ad} ${p.Soyad} ${p.KanGrubu} ${p.Alerjiler}`.toLowerCase().includes(q));

      document.getElementById('patientsTableWrap').innerHTML = filtered.length ? `
        <table>
          <thead>
            <tr>
              <th>#</th>
              <th>Ad Soyad</th>
              <th>Yaş / Cinsiyet</th>
              <th>Kilo</th>
              <th>Kan Grubu</th>
              <th>Alerjiler</th>
              <th>Deney</th>
              <th>Toplam Aşım (fn)</th>
              <th>İşlem</th>
            </tr>
          </thead>
          <tbody>
            ${filtered.map((p) => {
              const asimCnt = KlinikDB.fn_HastaToplamAsimSayisi(p.HastaID);
              return `
                <tr>
                  <td class="mono">${p.HastaID}</td>
                  <td><strong>${esc(p.Ad)} ${esc(p.Soyad)}</strong></td>
                  <td>${p.Yas} / ${esc(p.Cinsiyet)}</td>
                  <td class="mono">${fmtNum(p.Kilo)} kg</td>
                  <td><span class="badge badge-info">${esc(p.KanGrubu || '-')}</span></td>
                  <td>${p.Alerjiler && p.Alerjiler !== 'Yok' ? `<span class="badge badge-warning">${esc(p.Alerjiler)}</span>` : 'Yok'}</td>
                  <td>${p.DeneySayisi}</td>
                  <td>${asimCnt > 0 ? `<span class="badge badge-danger">${asimCnt} aşım</span>` : '<span class="badge badge-success">0</span>'}</td>
                  <td>
                    <div class="toolbar-group">
                      <button class="btn btn-secondary btn-sm btn-edit-patient" data-id="${p.HastaID}">Düzenle</button>
                      <button class="btn btn-danger btn-sm btn-del-patient" data-id="${p.HastaID}">Sil</button>
                    </div>
                  </td>
                </tr>
              `;
            }).join('')}
          </tbody>
        </table>
      ` : '<div class="empty-state">Aramaya uygun hasta bulunamadı.</div>';

      document.querySelectorAll('.btn-edit-patient').forEach((btn) => {
        btn.addEventListener('click', () => showPatientModal(Number(btn.dataset.id)));
      });
      document.querySelectorAll('.btn-del-patient').forEach((btn) => {
        btn.addEventListener('click', () => {
          const id = Number(btn.dataset.id);
          try {
            KlinikDB.run('DELETE FROM Hastalar WHERE HastaID = ?', [id]);
            showToast('Hasta Silindi', `Hasta #${id} silindi.`, 'success');
            renderActiveSection();
          } catch (err) {
            showToast('Yabancı Anahtar (FK) Koruması', 'Bu hastanın bağlı klinik deney kayıtları olduğu için silinemez: ' + err.message, 'trigger');
          }
        });
      });
    };

    drawPatients();
    document.getElementById('patientSearch').addEventListener('input', drawPatients);
    document.getElementById('btnAddPatient').addEventListener('click', () => showPatientModal(null));
    document.getElementById('btnEnrollPatient').addEventListener('click', showEnrollModal);
  }

  function showPatientModal(hastaId) {
    const existing = hastaId ? KlinikDB.query('SELECT * FROM Hastalar WHERE HastaID = ?', [hastaId]).rows[0] : null;
    openModal(
      existing ? `Hasta Düzenle (#${hastaId})` : 'Yeni Hasta Ekle',
      `<form class="form-grid">
        <div class="form-field"><label>Ad *</label><input class="input" id="pAd" value="${esc(existing ? existing.Ad : '')}" required /></div>
        <div class="form-field"><label>Soyad *</label><input class="input" id="pSoyad" value="${esc(existing ? existing.Soyad : '')}" required /></div>
        <div class="form-field"><label>Yaş (1-120) *</label><input type="number" class="input" id="pYas" min="1" max="120" value="${existing ? existing.Yas : 40}" required /></div>
        <div class="form-field"><label>Kilo (kg) *</label><input type="number" step="0.1" class="input" id="pKilo" min="1" value="${existing ? existing.Kilo : 70}" required /></div>
        <div class="form-field"><label>Cinsiyet *</label>
          <select class="select" id="pCins">
            ${['E', 'K', 'Diğer'].map((c) => `<option value="${c}" ${existing && existing.Cinsiyet === c ? 'selected' : ''}>${c}</option>`).join('')}
          </select>
        </div>
        <div class="form-field"><label>Kan Grubu</label>
          <select class="select" id="pKan">
            ${['A Rh+', 'A Rh-', 'B Rh+', 'B Rh-', 'AB Rh+', 'AB Rh-', '0 Rh+', '0 Rh-'].map((k) => `<option value="${k}" ${existing && existing.KanGrubu === k ? 'selected' : ''}>${k}</option>`).join('')}
          </select>
        </div>
        <div class="form-field full"><label>Alerjiler</label><input class="input" id="pAlerji" value="${esc(existing ? existing.Alerjiler : 'Yok')}" /></div>
      </form>`,
      `<button class="btn btn-secondary" id="mCancel">İptal</button>
       <button class="btn btn-primary" id="mSave">${existing ? 'Güncelle' : 'Hasta Kaydet'}</button>`
    );

    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mSave').addEventListener('click', () => {
      try {
        const ad = document.getElementById('pAd').value.trim();
        const soyad = document.getElementById('pSoyad').value.trim();
        const yas = Number(document.getElementById('pYas').value);
        const kilo = Number(document.getElementById('pKilo').value);
        const cins = document.getElementById('pCins').value;
        const kan = document.getElementById('pKan').value;
        const alerji = document.getElementById('pAlerji').value.trim() || 'Yok';
        if (!ad || !soyad) throw new Error('Ad ve soyad zorunludur.');

        if (existing) {
          KlinikDB.run(
            `UPDATE Hastalar SET Ad=?, Soyad=?, Yas=?, Kilo=?, Cinsiyet=?, KanGrubu=?, Alerjiler=? WHERE HastaID=?`,
            [ad, soyad, yas, kilo, cins, kan, alerji, hastaId]
          );
          showToast('Hasta Güncellendi', `${ad} ${soyad} güncellendi.`, 'success');
        } else {
          KlinikDB.run(
            `INSERT INTO Hastalar (Ad, Soyad, Yas, Kilo, Cinsiyet, KanGrubu, Alerjiler) VALUES (?, ?, ?, ?, ?, ?, ?)`,
            [ad, soyad, yas, kilo, cins, kan, alerji]
          );
          showToast('Hasta Eklendi', `${ad} ${soyad} sisteme eklendi.`, 'success');
        }
        closeModal();
        renderActiveSection();
      } catch (err) {
        showToast('Kısıt / Doğrulama Hatası', err.message, 'trigger');
      }
    });
  }

  function showEnrollModal() {
    const trials = KlinikDB.query('SELECT DeneyID, DeneyAdi, Faz FROM KlinikDeneyler ORDER BY DeneyID').rows;
    const patients = KlinikDB.query('SELECT HastaID, Ad, Soyad, Yas FROM Hastalar ORDER BY Ad, Soyad').rows;
    const today = new Date().toISOString().slice(0, 10);

    openModal(
      'Hastayı Klinik Deneye Kaydet',
      `<div class="form-grid">
        <div class="form-field full">
          <label>Klinik Deney *</label>
          <select class="select" id="enDeney">
            ${trials.map((t) => `<option value="${t.DeneyID}">#${t.DeneyID} ${esc(t.DeneyAdi)} (${esc(t.Faz)})</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label>Hasta *</label>
          <select class="select" id="enHasta">
            ${patients.map((p) => `<option value="${p.HastaID}">${esc(p.Ad)} ${esc(p.Soyad)} (${p.Yas} yaş)</option>`).join('')}
          </select>
        </div>
        <div class="form-field">
          <label>Katılım Tarihi *</label>
          <input type="date" class="input" id="enDate" value="${today}" />
        </div>
      </div>`,
      `<button class="btn btn-secondary" id="mCancel">İptal</button>
       <button class="btn btn-primary" id="mSave">Kaydı Oluştur</button>`
    );

    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mSave').addEventListener('click', () => {
      try {
        KlinikDB.run(
          `INSERT INTO HastaDeneyKayitlari (DeneyID, HastaID, BaslangicTarihi, Durum) VALUES (?, ?, ?, 'Aktif')`,
          [
            Number(document.getElementById('enDeney').value),
            Number(document.getElementById('enHasta').value),
            document.getElementById('enDate').value
          ]
        );
        closeModal();
        showToast('Deney Kaydı Oluşturuldu', 'Hasta klinik deneye Aktif olarak kaydedildi.', 'success');
        renderActiveSection();
      } catch (err) {
        showToast('UNIQUE Kısıt Uyarısı', 'Bu hasta seçilen deneye zaten kayıtlı olabilir: ' + err.message, 'trigger');
      }
    });
  }

  // ==========================================================================
  // 4. İLAÇLAR & DOKTORLAR
  // ==========================================================================
  function renderDrugsAndDoctors(container) {
    const drugs = KlinikDB.query('SELECT * FROM Ilaclar ORDER BY IlacID').rows;
    const docs = KlinikDB.query(`
      SELECT d.*, COUNT(kd.DeneyID) AS DeneySayisi
      FROM Doktorlar d
      LEFT JOIN KlinikDeneyler kd ON d.DoktorID = kd.SorumluDoktorID
      GROUP BY d.DoktorID
      ORDER BY d.DoktorID
    `).rows;

    container.innerHTML = `
      <div class="tabs">
        <button class="tab-btn ${state.drugsSubTab === 'drugs' ? 'active' : ''}" data-sub="drugs">💊 İlaç Kataloğu &amp; Doz Hesaplayıcı</button>
        <button class="tab-btn ${state.drugsSubTab === 'doctors' ? 'active' : ''}" data-sub="doctors">👨‍⚕️ Sorumlu Doktorlar</button>
      </div>

      ${state.drugsSubTab === 'drugs' ? `
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Skaler Fonksiyon Testi: <code>fn_AsimMiktariHesapla</code></h3>
              <p class="card-subtitle">Uygulanmak istenen dozun güvenli sınırı aşıp aşmadığını canlı hesaplayın</p>
            </div>
          </div>
          <div class="card-body">
            <div class="form-grid" style="align-items:end;">
              <div class="form-field">
                <label>İlaç Seçin</label>
                <select class="select" id="calcDrug">
                  ${drugs.map((d) => `<option value="${d.IlacID}">${esc(d.IlacAdi)} (${esc(d.EtkenMadde)}) — Maks ${d.MaksimumGuvenliDozMG} mg</option>`).join('')}
                </select>
              </div>
              <div class="form-field">
                <label>Planlanan Doz (mg)</label>
                <input type="number" step="0.1" class="input" id="calcDose" value="450" />
              </div>
            </div>
            <div id="calcResultBox" style="margin-top:12px;"></div>
          </div>
        </div>

        <div class="card">
          <div class="card-header">
            <h3 class="card-title">İlaçlar ve Güvenli Doz Sınırları</h3>
            <button class="btn btn-primary btn-sm" id="btnAddDrug">+ Yeni İlaç Ekle</button>
          </div>
          <div class="card-body">
            <div class="table-wrap">
              <table>
                <thead>
                  <tr><th>#</th><th>İlaç Adı</th><th>Etken Madde</th><th>Standart Doz</th><th>Maks. Güvenli Doz</th><th>Güvenlik Aralığı</th></tr>
                </thead>
                <tbody>
                  ${drugs.map((d) => {
                    const ratio = Math.round((d.StandartDozMG / d.MaksimumGuvenliDozMG) * 100);
                    return `
                      <tr>
                        <td class="mono">${d.IlacID}</td>
                        <td><strong>${esc(d.IlacAdi)}</strong></td>
                        <td>${esc(d.EtkenMadde)}</td>
                        <td class="mono">${fmtNum(d.StandartDozMG)} mg</td>
                        <td class="mono"><strong>${fmtNum(d.MaksimumGuvenliDozMG)} mg</strong></td>
                        <td style="min-width:150px;">
                          <small style="color:#64748b">Standart / Maks: %${ratio}</small>
                          <div class="dose-bar-track"><div class="dose-bar-fill" style="width:${ratio}%;background:#0f766e;"></div></div>
                        </td>
                      </tr>
                    `;
                  }).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ` : `
        <div class="card">
          <div class="card-header">
            <h3 class="card-title">Sorumlu Araştırmacı Hekimler</h3>
            <button class="btn btn-primary btn-sm" id="btnAddDoc">+ Yeni Doktor Ekle</button>
          </div>
          <div class="card-body">
            <div class="table-wrap">
              <table>
                <thead><tr><th>#</th><th>Unvan &amp; Ad Soyad</th><th>Uzmanlık Alanı</th><th>Telefon</th><th>Yönettiği Deney</th></tr></thead>
                <tbody>
                  ${docs.map((d) => `
                    <tr>
                      <td class="mono">${d.DoktorID}</td>
                      <td><strong>${esc(d.Unvan)} ${esc(d.Ad)} ${esc(d.Soyad)}</strong></td>
                      <td>${esc(d.UzmanlikAlani)}</td>
                      <td class="mono">${esc(d.Telefon || '-')}</td>
                      <td><span class="badge badge-info">${d.DeneySayisi} deney</span></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `}
    `;

    container.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.drugsSubTab = btn.dataset.sub;
        renderActiveSection();
      });
    });

    if (state.drugsSubTab === 'drugs') {
      const updateCalc = () => {
        const drugId = document.getElementById('calcDrug').value;
        const dose = Number(document.getElementById('calcDose').value || 0);
        const res = KlinikDB.fn_AsimMiktariHesapla(drugId, dose);
        const box = document.getElementById('calcResultBox');
        if (res.asimVar) {
          box.innerHTML = `<div class="alert-box alert-danger">⚠️ <strong>DOZ AŞIMI TESPİT EDİLDİ:</strong> Maksimum güvenli sınır (${fmtNum(res.maxDoz)} mg) <strong>+${fmtNum(res.asimMiktari)} mg</strong> aşılıyor! Kayıt edilirse trigger otomatik çalışır.</div>`;
        } else {
          box.innerHTML = `<div class="alert-box alert-success">✅ <strong>GÜVENLİ ARALIK:</strong> Maksimum güvenli sınır (${fmtNum(res.maxDoz)} mg) içinde. Hesaplanan aşım: <strong>0.00 mg</strong>.</div>`;
        }
      };
      updateCalc();
      document.getElementById('calcDrug').addEventListener('change', updateCalc);
      document.getElementById('calcDose').addEventListener('input', updateCalc);
      document.getElementById('btnAddDrug').addEventListener('click', showAddDrugModal);
    } else {
      document.getElementById('btnAddDoc').addEventListener('click', showAddDocModal);
    }
  }

  function showAddDrugModal() {
    openModal(
      'Yeni İlaç Tanımla',
      `<div class="form-grid">
        <div class="form-field"><label>İlaç Adı *</label><input class="input" id="dAdi" required /></div>
        <div class="form-field"><label>Etken Madde *</label><input class="input" id="dEtken" required /></div>
        <div class="form-field"><label>Standart Doz (mg) *</label><input type="number" step="0.1" class="input" id="dStd" value="50" /></div>
        <div class="form-field"><label>Maksimum Güvenli Doz (mg) *</label><input type="number" step="0.1" class="input" id="dMax" value="100" /></div>
      </div>`,
      `<button class="btn btn-secondary" id="mCancel">İptal</button>
       <button class="btn btn-primary" id="mSave">İlaç Ekle</button>`
    );
    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mSave').addEventListener('click', () => {
      try {
        const adi = document.getElementById('dAdi').value.trim();
        const etken = document.getElementById('dEtken').value.trim();
        const std = Number(document.getElementById('dStd').value);
        const max = Number(document.getElementById('dMax').value);
        if (!adi || !etken) throw new Error('İlaç adı ve etken madde zorunludur.');
        KlinikDB.run(
          `INSERT INTO Ilaclar (IlacAdi, EtkenMadde, StandartDozMG, MaksimumGuvenliDozMG) VALUES (?, ?, ?, ?)`,
          [adi, etken, std, max]
        );
        closeModal();
        showToast('İlaç Eklendi', `${adi} kataloğa eklendi.`, 'success');
        renderActiveSection();
      } catch (err) {
        showToast('CHECK / UNIQUE Kısıt Hatası', err.message, 'trigger');
      }
    });
  }

  function showAddDocModal() {
    openModal(
      'Yeni Sorumlu Doktor Ekle',
      `<div class="form-grid">
        <div class="form-field"><label>Unvan *</label><input class="input" id="docUnvan" value="Uzm. Dr." /></div>
        <div class="form-field"><label>Ad *</label><input class="input" id="docAd" /></div>
        <div class="form-field"><label>Soyad *</label><input class="input" id="docSoyad" /></div>
        <div class="form-field"><label>Uzmanlık Alanı *</label><input class="input" id="docUzm" /></div>
        <div class="form-field full"><label>Telefon</label><input class="input" id="docTel" placeholder="0532..." /></div>
      </div>`,
      `<button class="btn btn-secondary" id="mCancel">İptal</button>
       <button class="btn btn-primary" id="mSave">Doktor Ekle</button>`
    );
    document.getElementById('mCancel').addEventListener('click', closeModal);
    document.getElementById('mSave').addEventListener('click', () => {
      try {
        const unvan = document.getElementById('docUnvan').value.trim();
        const ad = document.getElementById('docAd').value.trim();
        const soyad = document.getElementById('docSoyad').value.trim();
        const uzm = document.getElementById('docUzm').value.trim();
        const tel = document.getElementById('docTel').value.trim() || null;
        if (!unvan || !ad || !soyad || !uzm) throw new Error('Tüm zorunlu alanları doldurun.');
        KlinikDB.run(
          `INSERT INTO Doktorlar (Ad, Soyad, Unvan, UzmanlikAlani, Telefon) VALUES (?, ?, ?, ?, ?)`,
          [ad, soyad, unvan, uzm, tel]
        );
        closeModal();
        showToast('Doktor Eklendi', `${unvan} ${ad} ${soyad} eklendi.`, 'success');
        renderActiveSection();
      } catch (err) {
        showToast('Kayıt Hatası', err.message, 'trigger');
      }
    });
  }

  // ==========================================================================
  // 5. DOZ UYGULAMA, AŞIMLAR & YAN ETKİLER (TRIGGER CANLI DEMO)
  // ==========================================================================
  function renderSafety(container) {
    const enrollments = KlinikDB.query(`
      SELECT hdk.KayitID, hdk.Durum, (h.Ad || ' ' || h.Soyad) AS HastaAdSoyad,
             h.Kilo, h.Alerjiler, kd.DeneyAdi, i.IlacAdi, i.StandartDozMG, i.MaksimumGuvenliDozMG
      FROM HastaDeneyKayitlari hdk
      INNER JOIN Hastalar h ON hdk.HastaID = h.HastaID
      INNER JOIN KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
      INNER JOIN Ilaclar i ON kd.IlacID = i.IlacID
      ORDER BY hdk.KayitID
    `).rows;

    const doses = KlinikDB.query(`
      SELECT idd.*, (h.Ad || ' ' || h.Soyad) AS HastaAdSoyad, kd.DeneyAdi,
             i.IlacAdi, i.MaksimumGuvenliDozMG,
             CASE WHEN da.AsimID IS NOT NULL THEN 1 ELSE 0 END AS AsimVar
      FROM IlacDozlari idd
      INNER JOIN HastaDeneyKayitlari hdk ON idd.KayitID = hdk.KayitID
      INNER JOIN Hastalar h ON hdk.HastaID = h.HastaID
      INNER JOIN KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
      INNER JOIN Ilaclar i ON kd.IlacID = i.IlacID
      LEFT JOIN DozAsimlari da ON idd.DozTakipID = da.DozTakipID
      ORDER BY idd.DozTakipID DESC
    `).rows;

    const overdoses = KlinikDB.query(`
      SELECT da.*, idd.VerilenDozMG, i.IlacAdi, i.MaksimumGuvenliDozMG,
             (h.Ad || ' ' || h.Soyad) AS HastaAdSoyad, kd.DeneyAdi
      FROM DozAsimlari da
      INNER JOIN IlacDozlari idd ON da.DozTakipID = idd.DozTakipID
      INNER JOIN HastaDeneyKayitlari hdk ON idd.KayitID = hdk.KayitID
      INNER JOIN Hastalar h ON hdk.HastaID = h.HastaID
      INNER JOIN KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
      INNER JOIN Ilaclar i ON kd.IlacID = i.IlacID
      ORDER BY da.AsimID DESC
    `).rows;

    const sideEffects = KlinikDB.query(`
      SELECT ye.*, idd.VerilenDozMG, i.IlacAdi, (h.Ad || ' ' || h.Soyad) AS HastaAdSoyad,
             hdk.KayitID, hdk.Durum AS KayitDurumu
      FROM YanEtkilerVeTepkiler ye
      INNER JOIN IlacDozlari idd ON ye.DozTakipID = idd.DozTakipID
      INNER JOIN HastaDeneyKayitlari hdk ON idd.KayitID = hdk.KayitID
      INNER JOIN Hastalar h ON hdk.HastaID = h.HastaID
      INNER JOIN KlinikDeneyler kd ON hdk.DeneyID = kd.DeneyID
      INNER JOIN Ilaclar i ON kd.IlacID = i.IlacID
      ORDER BY ye.YanEtkiID DESC
    `).rows;

    container.innerHTML = `
      <div class="tabs">
        <button class="tab-btn ${state.safetySubTab === 'doses' ? 'active' : ''}" data-sub="doses">💉 Doz Uygulama &amp; SP/Trigger Demo</button>
        <button class="tab-btn ${state.safetySubTab === 'overdoses' ? 'active' : ''}" data-sub="overdoses">⚠️ Doz Aşımları (${overdoses.length})</button>
        <button class="tab-btn ${state.safetySubTab === 'sideEffects' ? 'active' : ''}" data-sub="sideEffects">🚨 Yan Etkiler &amp; Tepkiler (${sideEffects.length})</button>
      </div>

      ${state.safetySubTab === 'doses' ? `
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Yeni İlaç Dozu Uygula <span class="badge badge-info">sp_IlacDozKaydiEkle + trg_IlacDozlari_DozAsimiKontrol</span></h3>
              <p class="card-subtitle">Maksimum güvenli dozun üzerinde bir değer girdiğinizde SQLite trigger otomatik olarak <code>DozAsimlari</code> tablosuna kayıt açar</p>
            </div>
          </div>
          <div class="card-body">
            <div class="form-grid">
              <div class="form-field full">
                <label>Hasta Deney Kaydı *</label>
                <select class="select" id="doseKayitSelect">
                  ${enrollments.map((e) => `
                    <option value="${e.KayitID}" data-max="${e.MaksimumGuvenliDozMG}" data-std="${e.StandartDozMG}" data-kilo="${e.Kilo}" data-alerji="${esc(e.Alerjiler)}" data-durum="${esc(e.Durum)}" data-ilac="${esc(e.IlacAdi)}">
                      #${e.KayitID} — ${esc(e.HastaAdSoyad)} | ${esc(e.IlacAdi)} (Maks ${e.MaksimumGuvenliDozMG} mg) [${esc(e.Durum)}]
                    </option>
                  `).join('')}
                </select>
              </div>
              <div class="form-field">
                <label>Verilen Doz (mg) *</label>
                <input type="number" step="0.1" class="input" id="doseAmountInput" value="500" />
              </div>
              <div class="form-field">
                <label>Uygulayan Personel *</label>
                <input class="input" id="doseStaffInput" value="Hemşire Selin Ak" />
              </div>
              <div class="form-field full">
                <label>Opsiyonel Müdahale Notu (Aşım varsa anında müdahale kaydı için)</label>
                <input class="input" id="doseNoteInput" placeholder="Boş bırakılırsa Trigger otomatik 'Müdahale Bekliyor' kaydı oluşturur..." />
              </div>
            </div>
            <div id="doseLivePreview" style="margin-top:12px;"></div>
            <div style="margin-top:12px;display:flex;justify-content:flex-end;">
              <button class="btn btn-primary" id="btnSubmitDose">💉 Dozu Kaydet (SP Çalıştır)</button>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3 class="card-title">Son Uygulanan İlaç Dozları (${doses.length})</h3></div>
          <div class="card-body">
            <div class="table-wrap">
              <table>
                <thead><tr><th>Doz #</th><th>Hasta</th><th>İlaç</th><th>Verilen Doz</th><th>Maks Güvenli</th><th>Personel</th><th>Zaman</th><th>Güvenlik</th></tr></thead>
                <tbody>
                  ${doses.map((d) => `
                    <tr>
                      <td class="mono">${d.DozTakipID}</td>
                      <td><strong>${esc(d.HastaAdSoyad)}</strong></td>
                      <td>${esc(d.IlacAdi)}</td>
                      <td class="mono"><strong>${fmtNum(d.VerilenDozMG)} mg</strong></td>
                      <td class="mono">${fmtNum(d.MaksimumGuvenliDozMG)} mg</td>
                      <td>${esc(d.UygulayanPersonel)}</td>
                      <td class="mono">${esc(d.VerilmeZamani)}</td>
                      <td>${d.AsimVar ? '<span class="badge badge-danger">Aşım Tespit</span>' : '<span class="badge badge-success">Normal</span>'}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ` : state.safetySubTab === 'overdoses' ? `
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Doz Aşımı Kayıtları &amp; Müdahale Takibi</h3>
              <p class="card-subtitle">Güvenli sınır aşıldığında <code>trg_IlacDozlari_DozAsimiKontrol</code> tarafından otomatik doldurulur</p>
            </div>
          </div>
          <div class="card-body">
            <div class="table-wrap">
              <table>
                <thead><tr><th>Aşım #</th><th>Hasta</th><th>İlaç</th><th>Verilen / Maks</th><th>Aşım Miktarı</th><th>Durum</th><th>Müdahale Notu</th><th>İşlem</th></tr></thead>
                <tbody>
                  ${overdoses.map((o) => `
                    <tr>
                      <td class="mono">${o.AsimID}</td>
                      <td><strong>${esc(o.HastaAdSoyad)}</strong><br><small style="color:#64748b">${esc(o.DeneyAdi)}</small></td>
                      <td><span class="badge badge-purple">${esc(o.IlacAdi)}</span></td>
                      <td class="mono">${fmtNum(o.VerilenDozMG)} / ${fmtNum(o.MaksimumGuvenliDozMG)} mg</td>
                      <td><span class="badge badge-danger">+${fmtNum(o.AsimMiktariMG)} mg</span></td>
                      <td>${o.MudahaleEdildiMi ? statusBadge('Müdahale Edildi') : statusBadge('Müdahale Bekliyor')}</td>
                      <td style="max-width:280px;">${esc(o.MudahaleNotu || '-')}</td>
                      <td><button class="btn btn-secondary btn-sm btn-intervene" data-id="${o.AsimID}" data-note="${esc(o.MudahaleNotu || '')}">Müdahale Kaydet</button></td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ` : `
        <div class="card">
          <div class="card-header">
            <div>
              <h3 class="card-title">Yan Etki Bildir <span class="badge badge-danger">trg_YanEtkiler_KritikDurumKontrol</span></h3>
              <p class="card-subtitle"><strong>Kritik</strong> ciddiyet seçildiğinde trigger otomatik olarak <code>DozDurdurulduMu = 1</code> yapar ve hastanın deney kaydını <code>Doz Durduruldu</code> durumuna çeker</p>
            </div>
          </div>
          <div class="card-body">
            <div class="form-grid">
              <div class="form-field full">
                <label>İlgili Doz Kaydı *</label>
                <select class="select" id="seDoseSelect">
                  ${doses.map((d) => `<option value="${d.DozTakipID}">Doz #${d.DozTakipID} — ${esc(d.HastaAdSoyad)} | ${esc(d.IlacAdi)} (${fmtNum(d.VerilenDozMG)} mg)</option>`).join('')}
                </select>
              </div>
              <div class="form-field">
                <label>Belirti / Reaksiyon *</label>
                <input class="input" id="seSymptom" placeholder="Örn: Şiddetli dispne ve hipotansiyon" />
              </div>
              <div class="form-field">
                <label>Ciddiyet Seviyesi *</label>
                <select class="select" id="seSeverity">
                  <option value="Hafif">Hafif</option>
                  <option value="Orta">Orta</option>
                  <option value="Kritik" selected>Kritik (Trigger ile Dozu Durdurur!)</option>
                </select>
              </div>
            </div>
            <div style="margin-top:12px;display:flex;justify-content:flex-end;">
              <button class="btn btn-danger" id="btnSubmitSideEffect">🚨 Yan Etki Bildir</button>
            </div>
          </div>
        </div>

        <div class="card">
          <div class="card-header"><h3 class="card-title">Bildirilen Yan Etkiler ve Tepkiler (${sideEffects.length})</h3></div>
          <div class="card-body">
            <div class="table-wrap">
              <table>
                <thead><tr><th>#</th><th>Hasta</th><th>İlaç</th><th>Belirti</th><th>Ciddiyet</th><th>Doz Durduruldu</th><th>Deney Kayıt Durumu</th><th>Rapor Tarihi</th></tr></thead>
                <tbody>
                  ${sideEffects.map((s) => `
                    <tr>
                      <td class="mono">${s.YanEtkiID}</td>
                      <td><strong>${esc(s.HastaAdSoyad)}</strong></td>
                      <td>${esc(s.IlacAdi)}</td>
                      <td>${esc(s.Belirti)}</td>
                      <td>${statusBadge(s.CiddiyetSeviyesi)}</td>
                      <td>${s.DozDurdurulduMu ? '<span class="badge badge-danger">Evet (1)</span>' : '<span class="badge badge-neutral">Hayır (0)</span>'}</td>
                      <td>${statusBadge(s.KayitDurumu)}</td>
                      <td class="mono">${esc(s.RaporTarihi)}</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      `}
    `;

    container.querySelectorAll('.tab-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        state.safetySubTab = btn.dataset.sub;
        renderActiveSection();
      });
    });

    if (state.safetySubTab === 'doses') {
      const updatePreview = () => {
        const sel = document.getElementById('doseKayitSelect');
        const opt = sel.options[sel.selectedIndex];
        if (!opt) return;
        const max = Number(opt.dataset.max);
        const std = Number(opt.dataset.std);
        const kilo = opt.dataset.kilo;
        const alerji = opt.dataset.alerji;
        const durum = opt.dataset.durum;
        const val = Number(document.getElementById('doseAmountInput').value || 0);
        const box = document.getElementById('doseLivePreview');

        const stopWarn = durum === 'Doz Durduruldu'
          ? `<div class="alert-box alert-warning">⚠️ Bu hastanın deney kaydı şu an <strong>Doz Durduruldu</strong> durumunda!</div>`
          : '';

        if (val > max) {
          box.innerHTML = stopWarn + `<div class="alert-box alert-danger">⚡ <strong>GÜVENLİ SINIR AŞILIYOR:</strong> ${fmtNum(val)} mg &gt; Maks ${fmtNum(max)} mg (Aşım: <strong>+${fmtNum(val - max)} mg</strong>). Kaydedildiğinde <code>trg_IlacDozlari_DozAsimiKontrol</code> tetiklenecektir! (Hasta: ${kilo} kg, Alerji: ${esc(alerji)})</div>`;
        } else {
          box.innerHTML = stopWarn + `<div class="alert-box alert-info">ℹ️ Standart doz: ${fmtNum(std)} mg &bull; Maksimum güvenli doz: ${fmtNum(max)} mg &bull; Hasta: ${kilo} kg, Alerji: ${esc(alerji)}.</div>`;
        }
      };
      updatePreview();
      document.getElementById('doseKayitSelect').addEventListener('change', updatePreview);
      document.getElementById('doseAmountInput').addEventListener('input', updatePreview);

      document.getElementById('btnSubmitDose').addEventListener('click', () => {
        try {
          const kayitId = document.getElementById('doseKayitSelect').value;
          const amount = document.getElementById('doseAmountInput').value;
          const staff = document.getElementById('doseStaffInput').value;
          const note = document.getElementById('doseNoteInput').value;
          const res = KlinikDB.sp_IlacDozKaydiEkle(kayitId, amount, staff, note || null);
          if (res.triggerFired) {
            showToast(
              '⚡ Trigger Tetiklendi: trg_IlacDozlari_DozAsimiKontrol',
              `${res.hastaAdSoyad} (${res.ilacAdi}) için +${fmtNum(res.hesaplananAsimMg)} mg aşım DozAsimlari tablosuna eklendi!`,
              'trigger'
            );
          } else {
            showToast('Doz Kaydedildi', `DozTakipID #${res.eklenenDozTakipId} güvenli sınır içinde kaydedildi.`, 'success');
          }
          renderActiveSection();
        } catch (err) {
          showToast('Hata', err.message, 'trigger');
        }
      });
    } else if (state.safetySubTab === 'overdoses') {
      document.querySelectorAll('.btn-intervene').forEach((btn) => {
        btn.addEventListener('click', () => {
          const asimId = Number(btn.dataset.id);
          const curNote = btn.dataset.note;
          openModal(
            `Doz Aşımı Müdahalesi (#${asimId})`,
            `<div class="form-field">
              <label>Klinik Müdahale Notu *</label>
              <textarea class="textarea" rows="4" id="intNote">${esc(curNote)}</textarea>
            </div>`,
            `<button class="btn btn-secondary" id="mCancel">İptal</button>
             <button class="btn btn-primary" id="mSave">Müdahaleyi Onayla</button>`
          );
          document.getElementById('mCancel').addEventListener('click', closeModal);
          document.getElementById('mSave').addEventListener('click', () => {
            const note = document.getElementById('intNote').value.trim();
            if (!note) return showToast('Uyarı', 'Lütfen müdahale notu girin.', 'trigger');
            KlinikDB.run('UPDATE DozAsimlari SET MudahaleEdildiMi = 1, MudahaleNotu = ? WHERE AsimID = ?', [note, asimId]);
            closeModal();
            showToast('Müdahale Kaydedildi', `Aşım #${asimId} müdahale edildi olarak işaretlendi.`, 'success');
            renderActiveSection();
          });
        });
      });
    } else {
      document.getElementById('btnSubmitSideEffect').addEventListener('click', () => {
        try {
          const dozId = document.getElementById('seDoseSelect').value;
          const symptom = document.getElementById('seSymptom').value.trim();
          const severity = document.getElementById('seSeverity').value;
          if (!symptom) throw new Error('Lütfen belirti açıklamasını girin.');
          const res = KlinikDB.addSideEffect(dozId, symptom, severity);
          if (res.triggerFired) {
            showToast(
              '🛑 Trigger Tetiklendi: trg_YanEtkiler_KritikDurumKontrol',
              `${res.hastaAdSoyad} için DozDurdurulduMu = 1 ve Deney Kaydı "${res.yeniKayitDurumu}" yapıldı!`,
              'trigger'
            );
          } else {
            showToast('Yan Etki Kaydedildi', `YanEtkiID #${res.yanEtkiId} (${severity}) kaydedildi.`, 'success');
          }
          renderActiveSection();
        } catch (err) {
          showToast('Hata', err.message, 'trigger');
        }
      });
    }
  }

  // ==========================================================================
  // 6. CANLI SQL KONSOLU
  // ==========================================================================
  function renderConsole(container) {
    const presets = window.KlinikSchema.PRESET_QUERIES;
    const refs = window.KlinikSchema.TSQL_REFERENCE;

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Canlı SQLite WASM Sorgu Editörü</h3>
            <p class="card-subtitle"><code>sql/sorgular.sql</code> ve <code>sql/viewlar.sql</code> sorgularını veya kendi SQL sorgularınızı tarayıcıda canlı çalıştırın</p>
          </div>
          <button class="btn btn-primary" id="btnRunSql">▶ Sorguyu Çalıştır</button>
        </div>
        <div class="card-body">
          <div class="preset-chips">
            ${presets.map((p) => `<button class="chip-btn" data-qid="${p.id}">${esc(p.title)}</button>`).join('')}
          </div>
          <textarea class="sql-editor" id="sqlEditorInput">${esc(state.lastConsoleSql)}</textarea>
          <div id="sqlResultArea" style="margin-top:16px;"></div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">SQL Server (T-SQL) Programlanabilirlik Nesneleri Referansı</h3>
            <p class="card-subtitle">Depodaki <code>sql/viewlar.sql</code>, <code>sql/fonksiyonlar_ve_procedureler.sql</code> ve <code>sql/triggerlar.sql</code> özeti</p>
          </div>
        </div>
        <div class="card-body">
          <div class="grid-3">
            ${refs.map((r) => `
              <div style="border:1px solid var(--border);border-radius:10px;padding:12px 14px;background:var(--surface-alt);">
                <div style="margin-bottom:6px;">${statusBadge(r.kind)}</div>
                <div class="mono" style="font-weight:700;color:var(--text);margin-bottom:4px;">${esc(r.name)}</div>
                <div style="font-size:12.5px;color:var(--text-muted);">${esc(r.desc)}</div>
              </div>
            `).join('')}
          </div>
        </div>
      </div>
    `;

    const renderResult = (res, err) => {
      const area = document.getElementById('sqlResultArea');
      if (err) {
        area.innerHTML = `<div class="alert-box alert-danger"><strong>SQL Hatası:</strong> ${esc(err.message)}</div>`;
        return;
      }
      if (!res) return;
      if (!res.columns.length) {
        area.innerHTML = `<div class="alert-box alert-success">✅ Komut başarıyla çalıştırıldı (${res.elapsedMs} ms, etkilenen satır: ${res.changes}).</div>`;
        return;
      }
      area.innerHTML = `
        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <span class="badge badge-success">✅ ${res.rowCount} satır döndü</span>
          <span class="mono" style="color:#64748b;">Süre: ${res.elapsedMs} ms</span>
        </div>
        <div class="table-wrap" style="max-height:420px;overflow:auto;border:1px solid var(--border);border-radius:8px;">
          <table>
            <thead><tr>${res.columns.map((c) => `<th>${esc(c)}</th>`).join('')}</tr></thead>
            <tbody>
              ${res.rows.map((row) => `
                <tr>${res.columns.map((c) => `<td>${row[c] === null ? '<em style="color:#94a3b8">NULL</em>' : esc(row[c])}</td>`).join('')}</tr>
              `).join('')}
            </tbody>
          </table>
        </div>
      `;
    };

    const executeCurrent = () => {
      const sql = document.getElementById('sqlEditorInput').value;
      state.lastConsoleSql = sql;
      try {
        const res = KlinikDB.runRawSqlConsole(sql);
        state.lastConsoleResult = res;
        renderResult(res, null);
        updateSidebarBadges();
      } catch (err) {
        renderResult(null, err);
      }
    };

    document.getElementById('btnRunSql').addEventListener('click', executeCurrent);
    container.querySelectorAll('.chip-btn').forEach((btn) => {
      btn.addEventListener('click', () => {
        const found = presets.find((p) => p.id === btn.dataset.qid);
        if (found) {
          document.getElementById('sqlEditorInput').value = found.sql;
          executeCurrent();
        }
      });
    });

    // İlk açılışta aktif sorguyu çalıştır
    executeCurrent();
  }

  // ==========================================================================
  // 7. ER DİYAGRAMI & ŞEMA İNCELEYİCİ
  // ==========================================================================
  function renderSchema(container) {
    const tables = window.KlinikSchema.SCHEMA_TABLES;
    const selected = tables.find((t) => t.name === state.selectedSchemaTable) || tables[0];
    const rowCount = KlinikDB.scalar(`SELECT COUNT(*) FROM ${selected.name}`) || 0;

    // 8 tablo için düzenli koordinatlar
    const positions = {
      Ilaclar: { x: 20, y: 20, w: 185, h: 74 },
      Doktorlar: { x: 20, y: 155, w: 185, h: 74 },
      KlinikDeneyler: { x: 270, y: 85, w: 205, h: 82 },
      Hastalar: { x: 270, y: 235, w: 205, h: 74 },
      HastaDeneyKayitlari: { x: 540, y: 155, w: 215, h: 82 },
      IlacDozlari: { x: 815, y: 155, w: 195, h: 78 },
      DozAsimlari: { x: 1065, y: 55, w: 200, h: 78 },
      YanEtkilerVeTepkiler: { x: 1065, y: 245, w: 200, h: 78 }
    };

    const edges = [
      ['Ilaclar', 'KlinikDeneyler', '1:N'],
      ['Doktorlar', 'KlinikDeneyler', '1:N'],
      ['KlinikDeneyler', 'HastaDeneyKayitlari', '1:N'],
      ['Hastalar', 'HastaDeneyKayitlari', '1:N'],
      ['HastaDeneyKayitlari', 'IlacDozlari', '1:N'],
      ['IlacDozlari', 'DozAsimlari', '1:N'],
      ['IlacDozlari', 'YanEtkilerVeTepkiler', '1:N']
    ];

    const svgLines = edges.map(([from, to, lbl]) => {
      const a = positions[from];
      const b = positions[to];
      const x1 = a.x + a.w;
      const y1 = a.y + a.h / 2;
      const x2 = b.x;
      const y2 = b.y + b.h / 2;
      const mx = (x1 + x2) / 2;
      const my = (y1 + y2) / 2;
      return `
        <path d="M ${x1} ${y1} C ${mx} ${y1}, ${mx} ${y2}, ${x2} ${y2}" fill="none" stroke="#64748b" stroke-width="2" marker-end="url(#arrow)" />
        <rect x="${mx - 14}" y="${my - 9}" width="28" height="18" rx="4" fill="#ffffff" stroke="#cbd5e1"/>
        <text x="${mx}" y="${my + 4}" text-anchor="middle" font-size="10" font-weight="700" fill="#0f766e">${lbl}</text>
      `;
    }).join('');

    const svgNodes = tables.map((t) => {
      const p = positions[t.name];
      const cnt = KlinikDB.scalar(`SELECT COUNT(*) FROM ${t.name}`) || 0;
      const isSel = t.name === selected.name;
      return `
        <g class="er-table-node" data-table="${t.name}">
          <rect class="er-box" x="${p.x}" y="${p.y}" width="${p.w}" height="${p.h}" rx="10"
                fill="${isSel ? '#f0fdfa' : '#ffffff'}" stroke="${isSel ? '#0f766e' : '#cbd5e1'}" stroke-width="${isSel ? '2.5' : '1.5'}"/>
          <rect x="${p.x}" y="${p.y}" width="${p.w}" height="26" rx="10" fill="${isSel ? '#0f766e' : '#0f172a'}"/>
          <rect x="${p.x}" y="${p.y + 14}" width="${p.w}" height="12" fill="${isSel ? '#0f766e' : '#0f172a'}"/>
          <text x="${p.x + 10}" y="${p.y + 17}" font-size="12" font-weight="700" fill="#ffffff">${esc(t.name)}</text>
          <text x="${p.x + 10}" y="${p.y + 44}" font-size="11" fill="#475569">${t.columns.length} sütun</text>
          <text x="${p.x + 10}" y="${p.y + 62}" font-size="11" font-weight="700" fill="#0f766e">${cnt} canlı kayıt</text>
        </g>
      `;
    }).join('');

    container.innerHTML = `
      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">İlişkisel Veritabanı ER Diyagramı (8 Ana Tablo)</h3>
            <p class="card-subtitle">Sütun ve kısıt detaylarını incelemek için herhangi bir tabloya tıklayın</p>
          </div>
        </div>
        <div class="card-body">
          <div class="er-container">
            <svg viewBox="0 0 1290 350" width="100%" style="min-width:900px;">
              <defs>
                <marker id="arrow" viewBox="0 0 10 10" refX="9" refY="5" markerWidth="6" markerHeight="6" orient="auto-start-reverse">
                  <path d="M 0 1 L 10 5 L 0 9 z" fill="#64748b" />
                </marker>
              </defs>
              ${svgLines}
              ${svgNodes}
            </svg>
          </div>
        </div>
      </div>

      <div class="card">
        <div class="card-header">
          <div>
            <h3 class="card-title">Tablo Detayı: <code>${esc(selected.name)}</code></h3>
            <p class="card-subtitle">${esc(selected.role)} &bull; Canlı Kayıt: <strong>${rowCount}</strong></p>
          </div>
          <button class="btn btn-secondary btn-sm" id="btnPreviewSelectedTable">SQL Konsolunda Seç (SELECT *)</button>
        </div>
        <div class="card-body">
          <div class="table-wrap">
            <table>
              <thead><tr><th>Sütun Adı</th><th>Veri Tipi / Kural</th><th>Kısıt Anahtarı</th></tr></thead>
              <tbody>
                ${selected.columns.map((c) => `
                  <tr>
                    <td class="mono"><strong>${esc(c.name)}</strong></td>
                    <td class="mono">${esc(c.type)}</td>
                    <td>${c.key ? `<span class="badge ${c.key.includes('PK') ? 'badge-purple' : c.key.includes('FK') ? 'badge-info' : 'badge-warning'}">${esc(c.key)}</span>` : '-'}</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    `;

    container.querySelectorAll('.er-table-node').forEach((g) => {
      g.addEventListener('click', () => {
        state.selectedSchemaTable = g.dataset.table;
        renderActiveSection();
      });
    });

    document.getElementById('btnPreviewSelectedTable').addEventListener('click', () => {
      state.lastConsoleSql = `SELECT * FROM ${selected.name} LIMIT 50;`;
      switchSection('console');
    });
  }

  // ==========================================================================
  // ÜST ÇUBUK OLAYLARI & BAŞLATMA
  // ==========================================================================
  function showTriggerLogsModal() {
    const logs = KlinikDB.getTriggerLogs();
    openModal(
      '⚡ Trigger & Veritabanı Olay Günlüğü',
      logs.length ? `
        <div style="display:flex;flex-direction:column;gap:10px;">
          ${logs.map((l) => `
            <div style="border:1px solid var(--border);border-left:4px solid #0f766e;border-radius:8px;padding:10px 12px;background:var(--surface-alt);">
              <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:4px;">
                <strong class="mono">${esc(l.triggerName)}</strong>
                <span class="mono" style="color:#64748b;font-size:11.5px;">${esc(l.time)}</span>
              </div>
              <div style="font-weight:600;margin-bottom:2px;">${esc(l.summary)}</div>
              <div style="font-size:12.5px;color:#475569;">${esc(l.details)}</div>
            </div>
          `).join('')}
        </div>
      ` : '<div class="empty-state">Henüz trigger olayı kaydedilmedi.</div>',
      `<button class="btn btn-primary" id="mClose">Kapat</button>`
    );
    document.getElementById('mClose').addEventListener('click', closeModal);
  }

  async function bootstrap() {
    // Menü bağla
    document.querySelectorAll('.nav-item').forEach((btn) => {
      btn.addEventListener('click', () => switchSection(btn.dataset.section));
    });

    document.getElementById('mobileMenuBtn').addEventListener('click', () => {
      document.getElementById('sidebar').classList.add('open');
      document.getElementById('sidebarBackdrop').classList.add('open');
    });
    document.getElementById('sidebarBackdrop').addEventListener('click', () => {
      document.getElementById('sidebar').classList.remove('open');
      document.getElementById('sidebarBackdrop').classList.remove('open');
    });

    document.getElementById('modalCloseBtn').addEventListener('click', closeModal);
    document.getElementById('modalOverlay').addEventListener('click', (e) => {
      if (e.target.id === 'modalOverlay') closeModal();
    });

    document.getElementById('btnTriggerLogs').addEventListener('click', showTriggerLogsModal);

    document.getElementById('btnExportSql').addEventListener('click', () => {
      const sqlText = KlinikDB.exportSQLSnapshot();
      const blob = new Blob([sqlText], { type: 'application/sql;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `KlinikArastirmaDB_yedek_${new Date().toISOString().slice(0, 10)}.sql`;
      a.click();
      URL.revokeObjectURL(url);
      showToast('SQL Dışa Aktarıldı', 'Güncel veritabanı anlık görüntüsü .sql olarak indirildi.', 'success');
    });

    document.getElementById('btnResetDb').addEventListener('click', () => {
      openModal(
        'Veritabanını Sıfırla',
        `<p>Tarayıcıda yaptığınız tüm ekleme ve güncellemeler silinip orijinal <strong>KlinikArastirmaDB</strong> başlangıç verilerine (30 hasta, 10 deney, 40 doz) dönülecektir. Emin misiniz?</p>`,
        `<button class="btn btn-secondary" id="mCancel">İptal</button>
         <button class="btn btn-danger" id="mConfirmReset">Evet, Sıfırla</button>`
      );
      document.getElementById('mCancel').addEventListener('click', closeModal);
      document.getElementById('mConfirmReset').addEventListener('click', () => {
        KlinikDB.resetDatabase();
        closeModal();
        showToast('Veritabanı Sıfırlandı', 'Orijinal veriler yeniden yüklendi.', 'success');
        renderActiveSection();
      });
    });

    try {
      await KlinikDB.init();
      const info = KlinikDB.getEngineInfo();
      const pill = document.getElementById('dbStatusPill');
      if (pill) {
        const storageLabel = info.storageAvailable ? 'Kalıcı Depolama' : 'Geçici Oturum';
        pill.innerHTML = `<span class="status-dot"></span><span>${esc(info.engineMode)} • 8 Tablo • ${storageLabel}</span>`;
      }
      renderActiveSection();
    } catch (err) {
      document.getElementById('pageContent').innerHTML = `
        <div class="alert-box alert-danger">
          <div><strong>Veritabanı Başlatma Hatası:</strong> ${esc(err && err.message ? err.message : String(err))}</div>
        </div>
      `;
    }
  }

  document.addEventListener('DOMContentLoaded', bootstrap);
})();
