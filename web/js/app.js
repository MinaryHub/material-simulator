(function (global) {
  const MatSim = global.MatSim;

  const STORAGE_KEYS = {
    theme: 'matlab_sim_theme_v2',
    customMats: 'matlab_sim_custom_mats_v2',
    versions: 'matlab_sim_versions_v2',
    experiments: 'matlab_sim_experiments_v2'
  };

  const state = {
    activeTab: 'recommend',
    inputUnitMode: 'index', // 'index' | 'real'
    processCond: { ...MatSim.DEFAULT_PROCESS },

    // Tab 1: Recommend & Pareto
    targets: { ...MatSim.PRESETS[0].targets },
    weights: { ...MatSim.PRESETS[0].weights },
    activePreset: MatSim.PRESETS[0].id,
    allowedCats: ['matrix', 'elastomer', 'fiber', 'additive'],
    requiredCompliance: [...(MatSim.PRESETS[0].compliance || [])],
    recommendations: [],
    allRefined: [],
    selectedCand: null,
    lastEvalMeta: { evalCount: 0, elapsedMs: 0 },

    // Tab 2: Mixer & BOM
    mix: [
      { id: 'pa66', weight: 55 },
      { id: 'cf', weight: 25 },
      { id: 'tpu', weight: 20 }
    ],
    baseline: null,

    // Tab 3: Sensitivity
    lastMC: null,

    // Tab 4: ML & DOE
    experiments: [],
    doeBeta: 0.45,
    doeResults: [],

    // Tab 5: Versions
    versions: [],

    // Tab 6: Library
    libCatFilter: 'all'
  };

  // =========================================================================
  // HELPERS: THEME, STORAGE, CSV DOWNLOAD/PARSE, TOAST
  // =========================================================================
  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    const btn = document.getElementById('theme-toggle');
    if (btn) btn.textContent = theme === 'dark' ? '라이트' : '다크';
    try { localStorage.setItem(STORAGE_KEYS.theme, theme); } catch (_) {}
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme') || 'light';
    applyTheme(cur === 'dark' ? 'light' : 'dark');
  }

  let toastTimer = null;
  function showToast(msg) {
    const el = document.getElementById('toast');
    if (!el) return;
    el.textContent = msg;
    el.classList.remove('hidden');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => el.classList.add('hidden'), 2600);
  }

  function downloadCSV(filename, headers, rows) {
    const esc = (v) => {
      const s = String(v == null ? '' : v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const csv = '\uFEFF' + [headers.map(esc).join(','), ...rows.map((r) => r.map(esc).join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    showToast(`${filename} 파일이 저장되었습니다.`);
  }

  function parseCSV(text) {
    const lines = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter((l) => l.trim().length > 0);
    if (lines.length < 2) return [];
    const splitLine = (line) => {
      const out = [];
      let cur = '', inQ = false;
      for (let i = 0; i < line.length; i++) {
        const ch = line[i];
        if (ch === '"') {
          if (inQ && line[i + 1] === '"') { cur += '"'; i++; }
          else inQ = !inQ;
        } else if (ch === ',' && !inQ) {
          out.push(cur.trim());
          cur = '';
        } else {
          cur += ch;
        }
      }
      out.push(cur.trim());
      return out;
    };
    const headers = splitLine(lines[0]);
    return lines.slice(1).map((line) => {
      const cols = splitLine(line);
      const obj = {};
      headers.forEach((h, i) => { obj[h] = cols[i] !== undefined ? cols[i] : ''; });
      return obj;
    });
  }

  function loadPersisted() {
    try {
      const cm = JSON.parse(localStorage.getItem(STORAGE_KEYS.customMats) || '[]');
      if (Array.isArray(cm)) {
        for (const m of cm) {
          if (m && m.id && m.name && !MatSim.MATERIALS.some((x) => x.id === m.id)) {
            MatSim.MATERIALS.push(m);
          }
        }
      }
      const vers = JSON.parse(localStorage.getItem(STORAGE_KEYS.versions) || '[]');
      if (Array.isArray(vers)) state.versions = vers;

      const exps = JSON.parse(localStorage.getItem(STORAGE_KEYS.experiments) || '[]');
      if (Array.isArray(exps) && exps.length > 0) {
        state.experiments = exps;
        MatSim.trainMLCalibration(state.experiments, state.processCond);
      }
    } catch (_) {}
  }

  function persistCustomMaterials() {
    try {
      const custom = MatSim.MATERIALS.filter((m) => String(m.id).startsWith('custom_'));
      localStorage.setItem(STORAGE_KEYS.customMats, JSON.stringify(custom));
    } catch (_) {}
  }

  function persistVersions() {
    try { localStorage.setItem(STORAGE_KEYS.versions, JSON.stringify(state.versions)); } catch (_) {}
  }

  function persistExperiments() {
    try { localStorage.setItem(STORAGE_KEYS.experiments, JSON.stringify(state.experiments)); } catch (_) {}
  }

  function formatCompShort(items) {
    return items.map((it) => `${it.mat ? it.mat.short : it.id} ${Math.round((it.weight <= 1 ? it.weight * 100 : it.weight))}%`).join(' + ');
  }

  // =========================================================================
  // GLOBAL PROCESS & TAB NAVIGATION
  // =========================================================================
  function updateProcessSummaryText() {
    const el = document.getElementById('proc-summary-text');
    if (!el) return;
    const pShort = { injection: '사출', extrusion: '압출', compression: '압축', fdm: '3D프린팅' }[state.processCond.processType] || '사출';
    const oShort = { '3d': '3D', '2d': '2D', '1d': '1D UD' }[state.processCond.orientation] || '3D';
    el.textContent = `${pShort} · ${oShort} · ${state.processCond.ambientTemp}°C · ${state.processCond.humidity}%`;
  }

  function toggleMobileProcessBar() {
    const body = document.getElementById('proc-controls-body');
    const chev = document.getElementById('proc-toggle-chevron');
    if (!body) return;
    const isHidden = body.classList.contains('hidden');
    body.classList.toggle('hidden', !isHidden);
    body.classList.toggle('flex', isHidden);
    if (chev) chev.textContent = isHidden ? '접기 ▴' : '설정 ▾';
  }

  function updateProcessCond() {
    state.processCond = {
      processType: document.getElementById('proc-type').value,
      orientation: document.getElementById('proc-ori').value,
      ambientTemp: Number(document.getElementById('proc-temp').value),
      humidity: Number(document.getElementById('proc-hum').value)
    };
    document.getElementById('proc-temp-val').textContent = `${state.processCond.ambientTemp}°C`;
    document.getElementById('proc-hum-val').textContent = `${state.processCond.humidity}%`;
    updateProcessSummaryText();

    if (MatSim.mlModel.trained) {
      MatSim.trainMLCalibration(state.experiments, state.processCond);
    }
    if (state.activeTab === 'recommend') scheduleOptimization();
    else if (state.activeTab === 'mixer') renderMixer(false);
    else if (state.activeTab === 'sensitivity') runSensitivityUI();
    else if (state.activeTab === 'mldoe') renderMLDOE();
  }

  function switchTab(tab) {
    const prevTab = state.activeTab;
    state.activeTab = tab;
    const tabs = ['recommend', 'mixer', 'sensitivity', 'mldoe', 'versions', 'library'];
    tabs.forEach((t) => {
      document.getElementById(`view-${t}`).classList.toggle('hidden', t !== tab);
      const btn = document.getElementById(`tab-${t}`);
      if (btn) {
        btn.className =
          t === tab
            ? 'tab-btn px-3 py-1.5 rounded-lg text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] transition-colors'
            : 'tab-btn px-3 py-1.5 rounded-lg text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors';
      }
      const mBtn = document.getElementById(`mnav-${t}`);
      if (mBtn) {
        mBtn.className =
          t === tab
            ? 'mnav-btn flex flex-col items-center justify-center py-1 rounded-lg transition-colors bg-[var(--secondary)] text-[var(--primary)] font-bold'
            : 'mnav-btn flex flex-col items-center justify-center py-1 rounded-lg transition-colors text-[var(--muted-foreground)]';
      }
    });
    if (tab === 'mixer') renderMixer(true);
    else if (tab === 'sensitivity') {
      syncMCSpecDefaults();
      runSensitivityUI();
    } else if (tab === 'mldoe') renderMLDOE();
    else if (tab === 'versions') renderVersions();
    else if (tab === 'library') renderLibrary();

    if (prevTab !== tab && window.innerWidth < 768) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  // =========================================================================
  // TAB 1: RECOMMEND & PARETO FRONTIER
  // =========================================================================
  function setInputUnitMode(mode) {
    state.inputUnitMode = mode;
    const idxBtn = document.getElementById('unit-mode-index');
    const realBtn = document.getElementById('unit-mode-real');
    idxBtn.className = `px-2.5 py-1.5 sm:py-1 font-semibold ${mode === 'index' ? 'bg-[var(--primary)] text-[var(--primary-foreground)]' : 'bg-[var(--background)] text-[var(--muted-foreground)]'}`;
    realBtn.className = `px-2.5 py-1.5 sm:py-1 font-semibold ${mode === 'real' ? 'bg-[var(--primary)] text-[var(--primary-foreground)]' : 'bg-[var(--background)] text-[var(--muted-foreground)]'}`;
    document.getElementById('target-unit-hint').textContent =
      mode === 'index'
        ? '지수(0~100)와 항목별 중요도를 지정하세요'
        : 'ASTM/ISO 실측 공학 단위로 직접 목표치를 입력하세요';
    renderTargetSliders();
  }

  function renderPresets() {
    document.getElementById('preset-buttons').innerHTML = MatSim.PRESETS.map((pr) => {
      const active = state.activePreset === pr.id;
      return `
        <button type="button" onclick="applyPreset('${pr.id}')"
          class="px-3 py-2 sm:py-1.5 rounded-lg text-xs font-medium border whitespace-nowrap shrink-0 transition-colors ${
            active
              ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] font-semibold'
              : 'bg-[var(--background)] text-[var(--foreground)] border-[var(--border)] hover:bg-[var(--accent)]'
          }">
          ${pr.name}
        </button>
      `;
    }).join('');
  }

  function renderTargetSliders() {
    const wrap = document.getElementById('target-sliders');
    const prioLabels = ['무관', '보통', '중요', '핵심'];
    wrap.innerHTML = MatSim.PROPS.map((p) => {
      const val = state.targets[p.id];
      const w = state.weights[p.id];
      const realVal = p.toRealNum(val);
      const disabledClass = w === 0 ? 'opacity-45' : '';
      return `
        <div class="space-y-1.5 ${disabledClass} transition-opacity">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-2 min-w-0">
              <span class="text-xs font-bold shrink-0">${p.label}</span>
              <span id="tgt-real-${p.id}" class="text-xs text-[var(--muted-foreground)] font-mono truncate">${p.formatReal(val)}</span>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              ${
                state.inputUnitMode === 'real'
                  ? `<input id="tgt-real-in-${p.id}" type="number" step="${p.realStep}" min="${p.realMin}" max="${p.realMax}" value="${realVal}"
                      onchange="setTargetReal('${p.id}', this.value)"
                      class="w-20 text-xs font-mono text-right px-2 py-1 rounded-md bg-[var(--background)] border border-[var(--border)]" />`
                  : `<span id="tgt-val-${p.id}" class="text-xs font-mono font-bold px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)] min-w-[2.2rem] text-center">${val}</span>`
              }
            </div>
          </div>
          <input id="tgt-range-${p.id}" type="range" min="0" max="100" step="1" value="${val}"
            oninput="setTarget('${p.id}', this.value)"
            class="w-full rounded-lg cursor-pointer" />
          <div class="grid grid-cols-4 rounded-lg border border-[var(--border)] overflow-hidden text-xs">
            ${prioLabels
              .map(
                (lbl, idx) => `
              <button type="button" onclick="setWeight('${p.id}', ${idx})"
                class="py-1.5 sm:py-1 transition-colors border-r last:border-r-0 border-[var(--border)] ${
                  w === idx
                    ? 'bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold'
                    : 'bg-[var(--background)] text-[var(--muted-foreground)] hover:text-[var(--foreground)]'
                }">
                ${lbl}
              </button>`
              )
              .join('')}
          </div>
        </div>
      `;
    }).join('');
  }

  function renderConstraintFilters() {
    document.getElementById('opt-cat-filters').innerHTML = Object.entries(MatSim.CATEGORIES)
      .map(([key, cat]) => {
        const checked = state.allowedCats.includes(key);
        return `
          <button type="button" onclick="toggleCategoryFilter('${key}')"
            class="px-2.5 py-1 rounded-lg text-xs border transition-colors ${
              checked
                ? 'bg-[var(--secondary)] text-[var(--secondary-foreground)] border-[var(--primary)] font-semibold'
                : 'bg-[var(--background)] text-[var(--muted-foreground)] border-[var(--border)]'
            }">
            ${checked ? '✓ ' : ''}${cat.label}
          </button>
        `;
      })
      .join('');

    document.getElementById('opt-compliance-filters').innerHTML = Object.entries(MatSim.COMPLIANCE_TAGS)
      .map(([tag, info]) => {
        const checked = state.requiredCompliance.includes(tag);
        return `
          <button type="button" onclick="toggleComplianceFilter('${tag}')" title="${info.desc}"
            class="px-2.5 py-1 rounded-lg text-xs border transition-colors ${
              checked
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] font-semibold'
                : 'bg-[var(--background)] text-[var(--muted-foreground)] border-[var(--border)]'
            }">
            ${checked ? '✓ ' : ''}${info.label}
          </button>
        `;
      })
      .join('');
  }

  let optTimer = null;
  function scheduleOptimization() {
    clearTimeout(optTimer);
    optTimer = setTimeout(() => runOptimization(), 45);
  }

  function runOptimization(showNotify = false) {
    const opts = {
      maxMaterials: Number(document.getElementById('opt-max-mats').value) || 3,
      maxCost: Number(document.getElementById('opt-max-cost').value) || 0,
      maxCo2: Number(document.getElementById('opt-max-co2').value) || 0,
      requiredCompliance: state.requiredCompliance,
      strictFeasible: document.getElementById('opt-feasible').checked,
      costPriority: document.getElementById('opt-cost-priority').checked,
      co2Priority: document.getElementById('opt-co2-priority').checked,
      allowedCats: state.allowedCats,
      processCond: state.processCond
    };
    const out = MatSim.recommendFormulations(state.targets, state.weights, opts);
    state.recommendations = out.results;
    state.allRefined = out.allRefined;
    state.selectedCand = out.results[0] || null;
    state.lastEvalMeta = { evalCount: out.evalCount, elapsedMs: out.elapsedMs };
    renderRecommendations();
    renderPareto();
    if (showNotify) showToast(`최적 배합 및 파레토 탐색 완료 (${out.elapsedMs}ms)`);
  }

  function renderPareto() {
    const modeId = document.getElementById('pareto-mode').value || 'match_cost';
    const pareto = MatSim.computeParetoFront(state.allRefined, modeId);
    const selKey = state.selectedCand ? state.selectedCand.key : '';
    document.getElementById('pareto-chart-wrap').innerHTML = MatSim.renderParetoSVG(pareto, selKey);
  }

  function selectParetoPoint(idx) {
    const cand = state.allRefined[idx];
    if (!cand) return;
    state.selectedCand = { ...cand, tag: cand.tag || '파레토 선택 배합' };
    renderRecommendations();
    renderPareto();
  }

  function renderRecommendations() {
    const listEl = document.getElementById('rec-cards-list');
    const radarEl = document.getElementById('rec-radar-container');
    const summaryEl = document.getElementById('rec-selected-summary');
    document.getElementById('opt-eval-badge').textContent = `${state.lastEvalMeta.evalCount.toLocaleString()}개 평가 (${state.lastEvalMeta.elapsedMs}ms)`;

    if (!state.selectedCand) {
      radarEl.innerHTML = MatSim.renderRadarSVG({ hardness: 0, stiffness: 0, flexibility: 0, tensile: 0, thermal: 0, lightweight: 0 }, state.targets);
      summaryEl.innerHTML = '<p class="text-xs text-[var(--warning)]">조건에 맞는 조합이 없습니다. 제약 조건을 완화해 보세요.</p>';
      listEl.innerHTML = '';
      return;
    }

    const sel = state.selectedCand;
    const sim = sel.sim;
    radarEl.innerHTML = MatSim.renderRadarSVG(sim.props, state.targets, sim.uncertainty, '추천 예측');

    const propRows = MatSim.PROPS.map((p) => {
      const active = (state.weights[p.id] || 0) > 0;
      const pred = sim.props[p.id];
      const tgt = state.targets[p.id];
      const delta = +(pred - tgt).toFixed(1);
      const absD = Math.abs(delta);
      const uTxt = sim.uncertainty && sim.uncertainty[p.id] ? `±${sim.uncertainty[p.id]}` : '';
      const deltaColor = !active
        ? 'text-[var(--muted-foreground)]'
        : absD <= 6 ? 'text-[var(--success)]' : absD <= 14 ? 'text-[var(--warning)]' : 'text-[var(--error)]';
      return `
        <div class="flex items-center justify-between text-xs py-1 border-b border-[var(--card-border)] last:border-b-0 ${active ? '' : 'opacity-55'}">
          <span class="font-medium">${p.label}</span>
          <div class="flex items-center gap-1.5 font-mono">
            <span class="text-[var(--muted-foreground)]">${tgt}</span>
            <span>→</span>
            <span class="font-bold">${pred}</span>
            ${uTxt ? `<span class="text-[var(--link)]">${uTxt}</span>` : ''}
            <span class="w-11 text-right ${deltaColor}">${delta >= 0 ? '+' : ''}${delta}</span>
          </div>
        </div>
      `;
    }).join('');

    const badges = sim.items.map((it, idx) => `
      <span class="inline-flex items-center gap-1.5 px-2 py-1 rounded-md bg-[var(--background)] border border-[var(--border)] text-xs">
        <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${MatSim.CHART_COLORS[idx % MatSim.CHART_COLORS.length]}"></span>
        <span class="font-semibold">${it.mat.short}</span>
        <span class="font-mono text-[var(--muted-foreground)]">${Math.round(it.weight * 100)}%</span>
      </span>
    `).join('');

    const compBadges = Object.entries(sim.compliance)
      .filter(([, ok]) => ok)
      .map(([tag]) => `<span class="px-1.5 py-0.5 rounded bg-[var(--secondary)] text-[var(--secondary-foreground)] text-xs font-semibold">${tag}</span>`)
      .join('');

    summaryEl.innerHTML = `
      <div class="flex items-center justify-between gap-2">
        <span class="px-2 py-0.5 rounded-md bg-[var(--secondary)] text-[var(--secondary-foreground)] text-xs font-bold">${sel.tag || '선택 배합'}</span>
        <span class="text-sm font-bold font-mono text-[var(--primary)]">적합도 ${sel.matchScore.toFixed(1)}%</span>
      </div>
      <div class="flex flex-wrap gap-1.5">${badges}</div>
      <div class="bg-[var(--background)] border border-[var(--border)] rounded-lg p-2.5">${propRows}</div>
      <div class="grid grid-cols-3 gap-2 text-xs text-[var(--muted-foreground)]">
        <div>밀도 <strong class="text-[var(--foreground)] font-mono block">${sim.density.toFixed(2)} g/cm³</strong></div>
        <div>원가 <strong class="text-[var(--foreground)] font-mono block">₩${Math.round(sim.cost).toLocaleString()}/kg</strong></div>
        <div>탄소 <strong class="text-[var(--foreground)] font-mono block">${sim.co2} kgCO₂e</strong></div>
      </div>
      ${compBadges ? `<div class="flex flex-wrap gap-1">${compBadges}</div>` : ''}
      ${sim.synergies.length ? `<div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--success)]">${sim.synergies.map((s) => `<div>✦ ${s}</div>`).join('')}</div>` : ''}
      ${sim.warnings.length ? `<div class="p-2 rounded-lg bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--warning)]">${sim.warnings.map((w) => `<div>⚠ ${w}</div>`).join('')}</div>` : ''}
      <button type="button" onclick="loadSelectedCandToMixer()"
        class="w-full py-2 px-3 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] text-xs font-bold hover:opacity-90">
        이 배합을 배합 랩으로 불러와 BOM·공차 검증 →
      </button>
    `;

    listEl.innerHTML = state.recommendations.map((rec, idx) => {
      const isSel = state.selectedCand && rec.key === state.selectedCand.key;
      const rSim = rec.sim;
      const scoreColor = rec.matchScore >= 85 ? 'text-[var(--success)]' : rec.matchScore >= 70 ? 'text-[var(--primary)]' : 'text-[var(--warning)]';
      return `
        <div onclick="selectRecommendation(${idx})"
          class="cursor-pointer rounded-xl p-3 border transition-all ${
            isSel ? 'bg-[var(--card)] border-[var(--primary)] ring-1 ring-[var(--primary)]' : 'bg-[var(--card)] border-[var(--border)] hover:border-[var(--muted-foreground)]'
          }">
          <div class="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <div class="flex items-center gap-2 min-w-0">
              <span class="w-5 h-5 rounded-full bg-[var(--secondary)] text-[var(--secondary-foreground)] text-xs font-bold flex items-center justify-center shrink-0">${idx + 1}</span>
              <span class="text-xs font-bold truncate">${formatCompShort(rSim.items)}</span>
              <span class="px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--muted-foreground)] shrink-0">${rec.tag || ''}</span>
            </div>
            <div class="flex items-center gap-2.5 shrink-0 font-mono text-xs">
              <span class="text-[var(--muted-foreground)]">₩${Math.round(rSim.cost).toLocaleString()}</span>
              <span class="text-[var(--muted-foreground)]">${rSim.co2} CO₂</span>
              <span class="font-bold ${scoreColor}">${rec.matchScore.toFixed(1)}%</span>
            </div>
          </div>
          <div class="h-2 w-full rounded-full overflow-hidden flex bg-[var(--background)] mb-2">${MatSim.renderStackedBar(rSim.items)}</div>
          <div class="flex flex-wrap items-center justify-between gap-2 text-xs text-[var(--muted-foreground)]">
            <div class="flex flex-wrap gap-x-2.5 font-mono">
              <span>경도 ${rSim.props.hardness}</span>
              <span>강성 ${rSim.props.stiffness}</span>
              <span>유연 ${rSim.props.flexibility}</span>
              <span>인장 ${rSim.props.tensile}</span>
              <span>내열 ${rSim.props.thermal}</span>
              <span>Izod ${rSim.izod}</span>
            </div>
            <button type="button" onclick="event.stopPropagation(); loadRecIdxToMixer(${idx})" class="text-[var(--link)] font-semibold hover:underline">랩 적용 →</button>
          </div>
        </div>
      `;
    }).join('');
  }

  function applyPreset(presetId) {
    const pr = MatSim.PRESETS.find((p) => p.id === presetId);
    if (!pr) return;
    state.activePreset = pr.id;
    state.targets = { ...pr.targets };
    state.weights = { ...pr.weights };
    state.requiredCompliance = [...(pr.compliance || [])];
    renderPresets();
    renderTargetSliders();
    renderConstraintFilters();
    runOptimization();
  }

  function resetTargets() {
    state.activePreset = null;
    state.targets = { hardness: 60, stiffness: 60, flexibility: 50, tensile: 60, thermal: 60, lightweight: 70 };
    state.weights = { hardness: 2, stiffness: 2, flexibility: 2, tensile: 1, thermal: 1, lightweight: 1 };
    state.requiredCompliance = [];
    renderPresets();
    renderTargetSliders();
    renderConstraintFilters();
    runOptimization();
  }

  function setTarget(propId, val) {
    const numVal = Number(val);
    if (state.activePreset !== null) {
      state.activePreset = null;
      renderPresets();
    }
    state.targets[propId] = numVal;
    const p = MatSim.PROPS.find((x) => x.id === propId);
    const valEl = document.getElementById(`tgt-val-${propId}`);
    if (valEl) valEl.textContent = numVal;
    const realEl = document.getElementById(`tgt-real-${propId}`);
    if (realEl && p) realEl.textContent = p.formatReal(numVal);
    const realIn = document.getElementById(`tgt-real-in-${propId}`);
    if (realIn && p) realIn.value = p.toRealNum(numVal);
    scheduleOptimization();
  }

  function setTargetReal(propId, realVal) {
    const p = MatSim.PROPS.find((x) => x.id === propId);
    if (!p) return;
    const score = p.fromRealNum(realVal);
    state.targets[propId] = score;
    state.activePreset = null;
    const rng = document.getElementById(`tgt-range-${propId}`);
    if (rng) rng.value = score;
    const realEl = document.getElementById(`tgt-real-${propId}`);
    if (realEl) realEl.textContent = p.formatReal(score);
    renderPresets();
    scheduleOptimization();
  }

  function setWeight(propId, w) {
    state.activePreset = null;
    state.weights[propId] = w;
    renderPresets();
    renderTargetSliders();
    runOptimization();
  }

  function toggleCategoryFilter(cat) {
    if (state.allowedCats.includes(cat)) {
      if (state.allowedCats.length <= 1) return showToast('최소 1개 이상의 소재군을 선택해야 합니다.');
      state.allowedCats = state.allowedCats.filter((c) => c !== cat);
    } else {
      state.allowedCats = [...state.allowedCats, cat];
    }
    renderConstraintFilters();
    runOptimization();
  }

  function toggleComplianceFilter(tag) {
    if (state.requiredCompliance.includes(tag)) {
      state.requiredCompliance = state.requiredCompliance.filter((t) => t !== tag);
    } else {
      state.requiredCompliance = [...state.requiredCompliance, tag];
    }
    renderConstraintFilters();
    runOptimization();
  }

  function selectRecommendation(idx) {
    state.selectedCand = state.recommendations[idx];
    renderRecommendations();
    renderPareto();
  }

  function loadSelectedCandToMixer() {
    if (!state.selectedCand) return;
    state.mix = state.selectedCand.sim.items.map((it) => ({ id: it.id, weight: Math.round(it.weight * 100) }));
    switchTab('mixer');
    showToast('선택 배합을 배합 랩으로 불러왔습니다.');
  }

  function loadRecIdxToMixer(idx) {
    state.selectedCand = state.recommendations[idx];
    loadSelectedCandToMixer();
  }

  // =========================================================================
  // TAB 2: FORWARD MIXER + AUTO-COMPATIBILIZER + BOM
  // =========================================================================
  function renderMixer(rebuildInputs = true) {
    const sim = MatSim.simulateBlend(state.mix, state.processCond);
    const totalRaw = state.mix.reduce((a, b) => a + (Number(b.weight) || 0), 0);

    const totalBadge = document.getElementById('mix-total-badge');
    totalBadge.textContent = `입력 합계: ${Math.round(totalRaw)}%`;
    totalBadge.className = `font-mono font-semibold text-xs ${Math.abs(totalRaw - 100) <= 0.5 ? 'text-[var(--success)]' : 'text-[var(--warning)]'}`;

    document.getElementById('mix-stacked-bar').innerHTML = MatSim.renderStackedBar(sim.items);

    const itemsWrap = document.getElementById('mix-items-list');
    if (rebuildInputs) {
      itemsWrap.innerHTML = state.mix.map((entry, idx) => {
        const mat = MatSim.getMaterialById(entry.id);
        if (!mat) return '';
        const normPct = totalRaw > 0 ? Math.round((entry.weight / totalRaw) * 100) : 0;
        const color = MatSim.CHART_COLORS[idx % MatSim.CHART_COLORS.length];
        return `
          <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <span class="w-3 h-3 rounded-full shrink-0" style="background:${color}"></span>
                <span class="text-xs font-bold truncate">${mat.name}</span>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <span id="mix-norm-${idx}" class="text-xs text-[var(--muted-foreground)] font-mono">비중 ${normPct}%</span>
                ${state.mix.length > 1 ? `<button type="button" onclick="removeMixItem(${idx})" class="text-xs px-1 text-[var(--error)]">✕</button>` : ''}
              </div>
            </div>
            <div class="flex items-center gap-2">
              <input id="mix-range-${idx}" type="range" min="1" max="100" step="1" value="${entry.weight}"
                oninput="updateMixWeight(${idx}, this.value, 'range')" class="flex-1 h-1.5 cursor-pointer" />
              <input id="mix-num-${idx}" type="number" min="0" max="100" step="1" value="${entry.weight}"
                oninput="updateMixWeight(${idx}, this.value, 'num')"
                class="w-16 text-xs font-mono text-right px-2 py-1 rounded-md bg-[var(--card)] border border-[var(--border)]" />
              <span class="text-xs text-[var(--muted-foreground)]">%</span>
            </div>
          </div>
        `;
      }).join('');

      const sel = document.getElementById('mix-add-select');
      const used = new Set(state.mix.map((m) => m.id));
      const avail = MatSim.MATERIALS.filter((m) => !used.has(m.id));
      sel.innerHTML = avail.length
        ? avail.map((m) => `<option value="${m.id}">[${MatSim.CATEGORIES[m.category].badge}] ${m.name}</option>`).join('')
        : '<option value="">모든 소재 추가됨</option>';
    } else {
      state.mix.forEach((entry, idx) => {
        const normPct = totalRaw > 0 ? Math.round((entry.weight / totalRaw) * 100) : 0;
        const el = document.getElementById(`mix-norm-${idx}`);
        if (el) el.textContent = `비중 ${normPct}%`;
      });
    }

    document.getElementById('mix-model-subtitle').textContent = sim.mlCalibrated
      ? 'Physics-Informed GP ML 보정 활성 (95% 신뢰구간 ±σ 표시)'
      : `Halpin-Tsai + ${MatSim.PROCESS_TYPES[state.processCond.processType].label} + ${state.processCond.ambientTemp}°C`;

    document.getElementById('mix-radar-container').innerHTML = MatSim.renderRadarSVG(
      sim.props,
      state.baseline ? state.baseline.props : null,
      sim.uncertainty,
      '현재 배합'
    );

    const baseEl = document.getElementById('baseline-indicator');
    baseEl.innerHTML = state.baseline
      ? `<span class="text-[var(--muted-foreground)]">기준 배합 비교 중</span><button type="button" onclick="clearBaseline()" class="text-[var(--error)] hover:underline">해제</button>`
      : '<span class="text-[var(--muted-foreground)]">기준 저장 시 전후 비교 가능</span>';

    document.getElementById('mix-kpi-grid').innerHTML = `
      <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
        <div class="text-xs text-[var(--muted-foreground)]">밀도 · Izod 충격</div>
        <div class="text-sm font-bold font-mono mt-0.5">${sim.density.toFixed(2)} g/cm³ · ${sim.izod} kJ/m²</div>
      </div>
      <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
        <div class="text-xs text-[var(--muted-foreground)]">예상 단가</div>
        <div class="text-sm font-bold font-mono mt-0.5">₩${Math.round(sim.cost).toLocaleString()}/kg</div>
      </div>
      <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
        <div class="text-xs text-[var(--muted-foreground)]">탄소발자국 (LCA)</div>
        <div class="text-sm font-bold font-mono mt-0.5">${sim.co2} <span class="text-xs font-normal text-[var(--muted-foreground)]">kgCO₂e/kg</span></div>
      </div>
      <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
        <div class="text-xs text-[var(--muted-foreground)]">권장 가공 온도</div>
        <div class="text-sm font-bold font-mono mt-0.5">${sim.procWindow[0]}~${sim.procWindow[1]} °C</div>
      </div>
    `;

    document.getElementById('mix-compliance-bar').innerHTML = Object.entries(MatSim.COMPLIANCE_TAGS)
      .map(([tag, info]) => {
        const ok = sim.compliance[tag];
        return `<span class="px-2 py-0.5 rounded text-xs font-semibold border ${
          ok
            ? 'bg-[var(--secondary)] text-[var(--secondary-foreground)] border-[var(--primary)]'
            : 'bg-[var(--background)] text-[var(--muted-foreground)] border-[var(--border)] opacity-55'
        }">${ok ? '✓ ' : '✕ '}${info.label}</span>`;
      })
      .join('');

    const p = sim.props;
    let profileType = '균형형 엔지니어링 복합재';
    let useCases = '범용 구조 하우징, 전자제품 외장';
    if (p.stiffness >= 78 && p.tensile >= 75) {
      profileType = '초고강성 구조용 복합재';
      useCases = '드론/항공 프레임, 로보틱스 암, 스포츠 경량 부품';
    } else if (p.flexibility >= 72 && p.hardness <= 55) {
      profileType = '고유연 탄성체 컴파운드';
      useCases = '웨어러블 밴드, 충격 흡수 댐퍼, 소프트 씰링';
    } else if (p.thermal >= 82 && p.hardness >= 70) {
      profileType = '고내열 산업용 엔지니어링 소재';
      useCases = '자동차 엔진룸 부품, 전기·반도체 절연 하우징';
    } else if (sim.compliance.ECO) {
      profileType = `ESG 친환경 복합재 (친환경 원료 ${sim.ecoRatio}%)`;
      useCases = '저탄소 패키징, 친환경 소비재 하우징';
    }
    document.getElementById('mix-classification').innerHTML = `
      <div class="font-bold">${profileType}</div>
      <div class="text-[var(--muted-foreground)]">추천 응용: ${useCases}</div>
    `;

    document.getElementById('mix-props-detail').innerHTML = MatSim.PROPS.map((prop) => {
      const val = sim.props[prop.id];
      const u = sim.uncertainty ? sim.uncertainty[prop.id] : null;
      const baseVal = state.baseline ? state.baseline.props[prop.id] : null;
      const diff = baseVal !== null ? +(val - baseVal).toFixed(1) : null;
      return `
        <div class="p-3 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-1.5">
          <div class="flex items-center justify-between gap-2">
            <span class="text-xs font-bold">${prop.label} <span class="font-normal text-[var(--muted-foreground)]">${prop.en}</span></span>
            <div class="flex items-center gap-1 font-mono text-xs">
              <span class="text-sm font-bold">${val}</span>
              ${u ? `<span class="text-[var(--link)]">±${u}</span>` : ''}
              ${diff !== null ? `<span class="${diff >= 0 ? 'text-[var(--success)]' : 'text-[var(--error)]'}">(${diff >= 0 ? '+' : ''}${diff})</span>` : ''}
            </div>
          </div>
          <div class="h-2 w-full rounded-full bg-[var(--card)] overflow-hidden">
            <div class="h-full rounded-full bg-[var(--primary)]" style="width:${val}%"></div>
          </div>
          <div class="flex items-center justify-between text-xs text-[var(--muted-foreground)]">
            <span class="truncate">${prop.desc}</span>
            <span class="font-mono font-semibold text-[var(--foreground)] shrink-0 ml-2">${prop.formatReal(val, sim)}</span>
          </div>
        </div>
      `;
    }).join('');

    // Diagnostics + Auto-Compatibilizer Prescription Button
    const diagHtml = [];
    for (const s of sim.synergies) {
      diagHtml.push(`<div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--success)]">✦ ${s}</div>`);
    }
    for (const w of sim.warnings) {
      diagHtml.push(`<div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--warning)]">⚠ ${w}</div>`);
    }
    if (sim.compatAdvice) {
      diagHtml.push(`
        <div class="p-3 rounded-lg bg-[var(--secondary)] border border-[var(--primary)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <div>
            <div class="font-bold text-[var(--secondary-foreground)]">상용화제 자동 처방 제안</div>
            <div class="text-[var(--muted-foreground)]">상용화제(MAH-g / Silane) ${sim.compatAdvice.recommendedPct}% 첨가 시 계면 상분리 해소 및 인장 강도 회복</div>
          </div>
          <button type="button" onclick="applyAutoCompatibilizer(${sim.compatAdvice.recommendedPct})"
            class="px-3 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] font-bold shrink-0">
            + 상용화제 ${sim.compatAdvice.recommendedPct}% 자동 처방
          </button>
        </div>
      `);
    }
    if (diagHtml.length === 0) {
      diagHtml.push('<div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--muted-foreground)]">공정 경고 없이 안정적으로 성형·혼합 가능한 배합입니다.</div>');
    }
    document.getElementById('mix-diagnostics').innerHTML = diagHtml.join('');

    renderBOM(sim);
  }

  function applyAutoCompatibilizer(pct) {
    const existing = state.mix.find((m) => m.id === 'compatibilizer');
    if (existing) {
      existing.weight = pct;
    } else {
      if (state.mix.length >= 6) {
        showToast('소재가 6종 가득 차 있어 기존 소재 1종을 줄인 뒤 적용해 주세요.');
        return;
      }
      const total = state.mix.reduce((a, b) => a + b.weight, 0) || 100;
      const scale = (100 - pct) / total;
      state.mix.forEach((it) => { it.weight = Math.max(1, Math.round(it.weight * scale)); });
      state.mix.push({ id: 'compatibilizer', weight: pct });
    }
    normalizeMix();
    showToast(`상용화제 ${pct}% 자동 처방이 적용되었습니다.`);
  }

  function renderBOM(preSim) {
    const sim = preSim || MatSim.simulateBlend(state.mix, state.processCond);
    const batchKg = Math.max(0.1, Number(document.getElementById('bom-batch-kg').value) || 100);
    const rows = sim.items.map((it) => {
      const kg = +(it.weight * batchKg).toFixed(2);
      const cost = Math.round(kg * it.mat.cost);
      const co2 = +(kg * (it.mat.co2 || 3.5)).toFixed(1);
      return `
        <tr>
          <td class="py-1.5 pr-2 font-medium">${it.mat.short}</td>
          <td class="py-1.5 px-2 text-right font-mono">${(it.weight * 100).toFixed(1)}%</td>
          <td class="py-1.5 px-2 text-right font-mono">${kg} kg</td>
          <td class="py-1.5 px-2 text-right font-mono">₩${cost.toLocaleString()}</td>
          <td class="py-1.5 pl-2 text-right font-mono">${co2} kg</td>
        </tr>
      `;
    }).join('');
    const totalCost = Math.round(batchKg * sim.cost);
    const totalCo2 = +(batchKg * sim.co2).toFixed(1);
    document.getElementById('bom-table-wrap').innerHTML = `
      <table class="w-full text-xs border-collapse">
        <thead>
          <tr class="border-b border-[var(--border)] text-[var(--muted-foreground)]">
            <th class="py-1.5 pr-2 text-left">원료</th>
            <th class="py-1.5 px-2 text-right">비율</th>
            <th class="py-1.5 px-2 text-right">투입량</th>
            <th class="py-1.5 px-2 text-right">원재료비</th>
            <th class="py-1.5 pl-2 text-right">CO₂</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-[var(--card-border)]">${rows}</tbody>
        <tfoot>
          <tr class="border-t border-[var(--border)] font-bold">
            <td class="py-2 pr-2">합계</td>
            <td class="py-2 px-2 text-right font-mono">100%</td>
            <td class="py-2 px-2 text-right font-mono">${batchKg} kg</td>
            <td class="py-2 px-2 text-right font-mono text-[var(--primary)]">₩${totalCost.toLocaleString()}</td>
            <td class="py-2 pl-2 text-right font-mono">${totalCo2} kg</td>
          </tr>
        </tfoot>
      </table>
    `;
  }

  function downloadBOMCSV() {
    const sim = MatSim.simulateBlend(state.mix, state.processCond);
    const batchKg = Math.max(0.1, Number(document.getElementById('bom-batch-kg').value) || 100);
    const headers = ['소재ID', '소재명', '대표그레이드', '비율(%)', '투입중량(kg)', '단가(KRW/kg)', '소요비용(KRW)', '탄소배출(kgCO2e)'];
    const rows = sim.items.map((it) => {
      const kg = +(it.weight * batchKg).toFixed(3);
      return [it.id, it.mat.name, it.mat.grade || '', +(it.weight * 100).toFixed(2), kg, it.mat.cost, Math.round(kg * it.mat.cost), +(kg * it.mat.co2).toFixed(2)];
    });
    rows.push(['TOTAL', '배치 합계', '', 100, batchKg, Math.round(sim.cost), Math.round(batchKg * sim.cost), +(batchKg * sim.co2).toFixed(2)]);
    downloadCSV(`MatLabSim_BOM_${batchKg}kg.csv`, headers, rows);
  }

  function updateMixWeight(idx, val, source = 'range') {
    const clamped = MatSim.clamp(Number(val) || 0, 0, 100);
    state.mix[idx].weight = clamped;
    if (source === 'range') {
      const nEl = document.getElementById(`mix-num-${idx}`);
      if (nEl) nEl.value = clamped;
    } else {
      const rEl = document.getElementById(`mix-range-${idx}`);
      if (rEl) rEl.value = clamped;
    }
    renderMixer(false);
  }

  function normalizeMix() {
    const sum = state.mix.reduce((a, b) => a + (Number(b.weight) || 0), 0);
    if (sum <= 0) return;
    let acc = 0;
    state.mix.forEach((it, idx) => {
      if (idx === state.mix.length - 1) it.weight = Math.max(0, 100 - acc);
      else {
        it.weight = Math.round((it.weight / sum) * 100);
        acc += it.weight;
      }
    });
    renderMixer(true);
  }

  function addMaterialToMix() {
    const id = document.getElementById('mix-add-select').value;
    if (!id) return;
    if (state.mix.length >= 6) return showToast('최대 6종까지 동시 배합할 수 있습니다.');
    const total = state.mix.reduce((a, b) => a + b.weight, 0) || 100;
    state.mix.forEach((it) => { it.weight = Math.max(1, Math.round((it.weight / total) * 85)); });
    const newSum = state.mix.reduce((a, b) => a + b.weight, 0);
    state.mix.push({ id, weight: Math.max(5, 100 - newSum) });
    renderMixer(true);
  }

  function removeMixItem(idx) {
    if (state.mix.length <= 1) return;
    state.mix.splice(idx, 1);
    normalizeMix();
  }

  function saveBaseline() {
    state.baseline = MatSim.simulateBlend(state.mix, state.processCond);
    renderMixer(false);
    showToast('비교 기준 배합이 저장되었습니다.');
  }

  function clearBaseline() {
    state.baseline = null;
    renderMixer(false);
  }

  function copyMixToTargets() {
    const sim = MatSim.simulateBlend(state.mix, state.processCond);
    state.activePreset = null;
    for (const p of MatSim.PROPS) {
      state.targets[p.id] = Math.round(sim.props[p.id]);
      state.weights[p.id] = 2;
    }
    renderPresets();
    renderTargetSliders();
    switchTab('recommend');
    runOptimization();
    showToast('현재 배합 물성을 목표로 대체 배합을 탐색했습니다.');
  }

  function exportMixJSON() {
    const sim = MatSim.simulateBlend(state.mix, state.processCond);
    const payload = {
      processConditions: state.processCond,
      formulation: sim.items.map((it) => ({ id: it.id, name: it.mat.name, ratioPercent: +(it.weight * 100).toFixed(1) })),
      predictedProperties: sim.props,
      uncertainty95CI: sim.uncertainty,
      izod_kJ_m2: sim.izod,
      density_g_cm3: +sim.density.toFixed(3),
      cost_KRW_kg: Math.round(sim.cost),
      co2_kgCO2e_kg: sim.co2,
      compliance: sim.compliance,
      synergies: sim.synergies,
      warnings: sim.warnings
    };
    const text = JSON.stringify(payload, null, 2);
    if (window.AndroidBridge && typeof window.AndroidBridge.copyText === 'function') {
      window.AndroidBridge.copyText(text);
      showToast('배합 결과 JSON이 클립보드에 복사되었습니다.');
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast('배합 결과 JSON이 클립보드에 복사되었습니다.'));
    } else {
      showToast('JSON 생성 완료');
    }
  }

  // =========================================================================
  // TAB 3: MONTE CARLO TOLERANCE & TORNADO SENSITIVITY
  // =========================================================================
  function initMCPropSelect() {
    document.getElementById('mc-prop').innerHTML = MatSim.PROPS.map(
      (p) => `<option value="${p.id}">${p.label} (${p.en})</option>`
    ).join('');
  }

  function syncMCSpecDefaults() {
    const sim = MatSim.simulateBlend(state.mix, state.processCond);
    const propId = document.getElementById('mc-prop').value || 'stiffness';
    const base = sim.props[propId];
    document.getElementById('mc-lsl').value = Math.max(0, Math.round(base - 6));
    document.getElementById('mc-usl').value = Math.min(100, Math.round(base + 6));
  }

  function runSensitivityUI(notify = false) {
    const sim = MatSim.simulateBlend(state.mix, state.processCond);
    document.getElementById('mc-active-blend').textContent = `분석 배합: ${formatCompShort(sim.items)}`;

    const propId = document.getElementById('mc-prop').value || 'stiffness';
    const mc = MatSim.runMonteCarloAnalysis(state.mix, propId, {
      trials: 500,
      ratioTolPct: Number(document.getElementById('mc-ratio-tol').value) || 2.0,
      tempTolC: Number(document.getElementById('mc-temp-tol').value) || 10,
      lsl: Number(document.getElementById('mc-lsl').value),
      usl: Number(document.getElementById('mc-usl').value),
      processCond: state.processCond
    });
    state.lastMC = mc;

    const yieldColor = mc.yieldPct >= 95 ? 'text-[var(--success)]' : mc.yieldPct >= 80 ? 'text-[var(--warning)]' : 'text-[var(--error)]';
    const cpkColor = mc.cpk >= 1.33 ? 'text-[var(--success)]' : mc.cpk >= 1.0 ? 'text-[var(--warning)]' : 'text-[var(--error)]';
    document.getElementById('mc-kpi-row').innerHTML = `
      <div class="p-3 rounded-xl bg-[var(--card)] border border-[var(--border)]">
        <div class="text-xs text-[var(--muted-foreground)]">예상 양산 합격률</div>
        <div class="text-lg font-bold font-mono mt-0.5 ${yieldColor}">${mc.yieldPct}%</div>
      </div>
      <div class="p-3 rounded-xl bg-[var(--card)] border border-[var(--border)]">
        <div class="text-xs text-[var(--muted-foreground)]">공정능력지수 (Cpk)</div>
        <div class="text-lg font-bold font-mono mt-0.5 ${cpkColor}">${mc.cpk} <span class="text-xs font-normal text-[var(--muted-foreground)]">(Cp ${mc.cp})</span></div>
      </div>
      <div class="p-3 rounded-xl bg-[var(--card)] border border-[var(--border)]">
        <div class="text-xs text-[var(--muted-foreground)]">평균 ± 표준편차</div>
        <div class="text-base font-bold font-mono mt-1">${mc.mean} ± ${mc.std}</div>
      </div>
      <div class="p-3 rounded-xl bg-[var(--card)] border border-[var(--border)]">
        <div class="text-xs text-[var(--muted-foreground)]">최소 ~ 최대 범위</div>
        <div class="text-base font-bold font-mono mt-1">${mc.minVal} ~ ${mc.maxVal}</div>
      </div>
    `;

    document.getElementById('mc-hist-wrap').innerHTML = MatSim.renderHistogramSVG(mc);
    document.getElementById('mc-tornado-wrap').innerHTML = MatSim.renderTornadoSVG(mc.tornado);
    if (notify) showToast(`500회 Monte Carlo 완료 (합격률 ${mc.yieldPct}%, Cpk ${mc.cpk})`);
  }

  // =========================================================================
  // TAB 4: PHYSICS-INFORMED ML CALIBRATION & BAYESIAN MIXTURE DOE
  // =========================================================================
  function updateMLBadge() {
    const active = MatSim.mlModel.enabled && MatSim.mlModel.trained;
    document.getElementById('hdr-ml-badge').classList.toggle('hidden', !active);
    const cb = document.getElementById('ml-enable-toggle');
    if (cb) cb.checked = MatSim.mlModel.enabled;
  }

  function toggleMLCalibration(checked) {
    if (checked && !MatSim.mlModel.trained) {
      showToast('먼저 실험 데이터를 2건 이상 로드하거나 등록해 모델을 학습시켜 주세요.');
      document.getElementById('ml-enable-toggle').checked = false;
      return;
    }
    MatSim.mlModel.enabled = checked;
    updateMLBadge();
    runOptimization();
    renderMLDOE();
    showToast(checked ? 'ML 실험 보정 모델이 전체 시뮬레이터에 적용되었습니다.' : '순수 물리 모델 모드로 전환되었습니다.');
  }

  function loadSampleLabData() {
    state.experiments = MatSim.SAMPLE_LAB_EXPERIMENTS.map((e) => ({
      ...e,
      items: e.items.map((x) => ({ ...x })),
      measured: { ...e.measured }
    }));
    const res = MatSim.trainMLCalibration(state.experiments, state.processCond);
    if (res.ok) {
      MatSim.mlModel.enabled = true;
      persistExperiments();
      updateMLBadge();
      runOptimization();
      renderMLDOE();
      showToast(`샘플 실측 8건으로 GP 모델 학습 완료 (RMSE ${res.metrics.improvePct}% 개선)`);
    }
  }

  function clearExperiments() {
    state.experiments = [];
    MatSim.mlModel.enabled = false;
    MatSim.mlModel.trained = false;
    MatSim.mlModel.experiments = [];
    MatSim.mlModel.metrics = null;
    persistExperiments();
    updateMLBadge();
    renderMLDOE();
    showToast('실험 데이터를 초기화했습니다.');
  }

  function handleAddExperiment(e) {
    e.preventDefault();
    const sim = MatSim.simulatePhysicsRaw(state.mix, state.processCond);
    const exp = {
      id: `LAB-${String(state.experiments.length + 1).padStart(2, '0')}`,
      label: document.getElementById('exp-label').value.trim(),
      items: sim.items.map((it) => ({ id: it.id, weight: Math.round(it.weight * 100) })),
      measured: {
        hardness: Number(document.getElementById('exp-hardness').value),
        stiffness: Number(document.getElementById('exp-stiffness').value),
        flexibility: Number(document.getElementById('exp-flexibility').value),
        tensile: Number(document.getElementById('exp-tensile').value),
        thermal: Number(document.getElementById('exp-thermal').value),
        lightweight: sim.props.lightweight
      }
    };
    state.experiments.push(exp);
    const res = MatSim.trainMLCalibration(state.experiments, state.processCond);
    if (res.ok) MatSim.mlModel.enabled = true;
    persistExperiments();
    updateMLBadge();
    e.target.reset();
    renderMLDOE();
    showToast(`'${exp.label}' 실측 데이터가 등록되고 GP 모델이 재학습되었습니다.`);
  }

  function exportExperimentsCSV() {
    if (!state.experiments.length) return showToast('내보낼 실험 데이터가 없습니다.');
    const headers = ['id', 'label', 'formula', 'hardness', 'stiffness', 'flexibility', 'tensile', 'thermal', 'lightweight'];
    const rows = state.experiments.map((e) => [
      e.id,
      e.label,
      e.items.map((it) => `${it.id}:${it.weight}`).join(';'),
      e.measured.hardness,
      e.measured.stiffness,
      e.measured.flexibility,
      e.measured.tensile,
      e.measured.thermal,
      e.measured.lightweight
    ]);
    downloadCSV('MatLabSim_Experiments.csv', headers, rows);
  }

  function importExperimentsCSV(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseCSV(reader.result);
      let added = 0;
      for (const row of parsed) {
        if (!row.formula) continue;
        const items = row.formula.split(';').map((tok) => {
          const [id, w] = tok.split(':');
          return { id: (id || '').trim(), weight: Number(w) || 0 };
        }).filter((x) => x.id && x.weight > 0 && MatSim.getMaterialById(x.id));
        if (!items.length) continue;
        const phys = MatSim.simulatePhysicsRaw(items, state.processCond);
        state.experiments.push({
          id: row.id || `CSV-${state.experiments.length + 1}`,
          label: row.label || `CSV 시편 ${state.experiments.length + 1}`,
          items,
          measured: {
            hardness: Number(row.hardness) || phys.props.hardness,
            stiffness: Number(row.stiffness) || phys.props.stiffness,
            flexibility: Number(row.flexibility) || phys.props.flexibility,
            tensile: Number(row.tensile) || phys.props.tensile,
            thermal: Number(row.thermal) || phys.props.thermal,
            lightweight: Number(row.lightweight) || phys.props.lightweight
          }
        });
        added++;
      }
      if (added > 0) {
        const res = MatSim.trainMLCalibration(state.experiments, state.processCond);
        if (res.ok) MatSim.mlModel.enabled = true;
        persistExperiments();
        updateMLBadge();
        renderMLDOE();
        showToast(`CSV에서 실험 데이터 ${added}건을 불러와 학습했습니다.`);
      } else {
        showToast('유효한 formula(예: pc:70;tpu:30) 열이 포함된 CSV가 아닙니다.');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  function updateDOEBeta(val) {
    state.doeBeta = Number(val);
    const lbl = state.doeBeta < 0.3 ? '활용 중심' : state.doeBeta > 0.7 ? '탐험 중심' : '균형';
    document.getElementById('doe-beta-val').textContent = `${lbl} (${state.doeBeta.toFixed(2)})`;
    renderDOEList();
  }

  function renderDOEList() {
    state.doeResults = MatSim.recommendNextExperiments(state.targets, state.weights, {
      explorationBeta: state.doeBeta,
      count: 5,
      allowedCats: state.allowedCats,
      processCond: state.processCond
    });
    document.getElementById('doe-list').innerHTML = state.doeResults.map((d, idx) => `
      <div class="p-3 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-1.5 text-xs">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="flex items-center gap-2">
            <span class="px-2 py-0.5 rounded bg-[var(--primary)] text-[var(--primary-foreground)] font-bold font-mono">DOE-${idx + 1}</span>
            <span class="font-bold">${formatCompShort(d.sim.items)}</span>
          </div>
          <span class="font-mono font-bold text-[var(--primary)]">획득점수 ${d.acq}</span>
        </div>
        <div class="text-[var(--muted-foreground)]">${d.reason} · 기존 데이터 최소거리 ${d.minDist}</div>
        <div class="flex flex-wrap items-center justify-between gap-2 pt-1 font-mono text-[var(--muted-foreground)]">
          <span>경도 ${d.sim.props.hardness} · 강성 ${d.sim.props.stiffness} · 유연 ${d.sim.props.flexibility} · 인장 ${d.sim.props.tensile} · 내열 ${d.sim.props.thermal}</span>
          <button type="button" onclick="loadDOEtoMixer(${idx})" class="font-sans font-semibold text-[var(--link)] hover:underline">랩으로 로드 →</button>
        </div>
      </div>
    `).join('');
  }

  function loadDOEtoMixer(idx) {
    const d = state.doeResults[idx];
    if (!d) return;
    state.mix = d.items.map((x) => ({ ...x }));
    switchTab('mixer');
    showToast(`DOE-${idx + 1} 후보 배합을 배합 랩으로 불러왔습니다.`);
  }

  function downloadDOECSV() {
    if (!state.doeResults.length) return;
    const headers = ['시편번호', '배합조성', '선정사유', '예측경도', '예측강성', '예측유연성', '예측인장', '예측내열', '밀도(g/cm3)', '예상원가(KRW/kg)', '실측경도(기입)', '실측강성(기입)'];
    const rows = state.doeResults.map((d, idx) => [
      `DOE-${idx + 1}`,
      formatCompShort(d.sim.items),
      d.reason,
      d.sim.props.hardness,
      d.sim.props.stiffness,
      d.sim.props.flexibility,
      d.sim.props.tensile,
      d.sim.props.thermal,
      d.sim.density.toFixed(2),
      Math.round(d.sim.cost),
      '',
      ''
    ]);
    downloadCSV('MatLabSim_Mixture_DOE_Plan.csv', headers, rows);
  }

  function renderMLDOE() {
    const m = MatSim.mlModel.metrics;
    document.getElementById('ml-metrics-box').innerHTML = m
      ? `
        <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
          <div class="text-xs text-[var(--muted-foreground)]">학습 데이터</div>
          <div class="text-base font-bold font-mono">${m.sampleCount}건</div>
        </div>
        <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
          <div class="text-xs text-[var(--muted-foreground)]">RMSE (물리 → ML)</div>
          <div class="text-sm font-bold font-mono">${m.physRmse} → <span class="text-[var(--success)]">${m.looRmse}</span></div>
        </div>
        <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
          <div class="text-xs text-[var(--muted-foreground)]">LOOCV 오차 개선</div>
          <div class="text-base font-bold font-mono ${m.improvePct >= 0 ? 'text-[var(--success)]' : 'text-[var(--warning)]'}">${m.improvePct >= 0 ? '+' : ''}${m.improvePct}%</div>
        </div>
      `
      : `
        <div class="col-span-3 p-3 rounded-lg bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--muted-foreground)]">
          등록된 실측 데이터가 없습니다. <strong>"샘플 R&amp;D 실측 8건 로드"</strong>를 누르거나 사내 시험 결과 CSV를 업로드하면 Physics-Informed GP 보정 모델이 즉시 학습됩니다.
        </div>
      `;

    const tbl = document.getElementById('ml-exp-table');
    tbl.innerHTML = state.experiments.length
      ? `
        <div class="hidden md:block overflow-x-auto">
          <table class="w-full text-xs border-collapse min-w-[480px]">
            <thead>
              <tr class="border-b border-[var(--border)] text-[var(--muted-foreground)]">
                <th class="py-1.5 text-left">시편</th>
                <th class="py-1.5 text-left">배합</th>
                <th class="py-1.5 text-right">경도</th>
                <th class="py-1.5 text-right">강성</th>
                <th class="py-1.5 text-right">유연</th>
                <th class="py-1.5 text-right">인장</th>
                <th class="py-1.5 text-right">내열</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--card-border)]">
              ${state.experiments.map((e) => `
                <tr>
                  <td class="py-1.5 font-semibold">${e.label}</td>
                  <td class="py-1.5 text-[var(--muted-foreground)]">${e.items.map((x) => `${(MatSim.getMaterialById(x.id) || {}).short || x.id} ${x.weight}%`).join('+')}</td>
                  <td class="py-1.5 text-right font-mono">${e.measured.hardness}</td>
                  <td class="py-1.5 text-right font-mono">${e.measured.stiffness}</td>
                  <td class="py-1.5 text-right font-mono">${e.measured.flexibility}</td>
                  <td class="py-1.5 text-right font-mono">${e.measured.tensile}</td>
                  <td class="py-1.5 text-right font-mono">${e.measured.thermal}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div class="md:hidden space-y-2">
          ${state.experiments.map((e) => `
            <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-1.5 text-xs">
              <div class="flex items-center justify-between gap-2">
                <span class="font-bold">${e.label}</span>
                <span class="text-[var(--muted-foreground)] truncate">${e.items.map((x) => `${(MatSim.getMaterialById(x.id) || {}).short || x.id} ${x.weight}%`).join(' + ')}</span>
              </div>
              <div class="grid grid-cols-5 gap-1 text-center font-mono bg-[var(--card)] rounded p-1.5 border border-[var(--card-border)]">
                <div><span class="block text-[var(--muted-foreground)]">경도</span><strong>${e.measured.hardness}</strong></div>
                <div><span class="block text-[var(--muted-foreground)]">강성</span><strong>${e.measured.stiffness}</strong></div>
                <div><span class="block text-[var(--muted-foreground)]">유연</span><strong>${e.measured.flexibility}</strong></div>
                <div><span class="block text-[var(--muted-foreground)]">인장</span><strong>${e.measured.tensile}</strong></div>
                <div><span class="block text-[var(--muted-foreground)]">내열</span><strong>${e.measured.thermal}</strong></div>
              </div>
            </div>
          `).join('')}
        </div>
      `
      : '';

    renderDOEList();
  }

  // =========================================================================
  // TAB 5: PROJECT VERSIONS & COMPARISON + PRINT/PDF REPORT
  // =========================================================================
  function quickSaveVersion() {
    const name = `Ver ${String.fromCharCode(65 + (state.versions.length % 26))}${state.versions.length >= 26 ? state.versions.length : ''}`;
    saveVersionWithName(name);
  }

  function saveCurrentAsVersion() {
    const inp = document.getElementById('ver-name-input');
    const name = (inp.value || '').trim() || `Ver ${state.versions.length + 1}`;
    inp.value = '';
    saveVersionWithName(name);
    renderVersions();
  }

  function saveVersionWithName(name) {
    const sim = MatSim.simulateBlend(state.mix, state.processCond);
    state.versions.unshift({
      id: 'ver_' + Date.now(),
      name,
      savedAt: new Date().toLocaleString('ko-KR'),
      processCond: { ...state.processCond },
      mix: sim.items.map((it) => ({ id: it.id, weight: Math.round(it.weight * 100) })),
      summary: formatCompShort(sim.items),
      props: { ...sim.props },
      izod: sim.izod,
      density: +sim.density.toFixed(2),
      cost: Math.round(sim.cost),
      co2: sim.co2,
      compliance: { ...sim.compliance },
      warnings: sim.warnings.length
    });
    persistVersions();
    showToast(`'${name}' 버전이 프로젝트 이력에 저장되었습니다.`);
  }

  function loadVersionToMixer(idx) {
    const v = state.versions[idx];
    if (!v) return;
    state.mix = v.mix.map((x) => ({ ...x }));
    switchTab('mixer');
    showToast(`'${v.name}' 배합을 불러왔습니다.`);
  }

  function deleteVersion(idx) {
    state.versions.splice(idx, 1);
    persistVersions();
    renderVersions();
  }

  function renderVersions() {
    const wrap = document.getElementById('versions-table-wrap');
    if (!state.versions.length) {
      wrap.innerHTML = '<p class="text-xs text-[var(--muted-foreground)] py-8 text-center">저장된 버전이 없습니다. 상단 "+ 현재 저장" 또는 배합 랩의 "버전 저장" 버튼으로 시편 대안을 추가해 비교해 보세요.</p>';
      return;
    }
    const minCost = Math.min(...state.versions.map((v) => v.cost));
    const minCo2 = Math.min(...state.versions.map((v) => v.co2));
    wrap.innerHTML = `
      <div class="hidden md:block overflow-x-auto">
        <table class="w-full text-xs border-collapse min-w-[760px]">
          <thead>
            <tr class="border-b border-[var(--border)] text-[var(--muted-foreground)]">
              <th class="py-2 pr-3 text-left">버전 / 저장시각</th>
              <th class="py-2 px-2 text-left">배합 조성</th>
              <th class="py-2 px-2 text-right">경도</th>
              <th class="py-2 px-2 text-right">강성</th>
              <th class="py-2 px-2 text-right">유연</th>
              <th class="py-2 px-2 text-right">인장</th>
              <th class="py-2 px-2 text-right">내열</th>
              <th class="py-2 px-2 text-right">Izod</th>
              <th class="py-2 px-2 text-right">밀도</th>
              <th class="py-2 px-2 text-right">원가(₩/kg)</th>
              <th class="py-2 px-2 text-right">CO₂</th>
              <th class="py-2 pl-2 text-right">작업</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--card-border)]">
            ${state.versions.map((v, idx) => `
              <tr class="hover:bg-[var(--background)]">
                <td class="py-2.5 pr-3">
                  <div class="font-bold">${v.name}</div>
                  <div class="text-[var(--muted-foreground)]">${v.savedAt}</div>
                </td>
                <td class="py-2.5 px-2 font-medium">${v.summary}</td>
                <td class="py-2.5 px-2 text-right font-mono">${v.props.hardness}</td>
                <td class="py-2.5 px-2 text-right font-mono">${v.props.stiffness}</td>
                <td class="py-2.5 px-2 text-right font-mono">${v.props.flexibility}</td>
                <td class="py-2.5 px-2 text-right font-mono">${v.props.tensile}</td>
                <td class="py-2.5 px-2 text-right font-mono">${v.props.thermal}</td>
                <td class="py-2.5 px-2 text-right font-mono">${v.izod}</td>
                <td class="py-2.5 px-2 text-right font-mono">${v.density}</td>
                <td class="py-2.5 px-2 text-right font-mono ${v.cost === minCost ? 'text-[var(--success)] font-bold' : ''}">₩${v.cost.toLocaleString()}</td>
                <td class="py-2.5 px-2 text-right font-mono ${v.co2 === minCo2 ? 'text-[var(--success)] font-bold' : ''}">${v.co2}</td>
                <td class="py-2.5 pl-2 text-right whitespace-nowrap">
                  <button type="button" onclick="loadVersionToMixer(${idx})" class="text-[var(--link)] font-semibold hover:underline mr-2">불러오기</button>
                  <button type="button" onclick="deleteVersion(${idx})" class="text-[var(--error)] hover:underline">삭제</button>
                </td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div class="md:hidden space-y-2.5">
        ${state.versions.map((v, idx) => `
          <div class="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-2 text-xs">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="font-bold text-sm">${v.name}</div>
                <div class="text-[var(--muted-foreground)]">${v.savedAt}</div>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <button type="button" onclick="loadVersionToMixer(${idx})" class="px-2.5 py-1 rounded-lg bg-[var(--secondary)] text-[var(--secondary-foreground)] font-semibold">불러오기</button>
                <button type="button" onclick="deleteVersion(${idx})" class="px-2 py-1 rounded-lg text-[var(--error)] border border-[var(--border)]">삭제</button>
              </div>
            </div>
            <div class="font-medium text-[var(--foreground)]">${v.summary}</div>
            <div class="grid grid-cols-5 gap-1 text-center font-mono bg-[var(--card)] rounded-lg p-2 border border-[var(--card-border)]">
              <div><span class="block text-[var(--muted-foreground)]">경도</span><strong>${v.props.hardness}</strong></div>
              <div><span class="block text-[var(--muted-foreground)]">강성</span><strong>${v.props.stiffness}</strong></div>
              <div><span class="block text-[var(--muted-foreground)]">유연</span><strong>${v.props.flexibility}</strong></div>
              <div><span class="block text-[var(--muted-foreground)]">인장</span><strong>${v.props.tensile}</strong></div>
              <div><span class="block text-[var(--muted-foreground)]">내열</span><strong>${v.props.thermal}</strong></div>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 font-mono text-[var(--muted-foreground)]">
              <span>Izod ${v.izod} · 밀도 ${v.density}</span>
              <span class="${v.cost === minCost ? 'text-[var(--success)] font-bold' : ''}">₩${v.cost.toLocaleString()}/kg</span>
              <span class="${v.co2 === minCo2 ? 'text-[var(--success)] font-bold' : ''}">${v.co2} CO₂</span>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function downloadVersionsCSV() {
    if (!state.versions.length) return showToast('저장된 버전이 없습니다.');
    const headers = ['버전명', '저장시각', '배합조성', '경도', '강성', '유연성', '인장강도', '내열성', '경량성', 'Izod(kJ/m2)', '밀도(g/cm3)', '원가(KRW/kg)', '탄소(kgCO2e/kg)'];
    const rows = state.versions.map((v) => [
      v.name, v.savedAt, v.summary,
      v.props.hardness, v.props.stiffness, v.props.flexibility, v.props.tensile, v.props.thermal, v.props.lightweight,
      v.izod, v.density, v.cost, v.co2
    ]);
    downloadCSV('MatLabSim_Version_Comparison.csv', headers, rows);
  }

  function printTechnicalReport() {
    const sim = MatSim.simulateBlend(state.mix, state.processCond);
    const batchKg = Math.max(0.1, Number(document.getElementById('bom-batch-kg').value) || 100);
    const nowStr = new Date().toLocaleString('ko-KR');

    const root = document.getElementById('print-report-root');
    root.innerHTML = `
      <div style="border-bottom: 2px solid #0f766e; padding-bottom: 10px; margin-bottom: 16px;">
        <h1 style="font-size: 20px; font-weight: 700; margin: 0;">MatLab Sim Pro v${APP_VERSION} — 소재 배합 기술 검토 성적서</h1>
        <div style="font-size: 12px; color: #475569; margin-top: 4px;">
          발행일시: ${nowStr} | 성형공정: ${MatSim.PROCESS_TYPES[state.processCond.processType].label} | 배향: ${MatSim.ORIENTATION_FACTORS[state.processCond.orientation].label} | 환경: ${state.processCond.ambientTemp}°C / ${state.processCond.humidity}%RH | ML보정: ${sim.mlCalibrated ? '활성' : '미적용'}
        </div>
      </div>

      <h2 style="font-size: 14px; font-weight: 700; margin: 12px 0 4px;">1. 배합 조성 및 배치 BOM (기준 배치: ${batchKg} kg)</h2>
      <table>
        <thead><tr><th>소재명</th><th>대표 그레이드</th><th>비율(%)</th><th>투입량(kg)</th><th>단가(₩/kg)</th><th>소요비용(₩)</th><th>탄소(kgCO₂e)</th></tr></thead>
        <tbody>
          ${sim.items.map((it) => {
            const kg = +(it.weight * batchKg).toFixed(2);
            return `<tr><td>${it.mat.name}</td><td>${it.mat.grade || '-'}</td><td>${(it.weight * 100).toFixed(1)}%</td><td>${kg}</td><td>₩${it.mat.cost.toLocaleString()}</td><td>₩${Math.round(kg * it.mat.cost).toLocaleString()}</td><td>${(kg * it.mat.co2).toFixed(1)}</td></tr>`;
          }).join('')}
          <tr style="font-weight:700;"><td>합계</td><td>-</td><td>100%</td><td>${batchKg}</td><td>₩${Math.round(sim.cost).toLocaleString()}</td><td>₩${Math.round(batchKg * sim.cost).toLocaleString()}</td><td>${(batchKg * sim.co2).toFixed(1)}</td></tr>
        </tbody>
      </table>

      <h2 style="font-size: 14px; font-weight: 700; margin: 16px 0 4px;">2. 예측 물리적 특성 및 규제·ESG 판정</h2>
      <table>
        <thead><tr><th>물성 항목</th><th>예측 지수 (0~100)</th><th>95% 신뢰구간</th><th>공학적 환산치 (ASTM/ISO)</th></tr></thead>
        <tbody>
          ${MatSim.PROPS.map((p) => `<tr><td>${p.label} (${p.en})</td><td>${sim.props[p.id]}</td><td>${sim.uncertainty ? '±' + sim.uncertainty[p.id] : '-'}</td><td>${p.formatReal(sim.props[p.id], sim)}</td></tr>`).join('')}
          <tr><td>충격강도 (Izod Notched)</td><td>-</td><td>-</td><td>${sim.izod} kJ/m²</td></tr>
          <tr><td>권장 가공 온도 창</td><td>-</td><td>-</td><td>${sim.procWindow[0]} ~ ${sim.procWindow[1]} °C</td></tr>
          <tr><td>규제 및 ESG 충족</td><td colspan="3">${Object.entries(sim.compliance).map(([k, v]) => `${k}: ${v ? '충족' : '미충족'}`).join(' | ')} (탄소발자국: ${sim.co2} kgCO₂e/kg)</td></tr>
        </tbody>
      </table>

      <h2 style="font-size: 14px; font-weight: 700; margin: 16px 0 4px;">3. 시너지 및 공정 주의사항</h2>
      <ul style="font-size: 12px; margin: 4px 0 12px 18px;">
        ${sim.synergies.map((s) => `<li>[시너지] ${s}</li>`).join('')}
        ${sim.warnings.map((w) => `<li>[주의] ${w}</li>`).join('')}
        ${!sim.synergies.length && !sim.warnings.length ? '<li>특이 공정 경고 없음</li>' : ''}
      </ul>

      ${state.versions.length ? `
        <h2 style="font-size: 14px; font-weight: 700; margin: 16px 0 4px;">4. 저장된 프로젝트 버전 비교표</h2>
        <table>
          <thead><tr><th>버전</th><th>조성</th><th>경도</th><th>강성</th><th>유연</th><th>인장</th><th>내열</th><th>원가(₩/kg)</th><th>CO₂</th></tr></thead>
          <tbody>
            ${state.versions.map((v) => `<tr><td>${v.name}</td><td>${v.summary}</td><td>${v.props.hardness}</td><td>${v.props.stiffness}</td><td>${v.props.flexibility}</td><td>${v.props.tensile}</td><td>${v.props.thermal}</td><td>₩${v.cost.toLocaleString()}</td><td>${v.co2}</td></tr>`).join('')}
          </tbody>
        </table>
      ` : ''}
    `;

    window.print();
  }

  // =========================================================================
  // TAB 6: COMMERCIAL MATERIAL DB & TDS CSV IMPORT/EXPORT
  // =========================================================================
  function setLibFilter(cat) {
    state.libCatFilter = cat;
    renderLibrary();
  }

  function renderLibrary() {
    const filters = [['all', '전체'], ...Object.entries(MatSim.CATEGORIES).map(([k, v]) => [k, v.badge])];
    document.getElementById('lib-filter-bar').innerHTML = filters.map(([k, lbl]) => `
      <button type="button" onclick="setLibFilter('${k}')"
        class="px-2.5 py-1.5 sm:py-1 rounded-lg text-xs border ${
          state.libCatFilter === k ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] font-semibold' : 'bg-[var(--background)] text-[var(--muted-foreground)] border-[var(--border)]'
        }">${lbl}</button>
    `).join('');

    const q = (document.getElementById('lib-search').value || '').trim().toLowerCase();
    const rows = MatSim.MATERIALS.filter((m) => {
      if (state.libCatFilter !== 'all' && m.category !== state.libCatFilter) return false;
      if (!q) return true;
      const hay = `${m.name} ${m.grade || ''} ${m.note || ''} ${(m.tags || []).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });

    document.getElementById('lib-table-wrap').innerHTML = `
      <div class="hidden md:block overflow-x-auto">
        <table class="w-full text-xs text-left border-collapse min-w-[740px]">
          <thead>
            <tr class="border-b border-[var(--border)] text-[var(--muted-foreground)]">
              <th class="py-2 pr-2">소재명 / 그레이드</th>
              <th class="py-2 px-1.5">인증</th>
              <th class="py-2 px-1.5 text-right">경도</th>
              <th class="py-2 px-1.5 text-right">강성</th>
              <th class="py-2 px-1.5 text-right">유연</th>
              <th class="py-2 px-1.5 text-right">인장</th>
              <th class="py-2 px-1.5 text-right">내열</th>
              <th class="py-2 px-1.5 text-right">밀도</th>
              <th class="py-2 px-1.5 text-right">CO₂</th>
              <th class="py-2 pl-1.5 text-right">단가</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--card-border)]">
            ${rows.map((m) => `
              <tr class="hover:bg-[var(--background)]">
                <td class="py-2 pr-2">
                  <div class="font-bold">${m.name}</div>
                  <div class="text-[var(--muted-foreground)]">${m.grade || m.note} · 가공 ${m.procTemp[0]}~${m.procTemp[1]}°C</div>
                </td>
                <td class="py-2 px-1.5">
                  <div class="flex flex-wrap gap-1">${(m.tags || []).map((t) => `<span class="px-1.5 py-0.5 rounded bg-[var(--background)] border border-[var(--border)]">${t}</span>`).join('')}</div>
                </td>
                <td class="py-2 px-1.5 text-right font-mono">${m.props.hardness}</td>
                <td class="py-2 px-1.5 text-right font-mono">${m.props.stiffness}</td>
                <td class="py-2 px-1.5 text-right font-mono">${m.props.flexibility}</td>
                <td class="py-2 px-1.5 text-right font-mono">${m.props.tensile}</td>
                <td class="py-2 px-1.5 text-right font-mono">${m.props.thermal}</td>
                <td class="py-2 px-1.5 text-right font-mono">${m.density.toFixed(2)}</td>
                <td class="py-2 px-1.5 text-right font-mono">${m.co2}</td>
                <td class="py-2 pl-1.5 text-right font-mono">₩${m.cost.toLocaleString()}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      </div>
      <div class="md:hidden space-y-2.5">
        ${rows.map((m) => `
          <div class="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-2 text-xs">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="font-bold text-[var(--foreground)]">${m.name}</div>
                <div class="text-[var(--muted-foreground)]">${m.grade || m.note}</div>
              </div>
              <span class="px-2 py-0.5 rounded bg-[var(--card)] border border-[var(--border)] text-[var(--muted-foreground)] shrink-0">${MatSim.CATEGORIES[m.category].badge}</span>
            </div>
            <div class="grid grid-cols-5 gap-1 text-center font-mono bg-[var(--card)] rounded-lg p-1.5 border border-[var(--card-border)]">
              <div><span class="block text-[var(--muted-foreground)]">경도</span><strong>${m.props.hardness}</strong></div>
              <div><span class="block text-[var(--muted-foreground)]">강성</span><strong>${m.props.stiffness}</strong></div>
              <div><span class="block text-[var(--muted-foreground)]">유연</span><strong>${m.props.flexibility}</strong></div>
              <div><span class="block text-[var(--muted-foreground)]">인장</span><strong>${m.props.tensile}</strong></div>
              <div><span class="block text-[var(--muted-foreground)]">내열</span><strong>${m.props.thermal}</strong></div>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 font-mono text-[var(--muted-foreground)]">
              <span>밀도 ${m.density.toFixed(2)} · 가공 ${m.procTemp[0]}~${m.procTemp[1]}°C</span>
              <span class="text-[var(--foreground)] font-semibold">₩${m.cost.toLocaleString()} · ${m.co2} CO₂</span>
            </div>
            <div class="flex flex-wrap gap-1">${(m.tags || []).map((t) => `<span class="px-1.5 py-0.5 rounded bg-[var(--card)] border border-[var(--border)]">${t}</span>`).join('')}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function renderCustomFormSliders() {
    document.getElementById('cm-sliders').innerHTML = MatSim.PROPS.filter((p) => p.id !== 'lightweight')
      .map((p) => `
        <div class="space-y-0.5">
          <div class="flex justify-between">
            <span class="text-[var(--muted-foreground)]">${p.label}</span>
            <span id="cm-val-${p.id}" class="font-mono font-bold">55</span>
          </div>
          <input id="cm-${p.id}" type="range" min="0" max="100" value="55"
            oninput="document.getElementById('cm-val-${p.id}').textContent = this.value" class="w-full h-1.5 cursor-pointer" />
        </div>
      `)
      .join('');
  }

  function handleAddCustomMaterial(e) {
    e.preventDefault();
    const name = document.getElementById('cm-name').value.trim();
    if (!name) return;
    const tags = Array.from(document.querySelectorAll('input[name="cm-tag"]:checked')).map((el) => el.value);
    const newMat = {
      id: 'custom_' + Date.now(),
      name,
      short: name.slice(0, 8),
      grade: document.getElementById('cm-grade').value.trim() || '사내 커스텀 그레이드',
      category: document.getElementById('cm-cat').value,
      density: Number(document.getElementById('cm-density').value) || 1.2,
      cost: Number(document.getElementById('cm-cost').value) || 12000,
      co2: Number(document.getElementById('cm-co2').value) || 3.0,
      procTemp: [180, 260],
      moistureSens: 0.15,
      izod: 35,
      tags,
      props: {
        hardness: Number(document.getElementById('cm-hardness').value),
        stiffness: Number(document.getElementById('cm-stiffness').value),
        flexibility: Number(document.getElementById('cm-flexibility').value),
        tensile: Number(document.getElementById('cm-tensile').value),
        thermal: Number(document.getElementById('cm-thermal').value)
      },
      note: '사용자 커스텀 등록 소재'
    };
    MatSim.MATERIALS.push(newMat);
    persistCustomMaterials();
    e.target.reset();
    renderCustomFormSliders();
    renderLibrary();
    runOptimization();
    showToast(`'${name}' 소재가 DB에 등록되었습니다.`);
  }

  function exportMaterialsCSV() {
    const headers = ['id', 'name', 'grade', 'category', 'density', 'cost', 'co2', 'hardness', 'stiffness', 'flexibility', 'tensile', 'thermal', 'tags'];
    const rows = MatSim.MATERIALS.map((m) => [
      m.id, m.name, m.grade || '', m.category, m.density, m.cost, m.co2,
      m.props.hardness, m.props.stiffness, m.props.flexibility, m.props.tensile, m.props.thermal,
      (m.tags || []).join('|')
    ]);
    downloadCSV('MatLabSim_Material_TDS_DB.csv', headers, rows);
  }

  function importMaterialsCSV(event) {
    const file = event.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const parsed = parseCSV(reader.result);
      let added = 0;
      for (const r of parsed) {
        if (!r.name) continue;
        const id = r.id && !MatSim.getMaterialById(r.id) ? r.id : `custom_${Date.now()}_${added}`;
        MatSim.MATERIALS.push({
          id,
          name: r.name,
          short: r.name.slice(0, 8),
          grade: r.grade || 'TDS 임포트',
          category: MatSim.CATEGORIES[r.category] ? r.category : 'matrix',
          density: Number(r.density) || 1.2,
          cost: Number(r.cost) || 10000,
          co2: Number(r.co2) || 3.5,
          procTemp: [180, 260],
          moistureSens: 0.15,
          izod: 30,
          tags: (r.tags || 'RoHS|REACH').split('|').map((s) => s.trim()).filter(Boolean),
          props: {
            hardness: MatSim.clamp(Number(r.hardness) || 50, 0, 100),
            stiffness: MatSim.clamp(Number(r.stiffness) || 50, 0, 100),
            flexibility: MatSim.clamp(Number(r.flexibility) || 50, 0, 100),
            tensile: MatSim.clamp(Number(r.tensile) || 50, 0, 100),
            thermal: MatSim.clamp(Number(r.thermal) || 50, 0, 100)
          },
          note: 'TDS CSV 임포트 소재'
        });
        added++;
      }
      if (added > 0) {
        persistCustomMaterials();
        renderLibrary();
        runOptimization();
        showToast(`TDS CSV에서 ${added}종 소재를 추가했습니다.`);
      } else {
        showToast('가져올 수 있는 유효한 소재 행(name 열 필수)이 없습니다.');
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  const APP_VERSION = '2.2.0';
  const APP_BUILD_CODE = 20200;

  function renderVersionBadges() {
    document.querySelectorAll('[data-app-version]').forEach((el) => {
      el.textContent = `v${APP_VERSION}`;
    });
    document.querySelectorAll('[data-app-build]').forEach((el) => {
      el.textContent = `Build ${APP_BUILD_CODE}`;
    });
  }

  function compareSemver(a, b) {
    const pa = String(a || '0').split('.').map((x) => parseInt(x, 10) || 0);
    const pb = String(b || '0').split('.').map((x) => parseInt(x, 10) || 0);
    for (let i = 0; i < 3; i++) {
      if ((pa[i] || 0) !== (pb[i] || 0)) return (pa[i] || 0) - (pb[i] || 0);
    }
    return 0;
  }

  async function checkAppUpdate() {
    showToast('최신 릴리즈 확인 중...');
    try {
      const resp = await fetch('https://api.github.com/repos/knoxxr/material-simulator/releases/latest', {
        headers: { Accept: 'application/vnd.github+json' }
      });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const data = await resp.json();
      const latest = String(data.tag_name || '').replace(/^v/, '');
      if (!latest || compareSemver(latest, APP_VERSION) <= 0) {
        showToast(`현재 최신 버전 (v${APP_VERSION})을 사용 중입니다.`);
        return;
      }

      const assets = Array.isArray(data.assets) ? data.assets : [];
      const apkAsset = assets.find((a) => a && typeof a.name === 'string' && a.name.endsWith('.apk'));

      if (window.AndroidBridge && typeof window.AndroidBridge.installUpdate === 'function' && apkAsset && apkAsset.browser_download_url) {
        const ok = window.confirm(`새 버전 v${latest}이 출시되었습니다.\n기존 데이터를 유지한 채 바로 다운로드 및 업데이트할까요?`);
        if (ok) {
          window.AndroidBridge.installUpdate(apkAsset.browser_download_url, apkAsset.name);
        }
      } else {
        showToast(`새 버전 v${latest} 출시! GitHub Releases에서 다운로드하세요.`);
      }
    } catch (_) {
      showToast(`오프라인 상태이거나 확인 불가 (현재 버전: v${APP_VERSION})`);
    }
  }

  // Expose handlers to global scope for inline HTML event attributes
  Object.assign(global, {
    checkAppUpdate,
    toggleMobileProcessBar,
    toggleTheme,
    switchTab,
    updateProcessCond,
    setInputUnitMode,
    applyPreset,
    resetTargets,
    setTarget,
    setTargetReal,
    setWeight,
    toggleCategoryFilter,
    toggleComplianceFilter,
    runOptimization,
    renderPareto,
    selectParetoPoint,
    selectRecommendation,
    loadSelectedCandToMixer,
    loadRecIdxToMixer,
    updateMixWeight,
    normalizeMix,
    addMaterialToMix,
    removeMixItem,
    saveBaseline,
    clearBaseline,
    copyMixToTargets,
    exportMixJSON,
    applyAutoCompatibilizer,
    renderBOM,
    downloadBOMCSV,
    syncMCSpecDefaults,
    runSensitivityUI,
    toggleMLCalibration,
    loadSampleLabData,
    clearExperiments,
    handleAddExperiment,
    exportExperimentsCSV,
    importExperimentsCSV,
    updateDOEBeta,
    loadDOEtoMixer,
    downloadDOECSV,
    quickSaveVersion,
    saveCurrentAsVersion,
    loadVersionToMixer,
    deleteVersion,
    downloadVersionsCSV,
    printTechnicalReport,
    setLibFilter,
    renderLibrary,
    handleAddCustomMaterial,
    exportMaterialsCSV,
    importMaterialsCSV
  });

  // =========================================================================
  // INITIALIZE APP
  // =========================================================================
  function init() {
    let initTheme = 'light';
    try {
      initTheme = localStorage.getItem(STORAGE_KEYS.theme) ||
        (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    } catch (_) {}
    applyTheme(initTheme);
    renderVersionBadges();
    updateProcessSummaryText();
    loadPersisted();
    initMCPropSelect();
    renderPresets();
    setInputUnitMode('index');
    renderConstraintFilters();
    renderCustomFormSliders();
    updateMLBadge();
    switchTab('recommend');
    runOptimization();
  }

  init();
})(window);
