(function (global) {
  const MatSim = global.MatSim;
  const tr = (ko, en) => MatSim.tr(ko, en);

  const APP_VERSION = '2.7.0';
  const APP_BUILD_CODE = 20700;

  const STORAGE_KEYS = {
    theme: 'matlab_sim_theme_v2',
    userMode: 'matlab_sim_usermode_v2',
    customMats: 'matlab_sim_custom_mats_v2',
    versions: 'matlab_sim_versions_v2',
    experiments: 'matlab_sim_experiments_v2'
  };

  const state = {
    userMode: 'easy',
    activeTab: 'recommend',
    labSubtab: 'sensitivity',
    proRecTab: 'overview',
    mixLowerTab: 'curves',
    mcChartTab: 'hist',
    inputUnitMode: 'index',
    behaviorCurveTab: 'ss',
    processCond: { ...MatSim.DEFAULT_PROCESS },

    wizardActive: true,
    wizardAnswers: { useCase: 'drop', feel: 'hard_tough', priority: 'balanced' },

    targets: { ...MatSim.PRESETS[0].targets },
    weights: { ...MatSim.PRESETS[0].weights },
    activePreset: '',
    partVolumeCm3: MatSim.PRESETS[0].partVolumeCm3 || 24,
    pinnedMaterialId: '',
    maxFiberPct: 0,
    allowedCats: ['matrix', 'elastomer', 'fiber', 'additive'],
    requiredCompliance: [...(MatSim.PRESETS[0].compliance || [])],
    recommendations: [],
    trio: [],
    activeConflicts: [],
    allRefined: [],
    selectedCand: null,
    lastEvalMeta: { evalCount: 0, elapsedMs: 0 },

    mix: [
      { id: 'pa66', weight: 55 },
      { id: 'cf', weight: 25 },
      { id: 'tpu', weight: 20 }
    ],
    baseline: null,

    lastMC: null,

    experiments: [],
    doeBeta: 0.45,
    doeResults: [],

    versions: [],

    libCatFilter: 'all'
  };

  // =========================================================================
  // HELPERS: THEME, MODE, LANGUAGE, PIECE COST, QUICK MENU, STORAGE, CSV
  // =========================================================================
  function calcPieceMetrics(sim) {
    const vol = Math.max(1, Number(state.partVolumeCm3) || 24);
    const dens = (sim && sim.density) || 1.15;
    const grams = +(vol * dens).toFixed(1);
    const costEa = Math.round((grams / 1000) * ((sim && sim.cost) || 0));
    const co2G = Math.round(grams * ((sim && sim.co2) || 0));
    return { vol, grams, costEa, co2G };
  }

  function syncPartVolumeInputs() {
    ['part-vol-cm3', 'adv-part-vol', 'bom-part-vol'].forEach((id) => {
      const el = document.getElementById(id);
      if (el && Number(el.value) !== state.partVolumeCm3) {
        el.value = state.partVolumeCm3;
      }
    });
  }

  function updateProPiecePreview() {
    const el = document.getElementById('pro-piece-preview');
    if (!el) return;
    const refSim = state.selectedCand ? state.selectedCand.sim : null;
    if (!refSim) {
      el.textContent = '';
      return;
    }
    const pm = calcPieceMetrics(refSim);
    el.textContent = tr(
      `${pm.grams}g · ₩${pm.costEa.toLocaleString()}/개`,
      `${pm.grams}g · ₩${pm.costEa.toLocaleString()}/ea`
    );
  }

  function setPartVolume(val) {
    const num = MatSim.clamp(Math.round(Number(val) || 1), 1, 50000);
    state.partVolumeCm3 = num;
    syncPartVolumeInputs();
    updateProPiecePreview();
    if (state.activeTab === 'recommend') {
      if (state.allRefined.length && MatSim.selectDecisionTrio) {
        state.trio = MatSim.selectDecisionTrio(state.allRefined, state.recommendations, state.partVolumeCm3);
      }
      renderRecommendations();
    } else if (state.activeTab === 'mixer') {
      renderMixer(false);
    }
  }

  function renderPinMaterialSelect() {
    const sel = document.getElementById('opt-pin-mat');
    if (!sel) return;
    const prev = state.pinnedMaterialId || '';
    const opts = [`<option value="">${MatSim.t('opt_pin_none')}</option>`];
    for (const m of MatSim.MATERIALS) {
      opts.push(`<option value="${m.id}">[${MatSim.catBadge(m.category)}] ${MatSim.matShort(m)} — ${MatSim.matName(m)}</option>`);
    }
    sel.innerHTML = opts.join('');
    sel.value = MatSim.MATERIALS.some((m) => m.id === prev) ? prev : '';
    state.pinnedMaterialId = sel.value;
  }

  function updateProConstraints() {
    const pinEl = document.getElementById('opt-pin-mat');
    const fibEl = document.getElementById('opt-max-fiber');
    state.pinnedMaterialId = pinEl ? pinEl.value : '';
    state.maxFiberPct = fibEl ? Number(fibEl.value) || 0 : 0;
    runOptimization();
  }

  function renderWizard() {
    if (!MatSim.WIZARD_STEPS) return;
    ['useCase', 'feel', 'priority'].forEach((stepKey) => {
      const wrap = document.getElementById(`wiz-step-${stepKey}`);
      if (!wrap) return;
      const items = MatSim.WIZARD_STEPS[stepKey] || [];
      wrap.innerHTML = items.map((opt) => {
        const active = state.wizardActive && state.wizardAnswers[stepKey] === opt.id;
        const lbl = MatSim.isEn() ? opt.labelEn : opt.label;
        return `
          <button type="button" onclick="selectWizardOption('${stepKey}', '${opt.id}')"
            class="px-3 py-1.5 rounded-xl text-xs border transition-colors ${
              active
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] font-semibold'
                : 'bg-[var(--background)] text-[var(--foreground)] border-[var(--border)] hover:bg-[var(--accent)] font-medium'
            }">
            ${lbl}
          </button>
        `;
      }).join('');
    });
  }

  function selectWizardOption(stepKey, optId) {
    state.wizardActive = true;
    state.activePreset = '';
    state.wizardAnswers[stepKey] = optId;
    const prof = MatSim.computeWizardProfile(state.wizardAnswers);
    state.targets = { ...prof.targets };
    state.weights = { ...prof.weights };
    state.requiredCompliance = [...prof.compliance];
    state.partVolumeCm3 = prof.partVolumeCm3;
    state.processCond.ambientTemp = prof.ambientTemp;

    const tSlider = document.getElementById('proc-temp');
    const tVal = document.getElementById('proc-temp-val');
    if (tSlider) tSlider.value = prof.ambientTemp;
    if (tVal) tVal.textContent = `${prof.ambientTemp}°C`;
    const costCb = document.getElementById('opt-cost-priority');
    const co2Cb = document.getElementById('opt-co2-priority');
    if (costCb) costCb.checked = !!prof.costPriority;
    if (co2Cb) co2Cb.checked = !!prof.co2Priority;

    syncPartVolumeInputs();
    updateProcessSummaryText();
    renderWizard();
    renderPresets();
    renderTargetSliders();
    renderConstraintFilters();
    runOptimization();
  }

  function setProRecTab(tab) {
    state.proRecTab = ['overview', 'curves', 'pareto'].includes(tab) ? tab : 'overview';
    const isPro = state.userMode === 'pro';
    const activeTab = isPro ? state.proRecTab : 'overview';
    ['overview', 'curves', 'pareto'].forEach((k) => {
      const panel = document.getElementById(`rec-panel-${k}`);
      if (panel) panel.classList.toggle('hidden', k !== activeTab);
      const btn = document.getElementById(`pro-rec-tab-${k}`);
      if (btn) {
        btn.className = k === activeTab
          ? 'px-2.5 py-1 rounded-md font-bold bg-[var(--primary)] text-[var(--primary-foreground)] transition-colors'
          : 'px-2.5 py-1 rounded-md font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors';
      }
    });
    if (activeTab === 'pareto') renderPareto();
  }

  function setMixLowerTab(tab) {
    state.mixLowerTab = tab === 'feel' ? 'feel' : 'curves';
    const isPro = state.userMode === 'pro';
    const tabsWrap = document.getElementById('mix-lower-tabs');
    const easyTitle = document.getElementById('mix-easy-feel-title');
    const curvesPanel = document.getElementById('mix-curves-panel');
    const propsPanel = document.getElementById('mix-props-detail');
    const capEl = document.getElementById('mix-curve-caption');

    if (tabsWrap) tabsWrap.classList.toggle('hidden', !isPro);
    if (easyTitle) easyTitle.classList.toggle('hidden', isPro);

    const showCurves = isPro && state.mixLowerTab === 'curves';
    if (curvesPanel) curvesPanel.classList.toggle('hidden', !showCurves);
    if (capEl) capEl.classList.toggle('hidden', !showCurves);
    if (propsPanel) propsPanel.classList.toggle('hidden', showCurves);

    const bCurves = document.getElementById('mix-ltab-curves');
    const bFeel = document.getElementById('mix-ltab-feel');
    if (bCurves && bFeel) {
      bCurves.className = showCurves
        ? 'px-2.5 py-1 rounded-md font-bold bg-[var(--primary)] text-[var(--primary-foreground)] transition-colors'
        : 'px-2.5 py-1 rounded-md font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors';
      bFeel.className = !showCurves
        ? 'px-2.5 py-1 rounded-md font-bold bg-[var(--primary)] text-[var(--primary-foreground)] transition-colors'
        : 'px-2.5 py-1 rounded-md font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors';
    }
  }

  function setMCChartTab(tab) {
    state.mcChartTab = tab === 'tornado' ? 'tornado' : 'hist';
    const isHist = state.mcChartTab === 'hist';
    const histWrap = document.getElementById('mc-hist-wrap');
    const tornWrap = document.getElementById('mc-tornado-wrap');
    const bHist = document.getElementById('mc-tab-hist');
    const bTorn = document.getElementById('mc-tab-tornado');
    const hint = document.getElementById('mc-chart-hint');

    if (histWrap) histWrap.classList.toggle('hidden', !isHist);
    if (tornWrap) tornWrap.classList.toggle('hidden', isHist);
    if (bHist && bTorn) {
      bHist.className = isHist
        ? 'px-3 py-1 rounded-md font-bold bg-[var(--primary)] text-[var(--primary-foreground)] transition-colors'
        : 'px-3 py-1 rounded-md font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors';
      bTorn.className = !isHist
        ? 'px-3 py-1 rounded-md font-bold bg-[var(--primary)] text-[var(--primary-foreground)] transition-colors'
        : 'px-3 py-1 rounded-md font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors';
    }
    if (hint) {
      hint.textContent = MatSim.t(isHist ? 'mc_hist_sub' : 'mc_tornado_sub');
    }
  }

  function setUserMode(mode, silent = false) {
    state.userMode = mode === 'pro' ? 'pro' : 'easy';
    try { localStorage.setItem(STORAGE_KEYS.userMode, state.userMode); } catch (_) {}

    const isPro = state.userMode === 'pro';
    const easyBtn = document.getElementById('mode-btn-easy');
    const proBtn = document.getElementById('mode-btn-pro');
    if (easyBtn && proBtn) {
      easyBtn.className = !isPro
        ? 'px-2.5 py-1 rounded-md font-bold bg-[var(--primary)] text-[var(--primary-foreground)] transition-colors'
        : 'px-2.5 py-1 rounded-md font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors';
      proBtn.className = isPro
        ? 'px-2.5 py-1 rounded-md font-bold bg-[var(--primary)] text-[var(--primary-foreground)] transition-colors'
        : 'px-2.5 py-1 rounded-md font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors';
    }

    const goalHeading = document.getElementById('goal-card-heading');
    if (goalHeading) {
      goalHeading.setAttribute('data-i18n', isPro ? 'pro_goal_heading' : 'easy_goal_heading');
      goalHeading.textContent = MatSim.t(isPro ? 'pro_goal_heading' : 'easy_goal_heading');
    }

    const wizCard = document.getElementById('easy-wizard-card');
    const proBar = document.getElementById('pro-controls-bar');
    const advDrawer = document.getElementById('drawer-advanced');
    const slidersDrawer = document.getElementById('sliders-drawer');
    const slidersSummary = document.getElementById('sliders-drawer-summary');
    const unitHint = document.getElementById('target-unit-hint');
    const easyLegend = document.getElementById('easy-rec-legend');
    const proRecTabs = document.getElementById('pro-rec-tabs');
    const pinBtn = document.getElementById('btn-pin-baseline');
    const jsonBtn = document.getElementById('btn-copy-json');
    const baseInd = document.getElementById('baseline-indicator');
    const bomDrawer = document.getElementById('drawer-bom');
    const mcTolDrawer = document.getElementById('mc-tol-drawer');

    if (wizCard) wizCard.classList.toggle('hidden', isPro);
    if (proBar) proBar.classList.toggle('hidden', !isPro);
    if (advDrawer) advDrawer.classList.toggle('hidden', !isPro);
    if (slidersDrawer) slidersDrawer.open = isPro;
    if (slidersSummary) {
      slidersSummary.classList.toggle('hidden', isPro);
      slidersSummary.classList.toggle('flex', !isPro);
    }
    if (unitHint) unitHint.classList.toggle('hidden', !isPro);
    if (easyLegend) easyLegend.classList.toggle('hidden', isPro);
    if (proRecTabs) proRecTabs.classList.toggle('hidden', !isPro);
    if (pinBtn) pinBtn.classList.toggle('hidden', !isPro);
    if (jsonBtn) jsonBtn.classList.toggle('hidden', !isPro);
    if (baseInd) {
      baseInd.classList.toggle('hidden', !isPro);
      baseInd.classList.toggle('flex', isPro);
    }
    if (bomDrawer) bomDrawer.open = isPro;
    if (mcTolDrawer) mcTolDrawer.open = isPro;

    setProRecTab(state.proRecTab);
    setMixLowerTab(state.mixLowerTab);

    if (!silent) {
      setInputUnitMode(isPro ? 'real' : 'index');
      runOptimization();
      showToast(
        isPro
          ? tr('프로 모드: 원료 고정(Pin) · 실험 단위 · 거동 곡선이 활성화되었습니다.', 'Pro Mode: Resin Pinning, ASTM units & CAE curves enabled.')
          : tr('초보 모드: 심플 3단계 가이드 화면으로 전환되었습니다.', 'Easy Mode: Simplified 3-step view enabled.')
      );
    } else {
      renderTargetSliders();
      renderRecommendations();
    }

    if (state.activeTab === 'mixer') renderMixer(true);
    else if (state.activeTab === 'library') renderLibrary();
  }

  function setBehaviorCurveTab(tabId) {
    state.behaviorCurveTab = tabId === 'temp' ? 'temp' : 'ss';
    renderRecommendations();
    if (state.activeTab === 'mixer') renderMixer(false);
  }

  function renderBehaviorCurveBlock(sim) {
    const curves = MatSim.computeBehaviorCurves(sim, state.processCond);
    const isSS = state.behaviorCurveTab !== 'temp';
    const svg = isSS ? MatSim.renderStressStrainSVG(curves) : MatSim.renderTempModulusSVG(curves);
    const caption = isSS
      ? tr(`탄성계수 ${curves.E_GPa} GPa · 인장강도 ${curves.utsMPa} MPa · 파단신율 ${curves.breakPct}%`, `E ${curves.E_GPa} GPa · UTS ${curves.utsMPa} MPa · Break ${curves.breakPct}%`)
      : tr(`안전 연속 사용 ≤ ${curves.safeMaxC}°C · 열변형(HDT) ${curves.hdtC}°C`, `Safe use ≤ ${curves.safeMaxC}°C · Softening HDT ${curves.hdtC}°C`);
    return { curves, isSS, svg, caption };
  }

  function updateThemeButtonLabel() {
    const cur = document.documentElement.getAttribute('data-theme') || 'light';
    const lbl = cur === 'dark' ? tr('라이트', 'Light') : tr('다크', 'Dark');
    const btn = document.getElementById('theme-toggle');
    if (btn) btn.textContent = lbl;
  }

  function applyTheme(theme) {
    document.documentElement.setAttribute('data-theme', theme);
    updateThemeButtonLabel();
    try { localStorage.setItem(STORAGE_KEYS.theme, theme); } catch (_) {}
  }

  function toggleTheme() {
    const cur = document.documentElement.getAttribute('data-theme') || 'light';
    applyTheme(cur === 'dark' ? 'light' : 'dark');
  }

  function toggleQuickMenu(open) {
    const pop = document.getElementById('quick-menu-popover');
    if (!pop) return;
    const show = typeof open === 'boolean' ? open : pop.classList.contains('hidden');
    pop.classList.toggle('hidden', !show);
  }

  function renderTermGuide() {
    const list = document.getElementById('term-guide-list');
    if (!list || !MatSim.GLOSSARY) return;
    list.innerHTML = MatSim.GLOSSARY.map((item) => `
      <div class="p-3 rounded-xl bg-[var(--background)] border border-[var(--border)] space-y-1">
        <div class="font-bold text-[var(--primary)]">${MatSim.isEn() ? item.termEn : item.termKo}</div>
        <p class="text-[var(--foreground)] leading-relaxed">${MatSim.isEn() ? item.descEn : item.descKo}</p>
      </div>
    `).join('');
  }

  function toggleTermGuide(open) {
    const modal = document.getElementById('term-guide-modal');
    if (!modal) return;
    const show = typeof open === 'boolean' ? open : modal.classList.contains('hidden');
    if (show) renderTermGuide();
    modal.classList.toggle('hidden', !show);
  }

  function refreshAllViewsForLang() {
    MatSim.applyStaticI18n();
    updateThemeButtonLabel();
    renderVersionBadges();
    updateProcessSummaryText();
    initMCPropSelect();
    renderWizard();
    renderPresets();
    renderPinMaterialSelect();
    setInputUnitMode(state.inputUnitMode);
    renderConstraintFilters();
    renderCustomFormSliders();
    renderTermGuide();
    setMCChartTab(state.mcChartTab);
    setUserMode(state.userMode, true);
    runOptimization();
    if (state.activeTab === 'mixer') renderMixer(true);
    else if (state.activeTab === 'lab') {
      if (state.labSubtab === 'sensitivity') runSensitivityUI();
      else if (state.labSubtab === 'mldoe') renderMLDOE();
      else if (state.labSubtab === 'versions') renderVersions();
    } else if (state.activeTab === 'library') renderLibrary();
  }

  function setAppLang(lang) {
    MatSim.setLang(lang);
    refreshAllViewsForLang();
  }

  function toggleLang() {
    setAppLang(MatSim.lang === 'ko' ? 'en' : 'ko');
    showToast(tr('한국어로 전환되었습니다.', 'Switched to English.'));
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
    showToast(tr(`${filename} 파일이 저장되었습니다.`, `Saved ${filename}.`));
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
      const savedMode = localStorage.getItem(STORAGE_KEYS.userMode);
      if (savedMode === 'pro' || savedMode === 'easy') {
        state.userMode = savedMode;
      }
      const cm = JSON.parse(localStorage.getItem(STORAGE_KEYS.customMats) || '[]');
      if (Array.isArray(cm)) {
        for (const m of cm) {
          if (m && m.id && m.name && !MatSim.MATERIALS.some((x) => x.id === m.id)) {
            MatSim.MATERIALS.push({
              kTherm: 0.20,
              shrinkPct: 0.70,
              flowScore: 72,
              dryTemp: 0,
              dryHours: 0,
              crystalline: false,
              ...m
            });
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
    return items
      .map((it) => {
        const mat = it.mat || MatSim.getMaterialById(it.id);
        const lbl = mat ? MatSim.matShort(mat) : it.id;
        return `${lbl} ${Math.round(it.weight <= 1 ? it.weight * 100 : it.weight)}%`;
      })
      .join(' + ');
  }

  // =========================================================================
  // GLOBAL PROCESS & TAB NAVIGATION
  // =========================================================================
  function updateProcessSummaryText() {
    const el = document.getElementById('proc-summary-text');
    if (!el) return;
    const pShort = MatSim.isEn()
      ? ({ injection: 'Injection', extrusion: 'Extrusion', compression: 'Compress', fdm: '3D Print' }[state.processCond.processType] || 'Injection')
      : ({ injection: '사출', extrusion: '압출', compression: '압축', fdm: '3D프린팅' }[state.processCond.processType] || '사출');
    const oShort = { '3d': '3D', '2d': '2D', '1d': '1D UD' }[state.processCond.orientation] || '3D';
    const fShort = state.processCond.fiberLength === 'lft' ? ' · LFT' : state.processCond.fiberLength === 'continuous' ? ' · Cont.' : '';
    el.textContent = `${pShort} · ${oShort}${fShort} · ${state.processCond.ambientTemp}°C · ${state.processCond.humidity}%`;
  }

  function toggleMobileProcessBar() {
    const body = document.getElementById('proc-controls-body');
    const chev = document.getElementById('proc-toggle-chevron');
    if (!body) return;
    const isHidden = body.classList.contains('hidden');
    body.classList.toggle('hidden', !isHidden);
    body.classList.toggle('flex', isHidden);
    if (chev) chev.textContent = isHidden ? tr('접기 ▴', 'Hide ▴') : tr('설정 ▾', 'Edit ▾');
  }

  function updateProcessCond() {
    const fibEl = document.getElementById('proc-fiber-len');
    state.processCond = {
      processType: document.getElementById('proc-type').value,
      orientation: document.getElementById('proc-ori').value,
      fiberLength: fibEl ? fibEl.value : (state.processCond.fiberLength || 'short'),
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
    else if (state.activeTab === 'lab') {
      if (state.labSubtab === 'sensitivity') runSensitivityUI();
      else if (state.labSubtab === 'mldoe') renderMLDOE();
    }
  }

  function switchLabSubtab(sub) {
    state.labSubtab = sub;
    const subs = ['sensitivity', 'mldoe', 'versions'];
    subs.forEach((s) => {
      const panel = document.getElementById(`view-${s}`);
      if (panel) panel.classList.toggle('hidden', s !== sub);
      const btn = document.getElementById(`subtab-${s}`);
      if (btn) {
        btn.className =
          s === sub
            ? 'px-3 py-2 sm:py-1.5 rounded-lg font-bold bg-[var(--primary)] text-[var(--primary-foreground)] transition-colors'
            : 'px-3 py-2 sm:py-1.5 rounded-lg font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors';
      }
    });
    if (sub === 'sensitivity') {
      syncMCSpecDefaults();
      runSensitivityUI();
    } else if (sub === 'mldoe') {
      renderMLDOE();
    } else if (sub === 'versions') {
      renderVersions();
    }
  }

  function switchTab(tab) {
    // Support legacy direct calls ('sensitivity', 'mldoe', 'versions') cleanly inside Workspace 3 ('lab')
    let targetMain = tab;
    let targetSub = null;
    if (tab === 'sensitivity' || tab === 'mldoe' || tab === 'versions') {
      targetMain = 'lab';
      targetSub = tab;
    }

    const prevTab = state.activeTab;
    state.activeTab = targetMain;
    const mainTabs = ['recommend', 'mixer', 'lab', 'library'];
    mainTabs.forEach((t) => {
      const view = document.getElementById(`view-${t}`);
      if (view) view.classList.toggle('hidden', t !== targetMain);
      const btn = document.getElementById(`tab-${t}`);
      if (btn) {
        btn.className =
          t === targetMain
            ? 'tab-btn px-3.5 py-1.5 rounded-lg text-xs font-bold bg-[var(--primary)] text-[var(--primary-foreground)] transition-colors'
            : 'tab-btn px-3.5 py-1.5 rounded-lg text-xs font-semibold text-[var(--muted-foreground)] hover:text-[var(--foreground)] transition-colors';
      }
      const mBtn = document.getElementById(`mnav-${t}`);
      if (mBtn) {
        mBtn.className =
          t === targetMain
            ? 'mnav-btn flex flex-col items-center justify-center py-1.5 rounded-xl transition-colors bg-[var(--secondary)] text-[var(--primary)] font-bold'
            : 'mnav-btn flex flex-col items-center justify-center py-1.5 rounded-xl transition-colors text-[var(--muted-foreground)]';
      }
    });

    const mlb = document.getElementById('mobile-live-bar');
    if (mlb) mlb.classList.toggle('hidden', targetMain !== 'recommend');

    if (targetMain === 'mixer') renderMixer(true);
    else if (targetMain === 'lab') switchLabSubtab(targetSub || state.labSubtab || 'sensitivity');
    else if (targetMain === 'library') renderLibrary();

    if (prevTab !== targetMain && window.innerWidth < 768) {
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }

  function scrollToSelectedRecipe() {
    const el = document.getElementById('easy-trio-section') || document.getElementById('rec-selected-anchor');
    if (el) el.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  // =========================================================================
  // WORKSPACE 1: FIND BLEND & PARETO FRONTIER
  // =========================================================================
  function setInputUnitMode(mode) {
    state.inputUnitMode = mode;
    const idxBtn = document.getElementById('unit-mode-index');
    const realBtn = document.getElementById('unit-mode-real');
    if (idxBtn) {
      idxBtn.className = `py-1 rounded-md font-semibold transition-colors ${mode === 'index' ? 'bg-[var(--primary)] text-[var(--primary-foreground)]' : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'}`;
    }
    if (realBtn) {
      realBtn.className = `py-1 rounded-md font-semibold transition-colors ${mode === 'real' ? 'bg-[var(--primary)] text-[var(--primary-foreground)]' : 'text-[var(--muted-foreground)] hover:text-[var(--foreground)]'}`;
    }
    const hint = document.getElementById('target-unit-hint');
    if (hint) {
      hint.textContent =
        mode === 'index'
          ? tr('중요도 배지를 눌러 항목별 가중치를 조절할 수 있습니다', 'Tap priority pill to adjust optimization weight')
          : tr('실험실 단위(Shore, GPa, MPa, °C)를 직접 입력하세요', 'Enter ASTM/ISO lab units directly');
    }
    renderTargetSliders();
  }

  function renderPresets() {
    const sel = document.getElementById('preset-select');
    if (!sel) return;
    const opts = [`<option value="">${MatSim.t('preset_select_placeholder')}</option>`];
    for (const pr of MatSim.PRESETS) {
      const selected = state.activePreset === pr.id ? ' selected' : '';
      opts.push(`<option value="${pr.id}"${selected}>${MatSim.presetName(pr)}</option>`);
    }
    sel.innerHTML = opts.join('');
    sel.value = state.activePreset || '';
  }

  function cycleWeight(propId) {
    const cur = state.weights[propId] || 0;
    const next = (cur + 1) % 4;
    setWeight(propId, next);
  }

  function renderTargetSliders() {
    const wrap = document.getElementById('target-sliders');
    if (!wrap) return;
    const isPro = state.userMode === 'pro';
    const prioMeta = MatSim.isEn()
      ? [
          { lbl: 'Off', cls: 'bg-[var(--background)] text-[var(--muted-foreground)] border-[var(--border)]' },
          { lbl: 'Norm', cls: 'bg-[var(--background)] text-[var(--foreground)] border-[var(--border)]' },
          { lbl: 'High', cls: 'bg-[var(--secondary)] text-[var(--secondary-foreground)] border-[var(--primary)]/30 font-semibold' },
          { lbl: 'Must', cls: 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] font-bold' }
        ]
      : [
          { lbl: '제외', cls: 'bg-[var(--background)] text-[var(--muted-foreground)] border-[var(--border)]' },
          { lbl: '보통', cls: 'bg-[var(--background)] text-[var(--foreground)] border-[var(--border)]' },
          { lbl: '중요', cls: 'bg-[var(--secondary)] text-[var(--secondary-foreground)] border-[var(--primary)]/30 font-semibold' },
          { lbl: '필수', cls: 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] font-bold' }
        ];

    wrap.innerHTML = MatSim.PROPS.map((p) => {
      const val = state.targets[p.id];
      const w = state.weights[p.id];
      const pm = prioMeta[w] || prioMeta[1];
      const realVal = p.toRealNum(val);
      const disabledClass = isPro && w === 0 ? 'opacity-45' : '';
      const bench = MatSim.realWorldExample(p.id, val);

      if (!isPro) {
        return `
          <div class="space-y-1">
            <div class="flex items-center justify-between gap-2 text-xs">
              <span class="font-semibold">${MatSim.propLabel(p)}</span>
              <span id="tgt-val-${p.id}" class="font-mono font-semibold text-[var(--muted-foreground)]">${val}</span>
            </div>
            <input id="tgt-range-${p.id}" type="range" min="0" max="100" step="1" value="${val}"
              oninput="setTarget('${p.id}', this.value)"
              class="w-full rounded-lg cursor-pointer" />
            <div id="tgt-bench-${p.id}" class="inline-flex items-center gap-1 max-w-full text-[11px] text-[var(--primary)] font-medium">
              <span class="shrink-0 opacity-75">≈</span>
              <span class="truncate">${bench}</span>
            </div>
          </div>
        `;
      }

      return `
        <div class="space-y-1 ${disabledClass} transition-opacity">
          <div class="flex items-center justify-between gap-2">
            <div class="flex items-center gap-1.5 min-w-0">
              <span class="text-xs font-semibold shrink-0">${MatSim.propLabel(p)}</span>
              <span id="tgt-real-${p.id}" class="text-[11px] text-[var(--muted-foreground)] font-mono truncate">${p.formatReal(val)}</span>
            </div>
            <div class="flex items-center gap-1.5 shrink-0">
              <button type="button" onclick="cycleWeight('${p.id}')" title="${tr('탭해서 중요도 변경', 'Tap to cycle priority')}"
                class="px-2 py-0.5 rounded-md text-[11px] border transition-colors ${pm.cls}">
                ${pm.lbl}
              </button>
              ${
                state.inputUnitMode === 'real'
                  ? `<input id="tgt-real-in-${p.id}" type="number" step="${p.realStep}" min="${p.realMin}" max="${p.realMax}" value="${realVal}"
                      onchange="setTargetReal('${p.id}', this.value)"
                      class="w-16 text-xs font-mono text-right px-1.5 py-0.5 rounded-md bg-[var(--background)] border border-[var(--border)]" />`
                  : `<span id="tgt-val-${p.id}" class="text-xs font-mono font-semibold text-[var(--foreground)] min-w-[1.8rem] text-right">${val}</span>`
              }
            </div>
          </div>
          <input id="tgt-range-${p.id}" type="range" min="0" max="100" step="1" value="${val}"
            oninput="setTarget('${p.id}', this.value)"
            class="w-full rounded-lg cursor-pointer" />
          <div id="tgt-bench-${p.id}" class="inline-flex items-center gap-1 max-w-full text-[11px] text-[var(--muted-foreground)]">
            <span class="shrink-0 opacity-75">≈</span>
            <span class="truncate">${bench}</span>
          </div>
        </div>
      `;
    }).join('');
  }

  function renderConstraintFilters() {
    document.getElementById('opt-cat-filters').innerHTML = Object.keys(MatSim.CATEGORIES)
      .map((key) => {
        const checked = state.allowedCats.includes(key);
        return `
          <button type="button" onclick="toggleCategoryFilter('${key}')"
            class="px-2.5 py-1 rounded-lg text-xs border transition-colors ${
              checked
                ? 'bg-[var(--secondary)] text-[var(--secondary-foreground)] border-[var(--primary)] font-semibold'
                : 'bg-[var(--background)] text-[var(--muted-foreground)] border-[var(--border)]'
            }">
            ${checked ? '✓ ' : ''}${MatSim.catLabel(key)}
          </button>
        `;
      })
      .join('');

    document.getElementById('opt-compliance-filters').innerHTML = Object.entries(MatSim.COMPLIANCE_TAGS)
      .map(([tag, info]) => {
        const checked = state.requiredCompliance.includes(tag);
        return `
          <button type="button" onclick="toggleComplianceFilter('${tag}')" title="${tr(info.desc, info.descEn)}"
            class="px-2.5 py-1 rounded-lg text-xs border transition-colors ${
              checked
                ? 'bg-[var(--primary)] text-[var(--primary-foreground)] border-[var(--primary)] font-semibold'
                : 'bg-[var(--background)] text-[var(--muted-foreground)] border-[var(--border)]'
            }">
            ${checked ? '✓ ' : ''}${MatSim.compLabel(tag)}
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

  function renderConflictCoach(opts) {
    const box = document.getElementById('conflict-coach-box');
    if (!box || !MatSim.detectTargetConflicts) return;
    state.activeConflicts = MatSim.detectTargetConflicts(state.targets, state.weights, opts);
    if (!state.activeConflicts.length) {
      box.classList.add('hidden');
      box.innerHTML = '';
      return;
    }
    box.classList.remove('hidden');
    box.innerHTML = state.activeConflicts.map((c, cIdx) => `
      <div class="p-3 rounded-xl bg-[var(--background)] border border-[var(--warning)]/60 space-y-2 text-xs">
        <div class="flex items-start gap-2">
          <span class="px-1.5 py-0.5 rounded bg-[var(--secondary)] text-[var(--warning)] font-bold shrink-0">TIP</span>
          <div class="space-y-0.5 min-w-0">
            <div class="font-bold text-[var(--foreground)]">${c.title}</div>
            <p class="text-[var(--muted-foreground)] leading-relaxed">${c.desc}</p>
          </div>
        </div>
        <div class="flex flex-wrap gap-1.5">
          ${c.fixes.map((f, fIdx) => `
            <button type="button" onclick="applyConflictFix(${cIdx}, ${fIdx})"
              class="px-2.5 py-1.5 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] font-semibold hover:opacity-90 transition-opacity">
              ✦ ${f.label}
            </button>
          `).join('')}
        </div>
      </div>
    `).join('');
  }

  function applyConflictFix(cIdx, fIdx) {
    const c = state.activeConflicts[cIdx];
    const fix = c && c.fixes && c.fixes[fIdx];
    if (!fix || !fix.patch) return;
    const patch = fix.patch;
    state.activePreset = '';
    state.wizardActive = false;
    if (patch.targets) {
      Object.assign(state.targets, patch.targets);
    }
    if (patch.weights) {
      Object.assign(state.weights, patch.weights);
    }
    if (patch.maxCost !== undefined) {
      const el = document.getElementById('opt-max-cost');
      if (el) el.value = String(patch.maxCost);
    }
    if (patch.removeCompliance) {
      state.requiredCompliance = state.requiredCompliance.filter((t) => t !== patch.removeCompliance);
    }
    if (patch.co2Priority !== undefined) {
      const el = document.getElementById('opt-co2-priority');
      if (el) el.checked = !!patch.co2Priority;
    }
    renderWizard();
    renderPresets();
    renderTargetSliders();
    renderConstraintFilters();
    runOptimization();
    showToast(tr('권장 물성·제약 균형이 자동 적용되었습니다.', 'Applied smart target & constraint fix.'));
  }

  function runOptimization(showNotify = false) {
    const isPro = state.userMode === 'pro';
    const opts = {
      maxMaterials: Number(document.getElementById('opt-max-mats').value) || 3,
      maxCost: Number(document.getElementById('opt-max-cost').value) || 0,
      maxCo2: Number(document.getElementById('opt-max-co2').value) || 0,
      pinnedMaterialId: isPro ? state.pinnedMaterialId : '',
      maxFiberPct: isPro ? state.maxFiberPct : 0,
      partVolumeCm3: state.partVolumeCm3,
      requiredCompliance: state.requiredCompliance,
      strictFeasible: document.getElementById('opt-feasible').checked,
      costPriority: document.getElementById('opt-cost-priority').checked,
      co2Priority: document.getElementById('opt-co2-priority').checked,
      allowedCats: state.allowedCats,
      processCond: state.processCond
    };
    renderConflictCoach(opts);
    const out = MatSim.recommendFormulations(state.targets, state.weights, opts);
    state.recommendations = out.results;
    state.trio = out.trio || [];
    state.allRefined = out.allRefined;
    state.selectedCand = out.results[0] || null;
    state.lastEvalMeta = { evalCount: out.evalCount, elapsedMs: out.elapsedMs };
    updateProPiecePreview();
    renderRecommendations();
    renderPareto();
    if (showNotify) {
      showToast(tr(`최적 배합 탐색 완료 (${out.elapsedMs}ms)`, `Optimization complete (${out.elapsedMs}ms)`));
    }
  }

  function renderPareto() {
    const wrap = document.getElementById('pareto-chart-wrap');
    const selEl = document.getElementById('pareto-mode');
    if (!wrap || !selEl) return;
    const modeId = selEl.value || 'match_cost';
    const pareto = MatSim.computeParetoFront(state.allRefined, modeId);
    const selKey = state.selectedCand ? state.selectedCand.key : '';
    wrap.innerHTML = MatSim.renderParetoSVG(pareto, selKey);
  }

  function selectParetoPoint(idx) {
    const cand = state.allRefined[idx];
    if (!cand) return;
    state.selectedCand = { ...cand, tag: cand.tag || tr('파레토 픽', 'Pareto Pick') };
    renderRecommendations();
    renderPareto();
  }

  function selectTrioCard(idx) {
    const item = state.trio[idx];
    if (!item || !item.cand) return;
    state.selectedCand = { ...item.cand, tag: item.roleTitle };
    renderRecommendations();
    renderPareto();
  }

  function renderDecisionTrio() {
    const grid = document.getElementById('easy-trio-grid');
    const badge = document.getElementById('easy-eval-badge');
    if (badge) {
      badge.textContent = tr(
        `${state.lastEvalMeta.evalCount.toLocaleString()}개 검토 · ${state.lastEvalMeta.elapsedMs}ms`,
        `${state.lastEvalMeta.evalCount.toLocaleString()} checked · ${state.lastEvalMeta.elapsedMs}ms`
      );
    }
    if (!grid) return;
    if (!state.trio || !state.trio.length) {
      grid.innerHTML = '';
      return;
    }
    grid.innerHTML = state.trio.map((tItem, idx) => {
      const c = tItem.cand;
      const cSim = c.sim;
      const isSel = state.selectedCand && state.selectedCand.key === c.key;
      const pm = calcPieceMetrics(cSim);
      const pillCls = tItem.roleId === 'best'
        ? 'bg-[var(--primary)] text-[var(--primary-foreground)]'
        : 'bg-[var(--secondary)] text-[var(--secondary-foreground)]';
      return `
        <button type="button" onclick="selectTrioCard(${idx})"
          class="text-left rounded-2xl p-3.5 border transition-all flex flex-col justify-between gap-2.5 ${
            isSel
              ? 'bg-[var(--card)] border-[var(--primary)] ring-1 ring-[var(--primary)] shadow-xs'
              : 'bg-[var(--card)] border-[var(--border)] hover:border-[var(--muted-foreground)]'
          }">
          <div class="space-y-2 w-full">
            <div class="flex items-center justify-between gap-1.5">
              <span class="px-2 py-0.5 rounded-md text-[11px] font-bold ${pillCls} truncate">${tItem.roleTitle}</span>
              <span class="font-mono text-xs font-bold text-[var(--primary)] shrink-0">${c.matchScore.toFixed(1)}%</span>
            </div>
            <div class="text-xs font-bold text-[var(--foreground)] leading-snug truncate">${formatCompShort(cSim.items)}</div>
            <div class="h-1.5 w-full rounded-full overflow-hidden flex bg-[var(--background)]">${MatSim.renderStackedBar(cSim.items)}</div>
          </div>
          <div class="flex items-center justify-between gap-1 w-full text-[11px] font-mono text-[var(--muted-foreground)]">
            <span class="font-bold text-[var(--foreground)]">₩${pm.costEa.toLocaleString()}/${tr('개', 'ea')}</span>
            <span>${pm.grams}g</span>
          </div>
        </button>
      `;
    }).join('');
  }

  function formatWarpageLabel(risk) {
    if (risk === 'high') return { txt: tr('휨 주의', 'High Warp'), cls: 'text-[var(--error)]' };
    if (risk === 'medium') return { txt: tr('보통', 'Med Warp'), cls: 'text-[var(--warning)]' };
    return { txt: tr('안정', 'Low Warp'), cls: 'text-[var(--success)]' };
  }

  function renderRecommendations() {
    const listEl = document.getElementById('rec-cards-list');
    const radarEl = document.getElementById('rec-radar-container');
    const summaryEl = document.getElementById('rec-selected-summary');
    const curvesEl = document.getElementById('rec-curves-content');
    const titleEl = document.getElementById('rec-selected-title');
    const openMixerLbl = document.getElementById('btn-open-mixer-lbl');
    const evalBadge = document.getElementById('opt-eval-badge');
    const isPro = state.userMode === 'pro';

    if (evalBadge) {
      evalBadge.textContent = tr(
        `${state.lastEvalMeta.evalCount.toLocaleString()}개 · ${state.lastEvalMeta.elapsedMs}ms`,
        `${state.lastEvalMeta.evalCount.toLocaleString()} evals · ${state.lastEvalMeta.elapsedMs}ms`
      );
    }
    if (openMixerLbl) {
      openMixerLbl.textContent = tr('배합실에서 비율 조정 · 원가표 보기 →', 'Customize in Mix Lab & Cost Sheet →');
    }

    renderDecisionTrio();

    if (!state.selectedCand) {
      if (titleEl) titleEl.textContent = MatSim.t('selected_heading');
      radarEl.innerHTML = MatSim.renderRadarSVG({ hardness: 0, stiffness: 0, flexibility: 0, tensile: 0, thermal: 0, lightweight: 0 }, state.targets);
      summaryEl.innerHTML = `<p class="text-xs text-[var(--warning)]">${tr('조건에 맞는 조합이 없습니다. 제약 조건을 완화해 보세요.', 'No blends match all constraints. Try relaxing filters.')}</p>`;
      if (curvesEl) curvesEl.innerHTML = '';
      if (listEl) listEl.innerHTML = '';
      return;
    }

    const sel = state.selectedCand;
    const sim = sel.sim;
    const pm = calcPieceMetrics(sim);
    const warp = formatWarpageLabel(sim.warpageRisk);
    const curveData = renderBehaviorCurveBlock(sim);

    if (titleEl) {
      titleEl.textContent = `${formatCompShort(sim.items)} · ${sel.matchScore.toFixed(1)}%`;
    }

    radarEl.innerHTML = MatSim.renderRadarSVG(sim.props, state.targets, sim.uncertainty, tr('추천 예측', 'Predicted'));

    const badges = sim.items.map((it, idx) => {
      const wtPct = Math.round(it.weight * 100);
      const volPct = Math.round((it.volFrac || it.weight) * 100);
      const ratioTxt = isPro ? `${wtPct}wt% · ${volPct}vol%` : `${wtPct}%`;
      return `
        <span class="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg bg-[var(--background)] text-xs">
          <span class="w-2 h-2 rounded-full shrink-0" style="background:${MatSim.CHART_COLORS[idx % MatSim.CHART_COLORS.length]}"></span>
          <span class="font-semibold">${MatSim.matShort(it.mat)}</span>
          <span class="font-mono text-[var(--muted-foreground)]">${ratioTxt}</span>
        </span>
      `;
    }).join('');

    const compBadges = Object.entries(sim.compliance)
      .filter(([, ok]) => ok)
      .map(([tag]) => `<span class="px-2 py-0.5 rounded-md bg-[var(--secondary)] text-[var(--secondary-foreground)] text-[11px] font-semibold">✓ ${tag}</span>`)
      .join('');

    const readinessColor = sim.readinessScore >= 85
      ? 'text-[var(--success)]'
      : sim.readinessScore >= 65 ? 'text-[var(--primary)]' : 'text-[var(--warning)]';

    // Update Mobile Floating Live-Match Bar
    const mlbScore = document.getElementById('mlb-score');
    const mlbBlend = document.getElementById('mlb-blend');
    const mlbMeta = document.getElementById('mlb-meta');
    if (mlbScore) mlbScore.textContent = `${sel.matchScore.toFixed(1)}%`;
    if (mlbBlend) mlbBlend.textContent = formatCompShort(sim.items);
    if (mlbMeta) {
      mlbMeta.textContent = `₩${pm.costEa.toLocaleString()}/${tr('개', 'ea')} (${pm.grams}g) · ${tr('준비', 'Ready')} ${sim.readinessScore}/100`;
    }

    if (!isPro) {
      // ULTRA-CLEAN EASY MODE SUMMARY: Zero nested cards, pure typography + hairlines
      summaryEl.innerHTML = `
        <div class="flex flex-wrap gap-1.5">${badges}</div>
        <div class="space-y-1.5 text-xs pt-0.5">
          <div class="text-[11px] font-bold uppercase tracking-wider text-[var(--muted-foreground)]">${tr('현실 체감 수준', 'Real-World Feel')}</div>
          <div class="space-y-1 text-[var(--foreground)]">
            <div><span class="text-[var(--muted-foreground)]">${tr('단단함', 'Hardness')}:</span> <strong>${MatSim.realWorldExample('hardness', sim.props.hardness)}</strong></div>
            <div><span class="text-[var(--muted-foreground)]">${tr('뻣뻣함', 'Stiffness')}:</span> <strong>${MatSim.realWorldExample('stiffness', sim.props.stiffness)}</strong></div>
            <div><span class="text-[var(--muted-foreground)]">${tr('내충격', 'Impact')}:</span> <strong>${MatSim.izodExample(sim.izod)}</strong></div>
          </div>
        </div>
        <div class="grid grid-cols-3 divide-x divide-[var(--card-border)] py-2.5 border-y border-[var(--card-border)] text-xs">
          <div class="pr-2">
            <span class="text-[11px] text-[var(--muted-foreground)] block">${tr('부품 1개', 'Per Part')}</span>
            <strong class="font-mono text-sm text-[var(--foreground)]">₩${pm.costEa.toLocaleString()}</strong>
            <span class="text-[11px] font-mono text-[var(--muted-foreground)] block">${pm.grams}g</span>
          </div>
          <div class="px-3">
            <span class="text-[11px] text-[var(--muted-foreground)] block">${tr('원료 단가', 'Resin Cost')}</span>
            <strong class="font-mono text-sm text-[var(--foreground)]">₩${Math.round(sim.cost).toLocaleString()}</strong>
            <span class="text-[11px] text-[var(--muted-foreground)] block">/ kg</span>
          </div>
          <div class="pl-3">
            <span class="text-[11px] text-[var(--muted-foreground)] block">${tr('양산 준비도', 'Readiness')}</span>
            <strong class="font-mono text-sm ${readinessColor}">${sim.readinessScore}/100</strong>
            <span class="text-[11px] text-[var(--muted-foreground)] block">${sim.procWindow[0]}~${sim.procWindow[1]}°C</span>
          </div>
        </div>
        ${compBadges ? `<div class="flex flex-wrap gap-1.5">${compBadges}</div>` : ''}
      `;
    } else {
      // CLEAN PRO ENGINEERING SUMMARY: Hairline 2x2 metrics + compact ASTM delta rows
      const propRows = MatSim.PROPS.map((p) => {
        const active = (state.weights[p.id] || 0) > 0;
        const pred = sim.props[p.id];
        const tgt = state.targets[p.id];
        const delta = +(pred - tgt).toFixed(1);
        const absD = Math.abs(delta);
        const deltaColor = !active
          ? 'text-[var(--muted-foreground)]'
          : absD <= 6 ? 'text-[var(--success)]' : absD <= 14 ? 'text-[var(--warning)]' : 'text-[var(--error)]';
        return `
          <div class="flex items-center justify-between text-[11px] py-1 ${active ? '' : 'opacity-50'}">
            <span class="font-medium text-[var(--muted-foreground)]">${MatSim.propLabel(p)}</span>
            <div class="flex items-center gap-1.5 font-mono">
              <span class="text-[var(--muted-foreground)]">${p.formatReal(tgt)}</span>
              <span>→</span>
              <span class="font-semibold text-[var(--foreground)]">${p.formatReal(pred, sim)}</span>
              <span class="w-9 text-right ${deltaColor}">${delta >= 0 ? '+' : ''}${delta}</span>
            </div>
          </div>
        `;
      }).join('');

      summaryEl.innerHTML = `
        <div class="flex flex-wrap gap-1.5">${badges}</div>
        <div class="grid grid-cols-2 gap-x-4 gap-y-2.5 py-2.5 border-y border-[var(--card-border)] text-xs">
          <div>
            <span class="text-[11px] text-[var(--muted-foreground)] block">${tr(`부품 단가 (${pm.vol}cm³)`, `Piece (${pm.vol}cm³)`)}</span>
            <strong class="font-mono text-[var(--foreground)]">₩${pm.costEa.toLocaleString()}/${tr('개', 'ea')} · ${pm.grams}g</strong>
          </div>
          <div>
            <span class="text-[11px] text-[var(--muted-foreground)] block">${tr('원료 단가 · 탄소', 'Bulk · Carbon')}</span>
            <strong class="font-mono text-[var(--foreground)]">₩${Math.round(sim.cost).toLocaleString()}/kg · ${sim.co2} CO₂</strong>
          </div>
          <div>
            <span class="text-[11px] text-[var(--muted-foreground)] block">${tr('사전 건조 · 성형온도', 'Pre-Drying · Melt')}</span>
            <strong class="font-mono text-[var(--foreground)]">${sim.drying.text} · ${sim.procWindow[0]}~${sim.procWindow[1]}°C</strong>
          </div>
          <div>
            <span class="text-[11px] text-[var(--muted-foreground)] block">${tr('수축률 (MD/TD) · 휨', 'Shrink (MD/TD) · Warp')}</span>
            <strong class="font-mono"><span class="text-[var(--foreground)]">${sim.shrinkMD}/${sim.shrinkTD}%</span> <span class="${warp.cls}">· ${warp.txt}</span></strong>
          </div>
        </div>
        <div class="divide-y divide-[var(--card-border)]">${propRows}</div>
        ${compBadges ? `<div class="flex flex-wrap gap-1.5">${compBadges}</div>` : ''}
        ${sim.warnings.length ? `<div class="text-[11px] text-[var(--warning)] space-y-0.5">${sim.warnings.map((w) => `<div>⚠ ${w}</div>`).join('')}</div>` : ''}
      `;
    }

    if (curvesEl) {
      curvesEl.innerHTML = `
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div class="inline-flex rounded-lg border border-[var(--border)] bg-[var(--background)] p-0.5 text-xs">
            <button type="button" onclick="setBehaviorCurveTab('ss')"
              class="px-2.5 py-1 rounded-md ${curveData.isSS ? 'bg-[var(--primary)] text-[var(--primary-foreground)] font-bold' : 'text-[var(--muted-foreground)] font-semibold'}">${MatSim.t('curve_ss_tab')}</button>
            <button type="button" onclick="setBehaviorCurveTab('temp')"
              class="px-2.5 py-1 rounded-md ${!curveData.isSS ? 'bg-[var(--primary)] text-[var(--primary-foreground)] font-bold' : 'text-[var(--muted-foreground)] font-semibold'}">${MatSim.t('curve_temp_tab')}</button>
          </div>
          <span class="text-[11px] font-mono text-[var(--muted-foreground)]">${curveData.caption}</span>
        </div>
        ${curveData.svg}
      `;
    }

    if (listEl) {
      listEl.innerHTML = state.recommendations.map((rec, idx) => {
        const isSel = state.selectedCand && rec.key === state.selectedCand.key;
        const rSim = rec.sim;
        const rPm = calcPieceMetrics(rSim);
        const compTxt = rSim.items.map((it) => `${MatSim.matShort(it.mat)} ${Math.round(it.weight * 100)}wt% (${Math.round((it.volFrac || it.weight) * 100)}vol%)`).join(' + ');
        return `
          <button type="button" onclick="selectRecommendation(${idx})"
            class="w-full text-left rounded-xl px-3 py-2 border transition-colors flex items-center justify-between gap-2 text-xs ${
              isSel ? 'bg-[var(--secondary)]/60 border-[var(--primary)] font-semibold' : 'bg-[var(--background)] border-[var(--card-border)] hover:border-[var(--border)]'
            }">
            <span class="truncate"><strong class="font-mono text-[var(--primary)] mr-1.5">#${idx + 1}</strong>${compTxt}</span>
            <span class="font-mono shrink-0">₩${rPm.costEa.toLocaleString()}/${tr('개', 'ea')} · <strong>${rec.matchScore.toFixed(1)}%</strong></span>
          </button>
        `;
      }).join('');
    }
  }

  function applyPreset(presetId) {
    const pr = MatSim.PRESETS.find((p) => p.id === presetId);
    if (!pr) return;
    state.activePreset = pr.id;
    state.wizardActive = false;
    state.targets = { ...pr.targets };
    state.weights = { ...pr.weights };
    state.requiredCompliance = [...(pr.compliance || [])];
    if (pr.partVolumeCm3) {
      state.partVolumeCm3 = pr.partVolumeCm3;
      syncPartVolumeInputs();
    }
    renderWizard();
    renderPresets();
    renderTargetSliders();
    renderConstraintFilters();
    runOptimization();
  }

  function resetTargets() {
    state.activePreset = '';
    state.wizardActive = true;
    state.wizardAnswers = { useCase: 'drop', feel: 'hard_tough', priority: 'balanced' };
    const prof = MatSim.computeWizardProfile(state.wizardAnswers);
    state.targets = { ...prof.targets };
    state.weights = { ...prof.weights };
    state.requiredCompliance = [...prof.compliance];
    renderWizard();
    renderPresets();
    renderTargetSliders();
    renderConstraintFilters();
    runOptimization();
  }

  function updateTargetBenchBadge(propId, score) {
    const benchEl = document.getElementById(`tgt-bench-${propId}`);
    if (benchEl) {
      benchEl.innerHTML = `<span class="shrink-0 opacity-75">≈</span><span class="truncate">${MatSim.realWorldExample(propId, score)}</span>`;
    }
  }

  function setTarget(propId, val) {
    const numVal = Number(val);
    if (state.activePreset || state.wizardActive) {
      state.activePreset = '';
      state.wizardActive = false;
      renderWizard();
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
    updateTargetBenchBadge(propId, numVal);
    scheduleOptimization();
  }

  function setTargetReal(propId, realVal) {
    const p = MatSim.PROPS.find((x) => x.id === propId);
    if (!p) return;
    const score = p.fromRealNum(realVal);
    state.targets[propId] = score;
    state.activePreset = '';
    state.wizardActive = false;
    const rng = document.getElementById(`tgt-range-${propId}`);
    if (rng) rng.value = score;
    const realEl = document.getElementById(`tgt-real-${propId}`);
    if (realEl) realEl.textContent = p.formatReal(score);
    updateTargetBenchBadge(propId, score);
    renderWizard();
    renderPresets();
    scheduleOptimization();
  }

  function setWeight(propId, w) {
    state.activePreset = '';
    state.wizardActive = false;
    state.weights[propId] = w;
    renderWizard();
    renderPresets();
    renderTargetSliders();
    runOptimization();
  }

  function toggleCategoryFilter(cat) {
    if (state.allowedCats.includes(cat)) {
      if (state.allowedCats.length <= 1) return showToast(tr('최소 1개 이상의 소재군을 선택해야 합니다.', 'Select at least one material category.'));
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
    showToast(tr('선택 배합을 배합 화면으로 불러왔습니다.', 'Loaded blend into Mix workspace.'));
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
    const isPro = state.userMode === 'pro';
    const pm = calcPieceMetrics(sim);
    const warp = formatWarpageLabel(sim.warpageRisk);

    const totalBadge = document.getElementById('mix-total-badge');
    totalBadge.textContent = `${Math.round(totalRaw)}%`;
    totalBadge.className = `font-mono font-semibold text-xs ${Math.abs(totalRaw - 100) <= 0.5 ? 'text-[var(--success)]' : 'text-[var(--warning)]'}`;

    document.getElementById('mix-stacked-bar').innerHTML = MatSim.renderStackedBar(sim.items);

    const formatShare = (entryId, normPct) => {
      if (!isPro) return `${normPct}%`;
      const simIt = sim.items.find((x) => x.id === entryId);
      const volPct = simIt ? Math.round((simIt.volFrac || simIt.weight) * 100) : normPct;
      return `${normPct}wt% · ${volPct}vol%`;
    };

    const itemsWrap = document.getElementById('mix-items-list');
    if (rebuildInputs) {
      itemsWrap.innerHTML = state.mix.map((entry, idx) => {
        const mat = MatSim.getMaterialById(entry.id);
        if (!mat) return '';
        const normPct = totalRaw > 0 ? Math.round((entry.weight / totalRaw) * 100) : 0;
        const color = MatSim.CHART_COLORS[idx % MatSim.CHART_COLORS.length];
        return `
          <div class="py-2.5 first:pt-0 last:pb-0 space-y-1.5">
            <div class="flex items-center justify-between gap-2">
              <div class="flex items-center gap-2 min-w-0">
                <span class="w-2.5 h-2.5 rounded-full shrink-0" style="background:${color}"></span>
                <span class="text-xs font-semibold truncate">${MatSim.matName(mat)}</span>
              </div>
              <div class="flex items-center gap-2 shrink-0">
                <span id="mix-norm-${idx}" class="text-[11px] text-[var(--muted-foreground)] font-mono">${formatShare(entry.id, normPct)}</span>
                ${state.mix.length > 1 ? `<button type="button" onclick="removeMixItem(${idx})" class="text-xs px-1 text-[var(--muted-foreground)] hover:text-[var(--error)]">✕</button>` : ''}
              </div>
            </div>
            <div class="flex items-center gap-2.5">
              <input id="mix-range-${idx}" type="range" min="1" max="100" step="1" value="${entry.weight}"
                oninput="updateMixWeight(${idx}, this.value, 'range')" class="flex-1 cursor-pointer" />
              <input id="mix-num-${idx}" type="number" min="0" max="100" step="1" value="${entry.weight}"
                oninput="updateMixWeight(${idx}, this.value, 'num')"
                class="w-14 text-xs font-mono text-right px-2 py-1 rounded-lg bg-[var(--background)] border border-[var(--border)]" />
            </div>
          </div>
        `;
      }).join('');

      const sel = document.getElementById('mix-add-select');
      const used = new Set(state.mix.map((m) => m.id));
      const avail = MatSim.MATERIALS.filter((m) => !used.has(m.id));
      sel.innerHTML = avail.length
        ? avail.map((m) => `<option value="${m.id}">[${MatSim.catBadge(m.category)}] ${MatSim.matName(m)}</option>`).join('')
        : `<option value="">${tr('모든 소재 추가됨', 'All materials added')}</option>`;
    } else {
      state.mix.forEach((entry, idx) => {
        const normPct = totalRaw > 0 ? Math.round((entry.weight / totalRaw) * 100) : 0;
        const el = document.getElementById(`mix-norm-${idx}`);
        if (el) el.textContent = formatShare(entry.id, normPct);
      });
    }

    const pInfo = MatSim.PROCESS_TYPES[state.processCond.processType];
    document.getElementById('mix-model-subtitle').textContent = sim.mlCalibrated
      ? tr('AI 실측 보정 활성 (±σ)', 'AI Lab Calibration Active (±σ)')
      : `${tr(pInfo.label, pInfo.labelEn)} · ${state.processCond.ambientTemp}°C`;

    document.getElementById('mix-radar-container').innerHTML = MatSim.renderRadarSVG(
      sim.props,
      state.baseline ? state.baseline.props : null,
      sim.uncertainty,
      tr('현재 배합', 'Current Recipe')
    );

    const baseEl = document.getElementById('baseline-indicator');
    if (baseEl) {
      baseEl.innerHTML = state.baseline
        ? `<span class="text-[var(--muted-foreground)]">${tr('기준 비교 중', 'Comparing')}</span><button type="button" onclick="clearBaseline()" class="text-[var(--error)] hover:underline">${tr('해제', 'Clear')}</button>`
        : '';
    }

    const esdBadge = sim.esdStatus === 'emi'
      ? tr('EMI 차폐', 'EMI Shield')
      : sim.esdStatus === 'esd'
        ? 'ESD-Safe'
        : tr('절연', 'Insulator');
    const readyColor = sim.readinessScore >= 85
      ? 'text-[var(--success)]'
      : sim.readinessScore >= 65 ? 'text-[var(--primary)]' : 'text-[var(--warning)]';

    if (!isPro) {
      document.getElementById('mix-kpi-grid').innerHTML = `
        <div class="grid grid-cols-3 divide-x divide-[var(--card-border)] py-2 border-y border-[var(--card-border)] text-xs">
          <div class="pr-2">
            <span class="text-[11px] text-[var(--muted-foreground)] block">${tr('부품 1개', 'Per Part')}</span>
            <strong class="font-mono text-sm text-[var(--foreground)]">₩${pm.costEa.toLocaleString()}</strong>
            <span class="text-[11px] font-mono text-[var(--muted-foreground)] block">${pm.grams}g</span>
          </div>
          <div class="px-3">
            <span class="text-[11px] text-[var(--muted-foreground)] block">${tr('원료 단가', 'Resin Cost')}</span>
            <strong class="font-mono text-sm text-[var(--foreground)]">₩${Math.round(sim.cost).toLocaleString()}</strong>
            <span class="text-[11px] text-[var(--muted-foreground)] block">/ kg</span>
          </div>
          <div class="pl-3">
            <span class="text-[11px] text-[var(--muted-foreground)] block">${tr('양산 준비도', 'Readiness')}</span>
            <strong class="font-mono text-sm ${readyColor}">${sim.readinessScore}/100</strong>
            <span class="text-[11px] text-[var(--muted-foreground)] block">${sim.procWindow[0]}~${sim.procWindow[1]}°C</span>
          </div>
        </div>
      `;
    } else {
      document.getElementById('mix-kpi-grid').innerHTML = `
        <div class="grid grid-cols-2 gap-x-4 gap-y-2.5 py-2 border-y border-[var(--card-border)] text-xs">
          <div>
            <div class="text-[11px] text-[var(--muted-foreground)]">${tr('준비도 · 사전 건조', 'Readiness · Drying')}</div>
            <div class="font-bold font-mono"><span class="${readyColor}">${sim.readinessScore}/100</span> · ${sim.drying.text}</div>
            <div class="text-[11px] text-[var(--muted-foreground)] font-mono">${sim.procWindow[0]}~${sim.procWindow[1]}°C · Flow ${sim.moldability}</div>
          </div>
          <div>
            <div class="text-[11px] text-[var(--muted-foreground)]">${tr('밀도 · 낙하 충격', 'Density · Impact')}</div>
            <div class="font-bold font-mono">${sim.density.toFixed(2)} g/cm³ · ${sim.izod} kJ/m²</div>
            <div class="text-[11px] text-[var(--primary)] truncate">≈ ${MatSim.izodExample(sim.izod)}</div>
          </div>
          <div>
            <div class="text-[11px] text-[var(--muted-foreground)]">${tr(`부품 (${pm.vol}cm³) · 원료`, `Piece (${pm.vol}cm³) · Bulk`)}</div>
            <div class="font-bold font-mono">₩${pm.costEa.toLocaleString()}/${tr('개', 'ea')} (${pm.grams}g)</div>
            <div class="text-[11px] text-[var(--muted-foreground)] font-mono">₩${Math.round(sim.cost).toLocaleString()}/kg · ${sim.co2} CO₂</div>
          </div>
          <div>
            <div class="text-[11px] text-[var(--muted-foreground)]">${tr('수축 (MD/TD) · 전도', 'Shrink (MD/TD) · ESD')}</div>
            <div class="font-bold font-mono">${sim.shrinkMD}/${sim.shrinkTD}% <span class="${warp.cls}">· ${warp.txt}</span></div>
            <div class="text-[11px] text-[var(--muted-foreground)]">${sim.thermalCond} W/mK · ${esdBadge}</div>
          </div>
        </div>
      `;
    }

    // Render Mix Lab Engineering Behavior Curves
    const curveWrap = document.getElementById('mix-curve-svg-wrap');
    if (curveWrap) {
      const cd = renderBehaviorCurveBlock(sim);
      curveWrap.innerHTML = cd.svg;
      const capEl = document.getElementById('mix-curve-caption');
      if (capEl) capEl.textContent = cd.caption;
      const bSS = document.getElementById('mix-curve-btn-ss');
      const bTemp = document.getElementById('mix-curve-btn-temp');
      if (bSS && bTemp) {
        bSS.className = `px-2.5 py-1 rounded-md ${cd.isSS ? 'bg-[var(--primary)] text-[var(--primary-foreground)] font-bold' : 'text-[var(--muted-foreground)] font-semibold'}`;
        bTemp.className = `px-2.5 py-1 rounded-md ${!cd.isSS ? 'bg-[var(--primary)] text-[var(--primary-foreground)] font-bold' : 'text-[var(--muted-foreground)] font-semibold'}`;
      }
    }
    setMixLowerTab(state.mixLowerTab);

    // Show ONLY passing compliance tags (eliminates noisy gray 'X' tags)
    document.getElementById('mix-compliance-bar').innerHTML = Object.keys(MatSim.COMPLIANCE_TAGS)
      .filter((tag) => sim.compliance[tag])
      .map((tag) => `<span class="px-2 py-0.5 rounded-md text-[11px] font-semibold bg-[var(--secondary)] text-[var(--secondary-foreground)]">✓ ${MatSim.compLabel(tag)}</span>`)
      .join('');

    const p = sim.props;
    let profileType = tr('균형 잡힌 만능 복합재', 'Balanced All-Purpose Composite');
    let useCases = tr('일반 제품 케이스, 전자기기 외장', 'General housings, consumer electronics');
    if (p.stiffness >= 78 && p.tensile >= 75) {
      profileType = tr('초고강성 구조용 복합재 (금속 대체급)', 'Ultra-Rigid Structural Composite');
      useCases = tr('드론 프레임, 로봇 팔, 경량 기어', 'Drone frames, robotic arms, structural gear');
    } else if (p.flexibility >= 72 && p.hardness <= 55) {
      profileType = tr('부드러운 고탄성 엘라스토머', 'Soft Flexible Elastomer');
      useCases = tr('시계 스트랩, 충격 흡수 범퍼, 그립', 'Watch straps, shock bumpers, soft grips');
    } else if (p.thermal >= 82 && p.hardness >= 70) {
      profileType = tr('고내열 산업용 복합재', 'High-Heat Industrial Material');
      useCases = tr('엔진룸 부품, 고열 커넥터 하우징', 'Under-hood parts, high-temp connectors');
    } else if (sim.compliance.ECO) {
      profileType = tr(`친환경 바이오·재생 복합재 (${sim.ecoRatio}%)`, `Eco Bio/Recycled Composite (${sim.ecoRatio}%)`);
      useCases = tr('저탄소 생활용품 외장, 친환경 패키징', 'Sustainable consumer goods, eco housings');
    }
    document.getElementById('mix-classification').innerHTML = `
      <span class="font-semibold text-[var(--foreground)]">${profileType}</span>
      <span class="text-[var(--muted-foreground)]"> · ${useCases}</span>
    `;

    // Clean flat 6-property feel bars (no nested box-inside-box borders)
    document.getElementById('mix-props-detail').innerHTML = MatSim.PROPS.map((prop) => {
      const val = sim.props[prop.id];
      const baseVal = state.baseline ? state.baseline.props[prop.id] : null;
      const diff = baseVal !== null ? +(val - baseVal).toFixed(1) : null;
      const bench = MatSim.realWorldExample(prop.id, val, sim);
      return `
        <div class="space-y-1">
          <div class="flex items-center justify-between gap-2 text-xs">
            <span class="font-semibold">${MatSim.propLabel(prop)}</span>
            <div class="flex items-center gap-1.5 font-mono text-[11px]">
              ${isPro ? `<span class="text-[var(--muted-foreground)]">${prop.formatReal(val, sim)}</span>` : ''}
              <span class="font-bold text-xs text-[var(--foreground)]">${val}</span>
              ${diff !== null ? `<span class="${diff >= 0 ? 'text-[var(--success)]' : 'text-[var(--error)]'}">(${diff >= 0 ? '+' : ''}${diff})</span>` : ''}
            </div>
          </div>
          <div class="h-1.5 w-full rounded-full bg-[var(--background)] overflow-hidden">
            <div class="h-full rounded-full bg-[var(--primary)]" style="width:${val}%"></div>
          </div>
          <div class="text-[11px] text-[var(--muted-foreground)] truncate">≈ ${bench}</div>
        </div>
      `;
    }).join('');

    const diagHtml = [];
    if (sim.compatAdvice) {
      diagHtml.push(`
        <div class="p-2.5 rounded-xl bg-[var(--secondary)] flex flex-wrap items-center justify-between gap-2 text-xs">
          <span class="font-medium text-[var(--secondary-foreground)]">${tr(`층분리 방지제 ${sim.compatAdvice.recommendedPct}% 권장`, `Add ${sim.compatAdvice.recommendedPct}% bonding helper to prevent separation`)}</span>
          <button type="button" onclick="applyAutoCompatibilizer(${sim.compatAdvice.recommendedPct})"
            class="px-2.5 py-1 rounded-lg bg-[var(--primary)] text-[var(--primary-foreground)] font-bold shrink-0">
            ${tr(`+ ${sim.compatAdvice.recommendedPct}% 자동 투입`, `+ Add ${sim.compatAdvice.recommendedPct}%`)}
          </button>
        </div>
      `);
    }
    for (const w of sim.warnings) {
      diagHtml.push(`<div class="text-[11px] text-[var(--warning)]">⚠ ${w}</div>`);
    }
    if (!diagHtml.length) {
      diagHtml.push(`<div class="text-[11px] text-[var(--success)] font-medium">✓ ${tr('원료 간 상용성 양호 · 바로 성형 가능', 'Ingredients mix cleanly — ready for molding')}</div>`);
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
        showToast(tr('소재가 6종 가득 차 있어 기존 소재 1종을 줄인 뒤 적용해 주세요.', 'Max 6 materials reached. Remove 1 ingredient first.'));
        return;
      }
      const total = state.mix.reduce((a, b) => a + b.weight, 0) || 100;
      const scale = (100 - pct) / total;
      state.mix.forEach((it) => { it.weight = Math.max(1, Math.round(it.weight * scale)); });
      state.mix.push({ id: 'compatibilizer', weight: pct });
    }
    normalizeMix();
    showToast(tr(`상용화제 ${pct}% 자동 처방이 적용되었습니다.`, `Auto-dosed ${pct}% compatibilizer.`));
  }

  function renderBOM(preSim) {
    const sim = preSim || MatSim.simulateBlend(state.mix, state.processCond);
    const batchKg = Math.max(0.1, Number(document.getElementById('bom-batch-kg').value) || 100);
    const isPro = state.userMode === 'pro';
    const pm = calcPieceMetrics(sim);
    const estPcs = Math.max(1, Math.floor((batchKg * 1000) / Math.max(0.1, pm.grams)));

    const hdrPrice = document.getElementById('bom-header-price');
    if (hdrPrice) {
      hdrPrice.textContent = `₩${pm.costEa.toLocaleString()}/${tr('개', 'ea')} · ${pm.grams}g`;
    }

    const pieceBox = document.getElementById('bom-piece-summary');
    if (pieceBox) {
      pieceBox.innerHTML = `
        <span>${tr('부품 1개', 'Per Part')}: <strong class="font-mono text-[var(--foreground)]">${pm.grams}g · ₩${pm.costEa.toLocaleString()}/${tr('개', 'ea')}</strong></span>
        <span class="font-mono text-[var(--primary)] font-semibold">${tr(`배치 생산량 ≈ ${estPcs.toLocaleString()}개`, `Yield ≈ ${estPcs.toLocaleString()} pcs`)}</span>
      `;
    }

    const rows = sim.items.map((it) => {
      const kg = +(it.weight * batchKg).toFixed(2);
      const cost = Math.round(kg * it.mat.cost);
      const co2 = +(kg * (it.mat.co2 || 3.5)).toFixed(1);
      const volCol = isPro ? `<td class="py-1.5 px-1.5 text-right font-mono text-[var(--muted-foreground)]">${((it.volFrac || it.weight) * 100).toFixed(1)}%</td>` : '';
      return `
        <tr>
          <td class="py-1.5 pr-2 font-medium">${MatSim.matShort(it.mat)}</td>
          <td class="py-1.5 px-1.5 text-right font-mono">${(it.weight * 100).toFixed(1)}%</td>
          ${volCol}
          <td class="py-1.5 px-1.5 text-right font-mono">${kg} kg</td>
          <td class="py-1.5 px-1.5 text-right font-mono">₩${cost.toLocaleString()}</td>
          <td class="py-1.5 pl-1.5 text-right font-mono">${co2} kg</td>
        </tr>
      `;
    }).join('');
    const totalCost = Math.round(batchKg * sim.cost);
    const totalCo2 = +(batchKg * sim.co2).toFixed(1);
    document.getElementById('bom-table-wrap').innerHTML = `
      <table class="w-full text-xs border-collapse">
        <thead>
          <tr class="border-b border-[var(--border)] text-[var(--muted-foreground)]">
            <th class="py-1.5 pr-2 text-left">${tr('원료', 'Material')}</th>
            <th class="py-1.5 px-1.5 text-right">${isPro ? 'wt%' : tr('비율', 'Ratio')}</th>
            ${isPro ? '<th class="py-1.5 px-1.5 text-right">vol%</th>' : ''}
            <th class="py-1.5 px-1.5 text-right">${tr('투입량', 'Mass')}</th>
            <th class="py-1.5 px-1.5 text-right">${tr('원재료비', 'Cost')}</th>
            <th class="py-1.5 pl-1.5 text-right">CO₂</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-[var(--card-border)]">${rows}</tbody>
        <tfoot>
          <tr class="border-t border-[var(--border)] font-bold">
            <td class="py-2 pr-2">${tr('합계', 'Total')}</td>
            <td class="py-2 px-1.5 text-right font-mono">100%</td>
            ${isPro ? '<td class="py-2 px-1.5 text-right font-mono">100%</td>' : ''}
            <td class="py-2 px-1.5 text-right font-mono">${batchKg} kg</td>
            <td class="py-2 px-1.5 text-right font-mono text-[var(--primary)]">₩${totalCost.toLocaleString()}</td>
            <td class="py-2 pl-1.5 text-right font-mono">${totalCo2} kg</td>
          </tr>
        </tfoot>
      </table>
    `;
  }

  function downloadBOMCSV() {
    const sim = MatSim.simulateBlend(state.mix, state.processCond);
    const batchKg = Math.max(0.1, Number(document.getElementById('bom-batch-kg').value) || 100);
    const headers = MatSim.isEn()
      ? ['ID', 'Material', 'Grade', 'MassRatio(wt%)', 'VolRatio(vol%)', 'Mass(kg)', 'UnitCost(KRW/kg)', 'BatchCost(KRW)', 'CO2(kgCO2e)', 'DryingSpec']
      : ['소재ID', '소재명', '대표그레이드', '중량비(wt%)', '체적비(vol%)', '투입중량(kg)', '단가(KRW/kg)', '소요비용(KRW)', '탄소배출(kgCO2e)', '사전건조'];
    const rows = sim.items.map((it) => {
      const kg = +(it.weight * batchKg).toFixed(3);
      const dryTxt = it.mat.dryTemp > 0 ? `${it.mat.dryTemp}C x ${it.mat.dryHours}h` : 'None';
      return [
        it.id,
        MatSim.matName(it.mat),
        MatSim.matGrade(it.mat),
        +(it.weight * 100).toFixed(2),
        +((it.volFrac || it.weight) * 100).toFixed(2),
        kg,
        it.mat.cost,
        Math.round(kg * it.mat.cost),
        +(kg * it.mat.co2).toFixed(2),
        dryTxt
      ];
    });
    rows.push(['TOTAL', tr('배치 합계', 'Batch Total'), '', 100, 100, batchKg, Math.round(sim.cost), Math.round(batchKg * sim.cost), +(batchKg * sim.co2).toFixed(2), sim.drying.text]);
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
    if (state.mix.length >= 6) return showToast(tr('최대 6종까지 동시 배합할 수 있습니다.', 'Maximum 6 materials per blend.'));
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
    showToast(tr('비교 기준 배합이 저장되었습니다.', 'Saved active blend as baseline.'));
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
    showToast(tr('현재 배합 물성을 목표로 대체 배합을 탐색했습니다.', 'Searched alternative blends matching current properties.'));
  }

  function exportMixJSON() {
    const sim = MatSim.simulateBlend(state.mix, state.processCond);
    const payload = {
      version: APP_VERSION,
      processConditions: state.processCond,
      formulation: sim.items.map((it) => ({ id: it.id, name: MatSim.matName(it.mat), ratioPercent: +(it.weight * 100).toFixed(1) })),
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
      showToast(tr('배합 결과 JSON이 클립보드에 복사되었습니다.', 'Formulation JSON copied to clipboard.'));
    } else if (navigator.clipboard && navigator.clipboard.writeText) {
      navigator.clipboard.writeText(text).then(() => showToast(tr('배합 결과 JSON이 클립보드에 복사되었습니다.', 'Formulation JSON copied to clipboard.')));
    } else {
      showToast(tr('JSON 생성 완료', 'JSON generated.'));
    }
  }

  // =========================================================================
  // TAB 3: MONTE CARLO TOLERANCE & TORNADO SENSITIVITY
  // =========================================================================
  function initMCPropSelect() {
    const sel = document.getElementById('mc-prop');
    const prev = sel.value || 'hardness';
    sel.innerHTML = MatSim.PROPS.map(
      (p) => `<option value="${p.id}">${MatSim.isEn() ? p.en : `${p.label} (${p.en})`}</option>`
    ).join('');
    sel.value = prev;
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
    document.getElementById('mc-active-blend').textContent = `${tr('분석 배합', 'Active Blend')}: ${formatCompShort(sim.items)}`;

    const propId = document.getElementById('mc-prop').value || 'stiffness';
    const mc = MatSim.runMonteCarloAnalysis(state.mix, propId, {
      trials: 1000,
      ratioTolPct: Number(document.getElementById('mc-ratio-tol').value) || 2.0,
      tempTolC: Number(document.getElementById('mc-temp-tol').value) || 10,
      lsl: Number(document.getElementById('mc-lsl').value),
      usl: Number(document.getElementById('mc-usl').value),
      processCond: state.processCond
    });
    state.lastMC = mc;

    const yieldColor = mc.yieldPct >= 95 ? 'text-[var(--success)]' : mc.yieldPct >= 80 ? 'text-[var(--warning)]' : 'text-[var(--error)]';
    const cpkColor = mc.cpk >= 1.33 ? 'text-[var(--success)]' : mc.cpk >= 1.0 ? 'text-[var(--warning)]' : 'text-[var(--error)]';
    const cpkHint = mc.cpk >= 1.33
      ? tr('매우 안정 (≥1.33)', 'Very Stable (≥1.33)')
      : mc.cpk >= 1.0
        ? tr('관리 주의 (1.0~1.33)', 'Watch Closely (1.0–1.33)')
        : tr('불량 위험 (<1.0)', 'High Defect Risk (<1.0)');
    document.getElementById('mc-kpi-row').innerHTML = `
      <div class="surface p-3">
        <div class="text-xs text-[var(--muted-foreground)]">${tr('예상 양산 합격률', 'Expected Pass Rate')}</div>
        <div class="text-lg font-bold font-mono mt-0.5 ${yieldColor}">${mc.yieldPct}%</div>
        <div class="text-[11px] text-[var(--muted-foreground)] font-mono">${tr(`불량률 ${mc.defectPpm.toLocaleString()} PPM`, `${mc.defectPpm.toLocaleString()} PPM defects`)}</div>
      </div>
      <div class="surface p-3">
        <div class="text-xs text-[var(--muted-foreground)]">${tr('공정 안정성 (Cpk)', 'Process Stability (Cpk)')}</div>
        <div class="text-lg font-bold font-mono mt-0.5 ${cpkColor}">${mc.cpk} <span class="text-xs font-normal text-[var(--muted-foreground)]">(Cp ${mc.cp})</span></div>
        <div class="text-[11px] ${cpkColor} font-medium">${cpkHint}</div>
      </div>
      <div class="surface p-3">
        <div class="text-xs text-[var(--muted-foreground)]">${tr('평균 ± 흔들림(편차)', 'Average ± Spread')}</div>
        <div class="text-base font-bold font-mono mt-1">${mc.mean} ± ${mc.std}</div>
        <div class="text-[11px] text-[var(--muted-foreground)] truncate">≈ ${MatSim.realWorldExample(propId, mc.mean)}</div>
      </div>
      <div class="surface p-3">
        <div class="text-xs text-[var(--muted-foreground)]">${tr('최저 ~ 최고 범위', 'Lowest ~ Highest')}</div>
        <div class="text-base font-bold font-mono mt-1">${mc.minVal} ~ ${mc.maxVal}</div>
        <div class="text-[11px] text-[var(--muted-foreground)]">${tr('1,000회 가상 배치', '1,000 virtual batches')}</div>
      </div>
    `;

    document.getElementById('mc-hist-wrap').innerHTML = MatSim.renderHistogramSVG(mc);
    document.getElementById('mc-tornado-wrap').innerHTML = MatSim.renderTornadoSVG(mc.tornado);
    if (notify) showToast(tr(`1,000회 가상 양산 완료 (합격률 ${mc.yieldPct}%, Cpk ${mc.cpk})`, `1,000 virtual batches done (Pass ${mc.yieldPct}%, Cpk ${mc.cpk})`));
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
      showToast(tr('먼저 실험 데이터를 2건 이상 로드하거나 등록해 모델을 학습시켜 주세요.', 'Load or log at least 2 lab experiments before enabling ML calibration.'));
      document.getElementById('ml-enable-toggle').checked = false;
      return;
    }
    MatSim.mlModel.enabled = checked;
    updateMLBadge();
    runOptimization();
    renderMLDOE();
    showToast(checked ? tr('ML 실험 보정 모델이 전체 시뮬레이터에 적용되었습니다.', 'GP ML calibration applied globally.') : tr('순수 물리 모델 모드로 전환되었습니다.', 'Switched back to pure physics model.'));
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
      showToast(tr(`샘플 실측 8건으로 GP 모델 학습 완료 (RMSE ${res.metrics.improvePct}% 개선)`, `Trained GP model on 8 lab samples (LOOCV RMSE +${res.metrics.improvePct}%)`));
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
    showToast(tr('실험 데이터를 초기화했습니다.', 'Cleared lab experiment dataset.'));
  }

  function handleAddExperiment(e) {
    e.preventDefault();
    const sim = MatSim.simulatePhysicsRaw(state.mix, state.processCond);
    const lbl = document.getElementById('exp-label').value.trim();
    const exp = {
      id: `LAB-${String(state.experiments.length + 1).padStart(2, '0')}`,
      label: lbl,
      labelEn: lbl,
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
    showToast(tr(`'${exp.label}' 실측 데이터가 등록되고 GP 모델이 재학습되었습니다.`, `Logged '${exp.label}' and retrained GP model.`));
  }

  function exportExperimentsCSV() {
    if (!state.experiments.length) return showToast(tr('내보낼 실험 데이터가 없습니다.', 'No experiment data to export.'));
    const headers = ['id', 'label', 'formula', 'hardness', 'stiffness', 'flexibility', 'tensile', 'thermal', 'lightweight'];
    const rows = state.experiments.map((e) => [
      e.id,
      MatSim.isEn() ? (e.labelEn || e.label) : e.label,
      e.items.map((it) => `${it.id}:${it.weight}`).join(';'),
      e.measured.hardness, e.measured.stiffness, e.measured.flexibility, e.measured.tensile, e.measured.thermal, e.measured.lightweight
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
        const lbl = row.label || `CSV-${state.experiments.length + 1}`;
        state.experiments.push({
          id: row.id || `CSV-${state.experiments.length + 1}`,
          label: lbl,
          labelEn: lbl,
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
        showToast(tr(`CSV에서 실험 데이터 ${added}건을 불러와 학습했습니다.`, `Imported & trained on ${added} experiments from CSV.`));
      } else {
        showToast(tr('유효한 formula(예: pc:70;tpu:30) 열이 포함된 CSV가 아닙니다.', 'No valid rows found (requires "formula" column like pc:70;tpu:30).'));
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  }

  function updateDOEBeta(val) {
    state.doeBeta = Number(val);
    const lbl = state.doeBeta < 0.3
      ? tr('활용 중심', 'Exploit')
      : state.doeBeta > 0.7 ? tr('탐험 중심', 'Explore') : tr('균형', 'Balanced');
    document.getElementById('doe-beta-val').textContent = `${lbl} (${state.doeBeta.toFixed(2)})`;
    renderDOEList();
  }

  function renderDOEList() {
    const lbl = state.doeBeta < 0.3
      ? tr('활용 중심', 'Exploit')
      : state.doeBeta > 0.7 ? tr('탐험 중심', 'Explore') : tr('균형', 'Balanced');
    const bEl = document.getElementById('doe-beta-val');
    if (bEl) bEl.textContent = `${lbl} (${state.doeBeta.toFixed(2)})`;

    state.doeResults = MatSim.recommendNextExperiments(state.targets, state.weights, {
      explorationBeta: state.doeBeta,
      count: 5,
      allowedCats: state.allowedCats,
      processCond: state.processCond
    });
    document.getElementById('doe-list').innerHTML = state.doeResults.map((d, idx) => `
      <div class="py-2.5 first:pt-0 last:pb-0 space-y-1 text-xs">
        <div class="flex items-center justify-between gap-2">
          <div class="flex items-center gap-2 min-w-0">
            <span class="px-1.5 py-0.5 rounded-md bg-[var(--secondary)] text-[var(--secondary-foreground)] font-bold font-mono text-[11px] shrink-0">#${idx + 1}</span>
            <span class="font-semibold truncate">${formatCompShort(d.sim.items)}</span>
          </div>
          <button type="button" onclick="loadDOEtoMixer(${idx})" class="text-[var(--link)] font-semibold hover:underline shrink-0">${tr('배합실 열기 →', 'Try →')}</button>
        </div>
        <div class="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted-foreground)]">
          <span class="truncate">${d.reason}</span>
          <span class="font-mono">${tr('점수', 'Score')} ${d.acq}</span>
        </div>
      </div>
    `).join('');
  }

  function loadDOEtoMixer(idx) {
    const d = state.doeResults[idx];
    if (!d) return;
    state.mix = d.items.map((x) => ({ ...x }));
    switchTab('mixer');
    showToast(tr(`TEST-${idx + 1} 추천 배합을 배합실로 불러왔습니다.`, `Loaded TEST-${idx + 1} into Mix Lab.`));
  }

  function downloadDOECSV() {
    if (!state.doeResults.length) return;
    const headers = MatSim.isEn()
      ? ['Specimen', 'Formulation', 'Strategy', 'PredHardness', 'PredStiffness', 'PredFlex', 'PredTensile', 'PredThermal', 'Density', 'EstCost(KRW/kg)', 'MeasuredHardness', 'MeasuredStiffness']
      : ['시편번호', '배합조성', '선정사유', '예측경도', '예측강성', '예측유연성', '예측인장', '예측내열', '밀도(g/cm3)', '예상원가(KRW/kg)', '실측경도(기입)', '실측강성(기입)'];
    const rows = state.doeResults.map((d, idx) => [
      `DOE-${idx + 1}`, formatCompShort(d.sim.items), d.reason,
      d.sim.props.hardness, d.sim.props.stiffness, d.sim.props.flexibility, d.sim.props.tensile, d.sim.props.thermal,
      d.sim.density.toFixed(2), Math.round(d.sim.cost), '', ''
    ]);
    downloadCSV('MatLabSim_Mixture_DOE_Plan.csv', headers, rows);
  }

  function renderMLDOE() {
    const m = MatSim.mlModel.metrics;
    document.getElementById('ml-metrics-box').innerHTML = m
      ? `
        <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
          <div class="text-xs text-[var(--muted-foreground)]">${tr('입력한 실험 수', 'Real Lab Tests')}</div>
          <div class="text-base font-bold font-mono">${m.sampleCount}${tr('건', '')}</div>
        </div>
        <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
          <div class="text-xs text-[var(--muted-foreground)]">${tr('평균 오차 (보정 전→후)', 'Avg Error (Before→After)')}</div>
          <div class="text-sm font-bold font-mono">${m.physRmse} → <span class="text-[var(--success)]">${m.looRmse}</span></div>
        </div>
        <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)]">
          <div class="text-xs text-[var(--muted-foreground)]">${tr('예측 정확도 향상', 'Accuracy Gain')}</div>
          <div class="text-base font-bold font-mono ${m.improvePct >= 0 ? 'text-[var(--success)]' : 'text-[var(--warning)]'}">${m.improvePct >= 0 ? '+' : ''}${m.improvePct}%</div>
        </div>
      `
      : `
        <div class="col-span-3 p-3 rounded-lg bg-[var(--background)] border border-[var(--border)] text-xs text-[var(--muted-foreground)]">
          ${tr('아직 입력된 실험 결과가 없습니다. <strong>"샘플 실험 8건 불러오기"</strong>를 누르거나 실제 테스트 CSV를 올리면 AI가 오차를 학습해 예측을 더 정확하게 보정합니다.', 'No real lab tests yet. Click <strong>"Load 8 Sample Tests"</strong> or import your CSV test results so the AI can learn and sharpen predictions.')}
        </div>
      `;

    const tbl = document.getElementById('ml-exp-table');
    tbl.innerHTML = state.experiments.length
      ? `
        <div class="hidden md:block overflow-x-auto">
          <table class="w-full text-xs border-collapse min-w-[480px]">
            <thead>
              <tr class="border-b border-[var(--border)] text-[var(--muted-foreground)]">
                <th class="py-1.5 pr-2 text-left">${tr('시편', 'Specimen')}</th>
                <th class="py-1.5 px-1.5 text-left">${tr('배합', 'Blend')}</th>
                <th class="py-1.5 px-1.5 text-right">${tr('경도', 'Hard')}</th>
                <th class="py-1.5 px-1.5 text-right">${tr('강성', 'Stiff')}</th>
                <th class="py-1.5 px-1.5 text-right">${tr('유연', 'Flex')}</th>
                <th class="py-1.5 px-1.5 text-right">${tr('인장', 'Tens')}</th>
                <th class="py-1.5 pl-1.5 text-right">${tr('내열', 'Heat')}</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-[var(--card-border)]">
              ${state.experiments.map((e) => `
                <tr>
                  <td class="py-1.5 pr-2 font-semibold">${MatSim.isEn() ? (e.labelEn || e.label) : e.label}</td>
                  <td class="py-1.5 px-1.5 text-[var(--muted-foreground)]">${e.items.map((x) => `${MatSim.matShort(MatSim.getMaterialById(x.id)) || x.id} ${x.weight}%`).join(' + ')}</td>
                  <td class="py-1.5 px-1.5 text-right font-mono">${e.measured.hardness}</td>
                  <td class="py-1.5 px-1.5 text-right font-mono">${e.measured.stiffness}</td>
                  <td class="py-1.5 px-1.5 text-right font-mono">${e.measured.flexibility}</td>
                  <td class="py-1.5 px-1.5 text-right font-mono">${e.measured.tensile}</td>
                  <td class="py-1.5 pl-1.5 text-right font-mono">${e.measured.thermal}</td>
                </tr>
              `).join('')}
            </tbody>
          </table>
        </div>
        <div class="md:hidden space-y-2">
          ${state.experiments.map((e) => `
            <div class="p-2.5 rounded-lg bg-[var(--background)] border border-[var(--border)] space-y-1.5 text-xs">
              <div class="flex items-center justify-between gap-2">
                <span class="font-bold">${MatSim.isEn() ? (e.labelEn || e.label) : e.label}</span>
                <span class="text-[var(--muted-foreground)] truncate">${e.items.map((x) => `${MatSim.matShort(MatSim.getMaterialById(x.id)) || x.id} ${x.weight}%`).join(' + ')}</span>
              </div>
              <div class="grid grid-cols-5 gap-1 text-center font-mono bg-[var(--card)] rounded p-1.5 border border-[var(--card-border)]">
                <div><span class="block text-[var(--muted-foreground)]">${tr('경도', 'Hard')}</span><strong>${e.measured.hardness}</strong></div>
                <div><span class="block text-[var(--muted-foreground)]">${tr('강성', 'Stiff')}</span><strong>${e.measured.stiffness}</strong></div>
                <div><span class="block text-[var(--muted-foreground)]">${tr('유연', 'Flex')}</span><strong>${e.measured.flexibility}</strong></div>
                <div><span class="block text-[var(--muted-foreground)]">${tr('인장', 'Tens')}</span><strong>${e.measured.tensile}</strong></div>
                <div><span class="block text-[var(--muted-foreground)]">${tr('내열', 'Heat')}</span><strong>${e.measured.thermal}</strong></div>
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
      savedAt: new Date().toLocaleString(MatSim.isEn() ? 'en-US' : 'ko-KR'),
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
    showToast(tr(`'${name}' 버전이 프로젝트 이력에 저장되었습니다.`, `Saved version '${name}'.`));
  }

  function loadVersionToMixer(idx) {
    const v = state.versions[idx];
    if (!v) return;
    state.mix = v.mix.map((x) => ({ ...x }));
    switchTab('mixer');
    showToast(tr(`'${v.name}' 배합을 불러왔습니다.`, `Loaded '${v.name}' into Mixer Lab.`));
  }

  function deleteVersion(idx) {
    state.versions.splice(idx, 1);
    persistVersions();
    renderVersions();
  }

  function renderVersions() {
    const wrap = document.getElementById('versions-table-wrap');
    if (!state.versions.length) {
      wrap.innerHTML = `<p class="text-xs text-[var(--muted-foreground)] py-8 text-center">${tr('저장된 버전이 없습니다. 상단 "+ 현재 저장" 또는 배합 랩의 "버전 저장" 버튼으로 시편 대안을 추가해 비교해 보세요.', 'No saved versions yet. Use "+ Save Current" above or "Save Version" in Mixer Lab to compare candidates.')}</p>`;
      return;
    }
    const minCost = Math.min(...state.versions.map((v) => v.cost));
    const minCo2 = Math.min(...state.versions.map((v) => v.co2));
    wrap.innerHTML = `
      <div class="hidden md:block overflow-x-auto">
        <table class="w-full text-xs border-collapse min-w-[760px]">
          <thead>
            <tr class="border-b border-[var(--border)] text-[var(--muted-foreground)]">
              <th class="py-2 pr-3 text-left">${tr('버전 / 저장시각', 'Version / Saved')}</th>
              <th class="py-2 px-2 text-left">${tr('배합 조성', 'Composition')}</th>
              <th class="py-2 px-2 text-right">${tr('경도', 'Hard')}</th>
              <th class="py-2 px-2 text-right">${tr('강성', 'Stiff')}</th>
              <th class="py-2 px-2 text-right">${tr('유연', 'Flex')}</th>
              <th class="py-2 px-2 text-right">${tr('인장', 'Tens')}</th>
              <th class="py-2 px-2 text-right">${tr('내열', 'Heat')}</th>
              <th class="py-2 px-2 text-right">Izod</th>
              <th class="py-2 px-2 text-right">${tr('밀도', 'Dens')}</th>
              <th class="py-2 px-2 text-right">${tr('원가(₩/kg)', 'Cost')}</th>
              <th class="py-2 px-2 text-right">CO₂</th>
              <th class="py-2 pl-2 text-right">${tr('작업', 'Actions')}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--card-border)]">
            ${state.versions.map((v, idx) => `
              <tr class="hover:bg-[var(--background)]">
                <td class="py-2.5 pr-3">
                  <div class="font-bold">${v.name}</div>
                  <div class="text-[var(--muted-foreground)]">${v.savedAt}</div>
                </td>
                <td class="py-2.5 px-2 font-medium">${formatCompShort(v.mix)}</td>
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
                  <button type="button" onclick="loadVersionToMixer(${idx})" class="text-[var(--link)] font-semibold hover:underline mr-2">${tr('불러오기', 'Load')}</button>
                  <button type="button" onclick="deleteVersion(${idx})" class="text-[var(--error)] hover:underline">${tr('삭제', 'Del')}</button>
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
                <button type="button" onclick="loadVersionToMixer(${idx})" class="px-2.5 py-1 rounded-lg bg-[var(--secondary)] text-[var(--secondary-foreground)] font-semibold">${tr('불러오기', 'Load')}</button>
                <button type="button" onclick="deleteVersion(${idx})" class="px-2 py-1 rounded-lg text-[var(--error)] border border-[var(--border)]">${tr('삭제', 'Del')}</button>
              </div>
            </div>
            <div class="font-medium text-[var(--foreground)]">${formatCompShort(v.mix)}</div>
            <div class="grid grid-cols-5 gap-1 text-center font-mono bg-[var(--card)] rounded-lg p-2 border border-[var(--card-border)]">
              <div><span class="block text-[var(--muted-foreground)]">${tr('경도', 'Hard')}</span><strong>${v.props.hardness}</strong></div>
              <div><span class="block text-[var(--muted-foreground)]">${tr('강성', 'Stiff')}</span><strong>${v.props.stiffness}</strong></div>
              <div><span class="block text-[var(--muted-foreground)]">${tr('유연', 'Flex')}</span><strong>${v.props.flexibility}</strong></div>
              <div><span class="block text-[var(--muted-foreground)]">${tr('인장', 'Tens')}</span><strong>${v.props.tensile}</strong></div>
              <div><span class="block text-[var(--muted-foreground)]">${tr('내열', 'Heat')}</span><strong>${v.props.thermal}</strong></div>
            </div>
            <div class="flex flex-wrap items-center justify-between gap-2 font-mono text-[var(--muted-foreground)]">
              <span>Izod ${v.izod} · ${tr('밀도', 'Dens')} ${v.density}</span>
              <span class="${v.cost === minCost ? 'text-[var(--success)] font-bold' : ''}">₩${v.cost.toLocaleString()}/kg</span>
              <span class="${v.co2 === minCo2 ? 'text-[var(--success)] font-bold' : ''}">${v.co2} CO₂</span>
            </div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function downloadVersionsCSV() {
    if (!state.versions.length) return showToast(tr('저장된 버전이 없습니다.', 'No saved versions to export.'));
    const headers = MatSim.isEn()
      ? ['Version', 'SavedAt', 'Composition', 'Hardness', 'Stiffness', 'Flexibility', 'Tensile', 'Thermal', 'Lightweight', 'Izod(kJ/m2)', 'Density(g/cm3)', 'Cost(KRW/kg)', 'CO2(kgCO2e/kg)']
      : ['버전명', '저장시각', '배합조성', '경도', '강성', '유연성', '인장강도', '내열성', '경량성', 'Izod(kJ/m2)', '밀도(g/cm3)', '원가(KRW/kg)', '탄소(kgCO2e/kg)'];
    const rows = state.versions.map((v) => [
      v.name, v.savedAt, formatCompShort(v.mix),
      v.props.hardness, v.props.stiffness, v.props.flexibility, v.props.tensile, v.props.thermal, v.props.lightweight,
      v.izod, v.density, v.cost, v.co2
    ]);
    downloadCSV('MatLabSim_Version_Comparison.csv', headers, rows);
  }

  function printTechnicalReport() {
    const activeItems = (state.activeTab === 'recommend' && state.selectedCand && state.selectedCand.sim.items.length)
      ? state.selectedCand.sim.items.map((it) => ({ id: it.id, weight: Math.round(it.weight * 100) }))
      : state.mix;
    const sim = MatSim.simulateBlend(activeItems, state.processCond);
    const curves = MatSim.computeBehaviorCurves(sim, state.processCond);
    const pm = calcPieceMetrics(sim);
    const batchKg = Math.max(0.1, Number(document.getElementById('bom-batch-kg').value) || 100);
    const estPcs = Math.max(1, Math.floor((batchKg * 1000) / Math.max(0.1, pm.grams)));
    const nowStr = new Date().toLocaleString(MatSim.isEn() ? 'en-US' : 'ko-KR');
    const pInfo = MatSim.PROCESS_TYPES[state.processCond.processType];
    const oInfo = MatSim.ORIENTATION_FACTORS[state.processCond.orientation];
    const fInfo = MatSim.FIBER_LENGTHS[state.processCond.fiberLength || 'short'] || MatSim.FIBER_LENGTHS.short;

    // 1,000-Batch Virtual QC Summary for Factory Work-Order
    const baseStiff = sim.props.stiffness;
    const qc = MatSim.runMonteCarloAnalysis(activeItems, 'stiffness', {
      trials: 1000,
      ratioTolPct: 2.0,
      tempTolC: 10,
      lsl: Math.max(0, Math.round(baseStiff - 6)),
      usl: Math.min(100, Math.round(baseStiff + 6)),
      processCond: state.processCond
    });

    const modeDesc = curves.mode === 'brittle'
      ? tr('취성 파단 (과하중 시 변형 없이 즉시 파단)', 'Brittle Snap (breaks suddenly at overload)')
      : curves.mode === 'elastomer'
        ? tr('고탄성 신장 (크게 늘어난 뒤 탄성 복원)', 'Hyperelastic Stretch (high elongation & rebound)')
        : tr('연성 항복 (안전하게 휘어지며 충격 흡수 후 파단)', 'Ductile Yield (bends safely before break)');

    const warpTxt = sim.warpageRisk === 'high'
      ? tr('높음 (게이트 균형·보강 리브 설계 필수)', 'HIGH (Requires balanced gating & anti-warp ribs)')
      : sim.warpageRisk === 'medium'
        ? tr('보통 (표준 냉각 균일화 권장)', 'MEDIUM (Maintain uniform mold cooling)')
        : tr('낮음 (치수 안정성 우수)', 'LOW (High dimensional stability)');

    const approvedTags = Object.entries(sim.compliance)
      .filter(([, ok]) => ok)
      .map(([k]) => k)
      .join(', ') || tr('해당 없음', 'None');

    const root = document.getElementById('print-report-root');
    root.innerHTML = `
      <div style="border-bottom: 2.5px solid #0d7a6f; padding-bottom: 10px; margin-bottom: 14px; display:flex; justify-content:space-between; align-items:flex-end; gap:12px;">
        <div>
          <div style="font-size: 11px; font-weight: 700; color: #0d7a6f; letter-spacing: 0.04em; text-transform: uppercase;">
            ${tr('2단계 통합 기술 성적서 · 경영 요약 + 공장 작업지시서', '2-Tier Spec Sheet · Executive Summary + Factory Work-Order')}
          </div>
          <h1 style="font-size: 19px; font-weight: 800; margin: 2px 0 0;">MatLab Sim Pro v${APP_VERSION} — ${formatCompShort(sim.items)}</h1>
        </div>
        <div style="font-size: 11px; color: #475569; text-align: right;">
          <div>${tr('발행일시', 'Generated')}: ${nowStr}</div>
          <div>${tr('양산 준비도', 'Readiness')}: <strong>${sim.readinessScore}/100</strong> | AI ML: ${sim.mlCalibrated ? tr('활성', 'Active') : tr('순수 물리', 'Physics')}</div>
        </div>
      </div>

      <!-- TIER 1: EXECUTIVE & BUYER SUMMARY -->
      <div style="background: #f8fafc; border: 1px solid #cbd5e1; border-radius: 8px; padding: 10px 12px; margin-bottom: 14px;">
        <h2 style="font-size: 13px; font-weight: 800; margin: 0 0 8px; color: #0f172a;">
          [TIER 1] ${tr('비전문가 · 구매 · 기획 요약 (현실 감촉 & 부품 원가)', 'Executive & Buyer Summary (Everyday Feel & Piece Costing)')}
        </h2>
        <table>
          <tbody>
            <tr>
              <th style="width:22%;">${tr('표면 경도 체감', 'Surface Hardness Feel')}</th>
              <td style="width:28%;"><strong>${MatSim.realWorldExample('hardness', sim.props.hardness)}</strong></td>
              <th style="width:22%;">${tr(`부품 1개 중량 · 원가 (${pm.vol}cm³)`, `Part Weight & Cost (${pm.vol}cm³)`)}</th>
              <td style="width:28%;"><strong>${pm.grams} g/ea · ₩${pm.costEa.toLocaleString()}/ea</strong></td>
            </tr>
            <tr>
              <th>${tr('강성 · 휨 체감', 'Rigidity / Bend Feel')}</th>
              <td><strong>${MatSim.realWorldExample('stiffness', sim.props.stiffness)}</strong></td>
              <th>${tr(`원료 단가 · 배치(${batchKg}kg)`, `Resin Price · ${batchKg}kg Batch`)}</th>
              <td>₩${Math.round(sim.cost).toLocaleString()}/kg · ₩${Math.round(batchKg * sim.cost).toLocaleString()} (≈${estPcs.toLocaleString()} pcs)</td>
            </tr>
            <tr>
              <th>${tr('낙하 충격 · 파괴 거동', 'Drop Impact & Failure')}</th>
              <td>${MatSim.izodExample(sim.izod)} · ${modeDesc}</td>
              <th>${tr('탄소 발자국 · 인증', 'Carbon & Approvals')}</th>
              <td>${sim.co2} kgCO₂e/kg (${pm.co2G}g/ea) · <strong>${approvedTags}</strong></td>
            </tr>
          </tbody>
        </table>
      </div>

      <!-- TIER 2: COMPOUNDING & INJECTION FACTORY WORK-ORDER -->
      <h2 style="font-size: 13px; font-weight: 800; margin: 12px 0 4px; color: #0d7a6f;">
        [TIER 2-A] ${tr(`컴파운딩 배합 레시피 & 배치 BOM (기준: ${batchKg} kg)`, `Compounding Master Recipe & Batch BOM (${batchKg} kg)`)}
      </h2>
      <table>
        <thead>
          <tr>
            <th>${tr('원료명', 'Material')}</th>
            <th>${tr('상용 레퍼런스 그레이드', 'Commercial Reference Grade')}</th>
            <th>wt%</th>
            <th>vol%</th>
            <th>${tr('투입 중량(kg)', 'Batch Mass(kg)')}</th>
            <th>${tr('개별 원료 건조', 'Resin Drying')}</th>
            <th>${tr('소요 비용(₩)', 'Cost(₩)')}</th>
          </tr>
        </thead>
        <tbody>
          ${sim.items.map((it) => {
            const kg = +(it.weight * batchKg).toFixed(2);
            const dryCell = it.mat.dryTemp > 0 ? `${it.mat.dryTemp}°C × ${it.mat.dryHours}h` : '-';
            return `<tr><td><strong>${MatSim.matName(it.mat)}</strong></td><td>${MatSim.matGrade(it.mat) || '-'}</td><td>${(it.weight * 100).toFixed(1)}%</td><td>${((it.volFrac || it.weight) * 100).toFixed(1)}%</td><td>${kg}</td><td>${dryCell}</td><td>₩${Math.round(kg * it.mat.cost).toLocaleString()}</td></tr>`;
          }).join('')}
          <tr style="font-weight:700; background:#f8fafc;">
            <td>${tr('배치 합계', 'Batch Total')}</td>
            <td>${tr('밀도', 'Density')} ${sim.density.toFixed(3)} g/cm³</td>
            <td>100.0%</td>
            <td>100.0%</td>
            <td>${batchKg} kg</td>
            <td><strong>${sim.drying.text}</strong></td>
            <td>₩${Math.round(batchKg * sim.cost).toLocaleString()}</td>
          </tr>
        </tbody>
      </table>

      <h2 style="font-size: 13px; font-weight: 800; margin: 14px 0 4px; color: #0d7a6f;">
        [TIER 2-B] ${tr('사출·성형기 세팅 · 금형 수축률(MD/TD) · 양산 품질(Cpk) 지시서', 'Molding Machine Setup, Tooling Shrinkage (MD/TD) & QC Work-Order')}
      </h2>
      <table>
        <tbody>
          <tr>
            <th style="width:24%;">${tr('성형 공정 · 섬유 스펙', 'Molding Process & Fiber')}</th>
            <td style="width:26%;">${tr(pInfo.label, pInfo.labelEn)} · ${tr(oInfo.label, oInfo.labelEn)} · ${tr(fInfo.label, fInfo.labelEn)}</td>
            <th style="width:24%;">${tr('실린더 성형 온도 · 흐름성', 'Cylinder Temp & Melt Flow')}</th>
            <td style="width:26%;"><strong>${sim.procWindow[0]} ~ ${sim.procWindow[1]} °C</strong> (Flow ${sim.moldability}/100)</td>
          </tr>
          <tr>
            <th>${tr('필수 호퍼 사전 건조', 'Mandatory Hopper Drying')}</th>
            <td><strong>${sim.drying.needed ? `${sim.drying.tempC}°C × ${sim.drying.hours}h (Moisture < 0.05%)` : tr('사전 건조 불필요', 'No pre-drying required')}</strong></td>
            <th>${tr('안전 연속 사용 · 열변형(HDT)', 'Safe Use Temp & HDT')}</th>
            <td>≤ ${curves.safeMaxC}°C (HDT ${curves.hdtC}°C · ${sim.thermalCond} W/mK)</td>
          </tr>
          <tr>
            <th>${tr('금형 수축률 (흐름 MD / 직각 TD)', 'Mold Shrinkage (MD / TD)')}</th>
            <td><strong>MD ${sim.shrinkMD}% / TD ${sim.shrinkTD}%</strong> (Δ ${sim.shrinkDiff}%)</td>
            <th>${tr('사출 휨(Warpage) 위험도', 'Part Warpage Risk')}</th>
            <td><strong>${warpTxt}</strong></td>
          </tr>
          <tr>
            <th>${tr('1,000배치 가상 양산 품질(±2%)', '1,000-Batch Virtual QC (±2%)')}</th>
            <td colspan="3">
              ${tr('예상 합격률', 'Expected Yield')}: <strong>${qc.yieldPct}%</strong> |
              <strong>Cpk ${qc.cpk}</strong> (Cp ${qc.cp}) |
              ${tr('예상 불량률', 'Est. Defects')}: <strong>${qc.defectPpm.toLocaleString()} PPM</strong>
              (${tr('기준: 강성 ±6pt 허용오차', 'Basis: Stiffness ±6pt spec window')})
            </td>
          </tr>
        </tbody>
      </table>

      <h2 style="font-size: 13px; font-weight: 800; margin: 14px 0 4px; color: #0d7a6f;">
        [TIER 2-C] ${tr('ASTM / ISO 공학 물성 규격표', 'ASTM / ISO Engineering Property Specifications')}
      </h2>
      <table>
        <thead>
          <tr>
            <th>${tr('물성 항목', 'Property')}</th>
            <th>${tr('지수 (0~100)', 'Index (0–100)')}</th>
            <th>${tr('95% 신뢰구간', '95% CI')}</th>
            <th>${tr('공학 환산치 (ASTM/ISO)', 'Engineering Value (ASTM/ISO)')}</th>
            <th>${tr('현실 비교 기준', 'Real-World Benchmark')}</th>
          </tr>
        </thead>
        <tbody>
          ${MatSim.PROPS.map((p) => `<tr><td>${MatSim.propLabel(p)}</td><td>${sim.props[p.id]}</td><td>${sim.uncertainty ? '±' + sim.uncertainty[p.id] : '-'}</td><td><strong>${p.formatReal(sim.props[p.id], sim)}</strong></td><td>${MatSim.realWorldExample(p.id, sim.props[p.id], sim)}</td></tr>`).join('')}
          <tr><td>${tr('아이조드 충격강도 (Izod)', 'Notched Izod Impact')}</td><td>-</td><td>-</td><td><strong>${sim.izod} kJ/m²</strong></td><td>${MatSim.izodExample(sim.izod)}</td></tr>
        </tbody>
      </table>

      <h2 style="font-size: 13px; font-weight: 800; margin: 12px 0 4px;">
        ${tr('공정 시너지 및 현장 주의사항', 'Compounding Synergies & Shop-Floor Warnings')}
      </h2>
      <ul style="font-size: 11.5px; margin: 4px 0 10px 18px;">
        ${sim.synergies.map((s) => `<li>[${tr('시너지', 'Synergy')}] ${s}</li>`).join('')}
        ${sim.warnings.map((w) => `<li>[${tr('주의', 'Warning')}] ${w}</li>`).join('')}
        ${!sim.synergies.length && !sim.warnings.length ? `<li>${tr('특이 공정 경고 없음 — 표준 조건 작업 가능', 'No process warnings — ready for standard compounding/molding')}</li>` : ''}
      </ul>

      ${state.versions.length ? `
        <h2 style="font-size: 13px; font-weight: 800; margin: 12px 0 4px;">${tr('저장된 대안 버전 비교', 'Saved Alternative Versions')}</h2>
        <table>
          <thead><tr><th>${tr('버전', 'Version')}</th><th>${tr('조성', 'Blend')}</th><th>${tr('경도', 'Hard')}</th><th>${tr('강성', 'Stiff')}</th><th>${tr('유연', 'Flex')}</th><th>${tr('인장', 'Tens')}</th><th>${tr('내열', 'Heat')}</th><th>${tr('원가(₩/kg)', 'Cost')}</th><th>CO₂</th></tr></thead>
          <tbody>
            ${state.versions.map((v) => `<tr><td>${v.name}</td><td>${formatCompShort(v.mix)}</td><td>${v.props.hardness}</td><td>${v.props.stiffness}</td><td>${v.props.flexibility}</td><td>${v.props.tensile}</td><td>${v.props.thermal}</td><td>₩${v.cost.toLocaleString()}</td><td>${v.co2}</td></tr>`).join('')}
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
    const isPro = state.userMode === 'pro';
    const filters = [['all', tr('전체', 'All')], ...Object.keys(MatSim.CATEGORIES).map((k) => [k, MatSim.catBadge(k)])];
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
      const hay = `${m.name} ${m.nameEn || ''} ${m.grade || ''} ${m.gradeEn || ''} ${m.note || ''} ${m.noteEn || ''} ${(m.tags || []).join(' ')}`.toLowerCase();
      return hay.includes(q);
    });

    const desktopTable = !isPro
      ? `
        <table class="w-full text-xs text-left border-collapse">
          <thead>
            <tr class="border-b border-[var(--border)] text-[var(--muted-foreground)]">
              <th class="py-2 pr-3">${tr('소재명', 'Material')}</th>
              <th class="py-2 px-2">${tr('종류', 'Type')}</th>
              <th class="py-2 px-2">${tr('주요 특징', 'Key Trait')}</th>
              <th class="py-2 px-2">${tr('안전 인증', 'Safety')}</th>
              <th class="py-2 pl-2 text-right">${tr('단가 (₩/kg)', 'Cost (₩/kg)')}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--card-border)]">
            ${rows.map((m) => `
              <tr class="hover:bg-[var(--background)]">
                <td class="py-2.5 pr-3 font-semibold">${MatSim.matName(m)}</td>
                <td class="py-2.5 px-2 text-[var(--muted-foreground)]">${MatSim.catBadge(m.category)}</td>
                <td class="py-2.5 px-2 text-[var(--muted-foreground)]">${MatSim.matNote(m)}</td>
                <td class="py-2.5 px-2">
                  <div class="flex flex-wrap gap-1">${(m.tags || []).map((t) => `<span class="px-1.5 py-0.5 rounded bg-[var(--secondary)] text-[var(--secondary-foreground)] text-[11px] font-medium">${t}</span>`).join('')}</div>
                </td>
                <td class="py-2.5 pl-2 text-right font-mono font-semibold">₩${m.cost.toLocaleString()}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>
      `
      : `
        <table class="w-full text-xs text-left border-collapse min-w-[740px]">
          <thead>
            <tr class="border-b border-[var(--border)] text-[var(--muted-foreground)]">
              <th class="py-2 pr-2">${tr('소재명 / 그레이드', 'Material / Grade')}</th>
              <th class="py-2 px-1.5">${tr('인증', 'Tags')}</th>
              <th class="py-2 px-1.5 text-right">${tr('경도', 'Hard')}</th>
              <th class="py-2 px-1.5 text-right">${tr('강성', 'Stiff')}</th>
              <th class="py-2 px-1.5 text-right">${tr('유연', 'Flex')}</th>
              <th class="py-2 px-1.5 text-right">${tr('인장', 'Tens')}</th>
              <th class="py-2 px-1.5 text-right">${tr('내열', 'Heat')}</th>
              <th class="py-2 px-1.5 text-right">${tr('밀도', 'Dens')}</th>
              <th class="py-2 px-1.5 text-right">CO₂</th>
              <th class="py-2 pl-1.5 text-right">${tr('단가', 'Cost')}</th>
            </tr>
          </thead>
          <tbody class="divide-y divide-[var(--card-border)]">
            ${rows.map((m) => `
              <tr class="hover:bg-[var(--background)]">
                <td class="py-2 pr-2">
                  <div class="font-bold">${MatSim.matName(m)}</div>
                  <div class="text-[var(--muted-foreground)]">${MatSim.matGrade(m) || MatSim.matNote(m)} · ${tr('가공', 'Proc')} ${m.procTemp[0]}~${m.procTemp[1]}°C${m.dryTemp > 0 ? ` · ${tr('건조', 'Dry')} ${m.dryTemp}°C×${m.dryHours}h` : ''}</div>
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
      `;

    document.getElementById('lib-table-wrap').innerHTML = `
      <div class="hidden md:block overflow-x-auto">${desktopTable}</div>
      <div class="md:hidden divide-y divide-[var(--card-border)]">
        ${rows.map((m) => `
          <div class="py-3 first:pt-0 last:pb-0 space-y-1.5 text-xs">
            <div class="flex items-start justify-between gap-2">
              <div class="min-w-0">
                <div class="font-bold text-[var(--foreground)]">${MatSim.matName(m)}</div>
                <div class="text-[11px] text-[var(--muted-foreground)]">${isPro ? (MatSim.matGrade(m) || MatSim.matNote(m)) : MatSim.matNote(m)}</div>
              </div>
              <span class="font-mono font-semibold shrink-0">₩${m.cost.toLocaleString()}/kg</span>
            </div>
            ${isPro ? `
              <div class="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] font-mono text-[var(--muted-foreground)]">
                <span>${tr('밀도', 'Dens')} ${m.density.toFixed(2)}</span>
                <span>${tr('가공', 'Proc')} ${m.procTemp[0]}~${m.procTemp[1]}°C</span>
                ${m.dryTemp > 0 ? `<span>${tr('건조', 'Dry')} ${m.dryTemp}°C×${m.dryHours}h</span>` : ''}
                <span>${m.co2} CO₂</span>
              </div>
            ` : ''}
            <div class="flex flex-wrap gap-1">${(m.tags || []).map((t) => `<span class="px-1.5 py-0.5 rounded bg-[var(--secondary)] text-[var(--secondary-foreground)] text-[11px] font-medium">${t}</span>`).join('')}</div>
          </div>
        `).join('')}
      </div>
    `;
  }

  function updateCustomSliderHint(propId, val) {
    const p = MatSim.PROPS.find((x) => x.id === propId);
    const vEl = document.getElementById(`cm-val-${propId}`);
    if (vEl && p) vEl.textContent = `${val} (${p.formatReal(Number(val))})`;
    const bEl = document.getElementById(`cm-bench-${propId}`);
    if (bEl) bEl.textContent = `≈ ${MatSim.realWorldExample(propId, Number(val))}`;
  }

  function renderCustomFormSliders() {
    document.getElementById('cm-sliders').innerHTML = MatSim.PROPS.filter((p) => p.id !== 'lightweight')
      .map((p) => `
        <div class="space-y-1">
          <div class="flex justify-between gap-2">
            <span class="text-[var(--muted-foreground)] font-medium">${MatSim.propLabel(p)}</span>
            <span id="cm-val-${p.id}" class="font-mono font-bold text-right">55 (${p.formatReal(55)})</span>
          </div>
          <div id="cm-bench-${p.id}" class="text-[11px] text-[var(--primary)] truncate">≈ ${MatSim.realWorldExample(p.id, 55)}</div>
          <input id="cm-${p.id}" type="range" min="0" max="100" value="55"
            oninput="updateCustomSliderHint('${p.id}', this.value)" class="w-full cursor-pointer" />
        </div>
      `)
      .join('');
  }

  function handleAddCustomMaterial(e) {
    e.preventDefault();
    const name = document.getElementById('cm-name').value.trim();
    if (!name) return;
    const tags = Array.from(document.querySelectorAll('input[name="cm-tag"]:checked')).map((el) => el.value);
    const grade = document.getElementById('cm-grade').value.trim() || tr('사내 커스텀 그레이드', 'Custom Grade');
    const newMat = {
      id: 'custom_' + Date.now(),
      name,
      nameEn: name,
      short: name.slice(0, 8),
      shortEn: name.slice(0, 8),
      grade,
      gradeEn: grade,
      category: document.getElementById('cm-cat').value,
      density: Number(document.getElementById('cm-density').value) || 1.2,
      cost: Number(document.getElementById('cm-cost').value) || 12000,
      co2: Number(document.getElementById('cm-co2').value) || 3.0,
      procTemp: [180, 260],
      moistureSens: 0.15,
      izod: 35,
      kTherm: 0.20,
      shrinkPct: 0.70,
      flowScore: 72,
      dryTemp: 80,
      dryHours: 3,
      crystalline: false,
      tags,
      props: {
        hardness: Number(document.getElementById('cm-hardness').value),
        stiffness: Number(document.getElementById('cm-stiffness').value),
        flexibility: Number(document.getElementById('cm-flexibility').value),
        tensile: Number(document.getElementById('cm-tensile').value),
        thermal: Number(document.getElementById('cm-thermal').value)
      },
      note: '사용자 커스텀 등록 소재',
      noteEn: 'User-registered custom material'
    };
    MatSim.MATERIALS.push(newMat);
    if (MatSim.rebuildMaterialIndex) MatSim.rebuildMaterialIndex();
    persistCustomMaterials();
    e.target.reset();
    renderCustomFormSliders();
    renderPinMaterialSelect();
    renderLibrary();
    runOptimization();
    showToast(tr(`'${name}' 소재가 DB에 등록되었습니다.`, `Registered '${name}' to database.`));
  }

  function exportMaterialsCSV() {
    const headers = ['id', 'name', 'grade', 'category', 'density', 'cost', 'co2', 'hardness', 'stiffness', 'flexibility', 'tensile', 'thermal', 'tags'];
    const rows = MatSim.MATERIALS.map((m) => [
      m.id, MatSim.matName(m), MatSim.matGrade(m), m.category, m.density, m.cost, m.co2,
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
          nameEn: r.name,
          short: r.name.slice(0, 8),
          shortEn: r.name.slice(0, 8),
          grade: r.grade || 'TDS Import',
          gradeEn: r.grade || 'TDS Import',
          category: MatSim.CATEGORIES[r.category] ? r.category : 'matrix',
          density: Number(r.density) || 1.2,
          cost: Number(r.cost) || 10000,
          co2: Number(r.co2) || 3.5,
          procTemp: [180, 260],
          moistureSens: 0.15,
          izod: 30,
          kTherm: 0.20,
          shrinkPct: 0.70,
          flowScore: 72,
          dryTemp: 80,
          dryHours: 3,
          crystalline: false,
          tags: (r.tags || 'RoHS|REACH').split('|').map((s) => s.trim()).filter(Boolean),
          props: {
            hardness: MatSim.clamp(Number(r.hardness) || 50, 0, 100),
            stiffness: MatSim.clamp(Number(r.stiffness) || 50, 0, 100),
            flexibility: MatSim.clamp(Number(r.flexibility) || 50, 0, 100),
            tensile: MatSim.clamp(Number(r.tensile) || 50, 0, 100),
            thermal: MatSim.clamp(Number(r.thermal) || 50, 0, 100)
          },
          note: 'TDS CSV 임포트 소재',
          noteEn: 'Imported via TDS CSV'
        });
        added++;
      }
      if (added > 0) {
        if (MatSim.rebuildMaterialIndex) MatSim.rebuildMaterialIndex();
        persistCustomMaterials();
        renderPinMaterialSelect();
        renderLibrary();
        runOptimization();
        showToast(tr(`TDS CSV에서 ${added}종 소재를 추가했습니다.`, `Imported ${added} materials from TDS CSV.`));
      } else {
        showToast(tr('가져올 수 있는 유효한 소재 행(name 열 필수)이 없습니다.', 'No valid rows found ("name" column required).'));
      }
    };
    reader.readAsText(file);
    event.target.value = '';
  }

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
    showToast(tr('최신 릴리즈 확인 중...', 'Checking for updates...'));
    try {
      const resp = await fetch('https://api.github.com/repos/MinaryHub/material-simulator/releases/latest', {
        headers: { Accept: 'application/vnd.github+json' }
      });
      if (!resp.ok) throw new Error('HTTP ' + resp.status);
      const data = await resp.json();
      const latest = String(data.tag_name || '').replace(/^v/, '');
      if (!latest || compareSemver(latest, APP_VERSION) <= 0) {
        showToast(tr(`현재 최신 버전 (v${APP_VERSION})을 사용 중입니다.`, `You are on the latest version (v${APP_VERSION}).`));
        return;
      }

      const assets = Array.isArray(data.assets) ? data.assets : [];
      const apkAsset = assets.find((a) => a && typeof a.name === 'string' && a.name.endsWith('.apk'));

      if (window.AndroidBridge && typeof window.AndroidBridge.installUpdate === 'function' && apkAsset && apkAsset.browser_download_url) {
        const ok = window.confirm(
          tr(
            `새 버전 v${latest}이 출시되었습니다.\n기존 데이터를 유지한 채 바로 다운로드 및 업데이트할까요?`,
            `New version v${latest} is available.\nDownload and update in-place while keeping your data?`
          )
        );
        if (ok) {
          window.AndroidBridge.installUpdate(apkAsset.browser_download_url, apkAsset.name);
        }
      } else {
        showToast(tr(`새 버전 v${latest} 출시! GitHub Releases에서 다운로드하세요.`, `New release v${latest} available on GitHub Releases!`));
      }
    } catch (_) {
      showToast(tr(`오프라인 상태이거나 확인 불가 (현재 버전: v${APP_VERSION})`, `Offline or unable to check (current: v${APP_VERSION})`));
    }
  }

  Object.assign(global, {
    setUserMode,
    setProRecTab,
    setMixLowerTab,
    setMCChartTab,
    selectWizardOption,
    updateProConstraints,
    setPartVolume,
    setBehaviorCurveTab,
    applyConflictFix,
    selectTrioCard,
    toggleLang,
    setAppLang,
    toggleTermGuide,
    toggleQuickMenu,
    updateCustomSliderHint,
    checkAppUpdate,
    toggleMobileProcessBar,
    toggleTheme,
    switchTab,
    switchLabSubtab,
    scrollToSelectedRecipe,
    cycleWeight,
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

  function init() {
    let initTheme = 'light';
    try {
      initTheme = localStorage.getItem(STORAGE_KEYS.theme) ||
        (window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
    } catch (_) {}
    applyTheme(initTheme);
    MatSim.applyStaticI18n();
    updateThemeButtonLabel();
    renderVersionBadges();
    loadPersisted();
    if (MatSim.rebuildMaterialIndex) MatSim.rebuildMaterialIndex();
    if (state.wizardActive && MatSim.computeWizardProfile) {
      const prof = MatSim.computeWizardProfile(state.wizardAnswers);
      state.targets = { ...prof.targets };
      state.weights = { ...prof.weights };
      state.requiredCompliance = [...prof.compliance];
      state.partVolumeCm3 = prof.partVolumeCm3;
    }
    syncPartVolumeInputs();
    updateProcessSummaryText();
    initMCPropSelect();
    renderWizard();
    renderPresets();
    renderPinMaterialSelect();
    setInputUnitMode(state.userMode === 'pro' ? 'real' : 'index');
    renderConstraintFilters();
    renderCustomFormSliders();
    renderTermGuide();
    updateMLBadge();
    setMCChartTab('hist');
    const updateMobileBarVis = () => {
      const bar = document.getElementById('mobile-live-bar');
      const anchor = document.getElementById('easy-trio-section') || document.getElementById('rec-selected-anchor');
      if (!bar || !anchor) return;
      if (state.activeTab !== 'recommend') {
        bar.classList.add('hidden');
        return;
      }
      const rect = anchor.getBoundingClientRect();
      const anchorVisible = rect.top < window.innerHeight * 0.86;
      bar.classList.toggle('hidden', anchorVisible);
    };
    window.addEventListener('scroll', updateMobileBarVis, { passive: true });
    window.addEventListener('resize', updateMobileBarVis, { passive: true });

    setUserMode(state.userMode, true);
    switchTab('recommend');
    runOptimization();
    updateMobileBarVis();
    document.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        toggleTermGuide(false);
        toggleQuickMenu(false);
      }
    });
    document.addEventListener('click', (e) => {
      const pop = document.getElementById('quick-menu-popover');
      const btn = document.getElementById('quick-menu-btn');
      if (pop && !pop.classList.contains('hidden') && !pop.contains(e.target) && (!btn || !btn.contains(e.target))) {
        pop.classList.add('hidden');
      }
    });
  }

  init();
})(window);
