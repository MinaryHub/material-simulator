(function (global) {
  const MatSim = (global.MatSim = global.MatSim || {});
  const LANG_STORAGE_KEY = 'matlab_sim_lang_v2';

  function detectInitialLang() {
    try {
      const qs = new URLSearchParams(global.location ? global.location.search : '');
      const qLang = (qs.get('lang') || '').toLowerCase();
      if (qLang === 'ko' || qLang === 'en') return qLang;
    } catch (_) {}
    try {
      const saved = localStorage.getItem(LANG_STORAGE_KEY);
      if (saved === 'ko' || saved === 'en') return saved;
    } catch (_) {}
    try {
      const nav = (navigator.language || 'ko').toLowerCase();
      return nav.startsWith('ko') ? 'ko' : 'en';
    } catch (_) {
      return 'ko';
    }
  }

  MatSim.lang = detectInitialLang();
  MatSim.isEn = () => MatSim.lang === 'en';
  MatSim.tr = (ko, en) => (MatSim.lang === 'en' ? en : ko);

  const DICT = {
    ko: {
      app_subtitle: '역설계 · 파레토 최적화 · ML 실험 보정 · Monte Carlo 공차 · Mixture DOE · ESG/BOM',
      ml_active: 'ML 활성',
      btn_update_full: '업데이트 확인',
      btn_update_short: '업데이트',
      btn_pdf_full: 'PDF 리포트',
      btn_pdf_short: 'PDF',
      tab_1: '1. 역설계 · 파레토',
      tab_2: '2. 배합 랩 · BOM',
      tab_3: '3. 공차 · 민감도',
      tab_4: '4. ML 보정 · DOE',
      tab_5: '5. 버전 비교',
      tab_6: '6. 소재 DB · TDS',
      mnav_1: '역설계',
      mnav_2: '배합랩',
      mnav_3: '공차',
      mnav_4: 'ML·DOE',
      mnav_5: '버전',
      mnav_6: '소재DB',
      proc_short_title: '공정·환경',
      proc_full_title: '공정·환경 조건',
      proc_opt_inj: '사출 성형 (Injection)',
      proc_opt_ext: '압출 성형 (Extrusion)',
      proc_opt_cmp: '압축/프리프레그 (Compression)',
      proc_opt_fdm: '3D 프린팅 (FDM/FFF)',
      ori_opt_3d: '섬유 배향: 등방성 (3D)',
      ori_opt_2d: '섬유 배향: 평면 (2D)',
      ori_opt_1d: '섬유 배향: 단방향 (1D UD)',
      lbl_temp: '운용온도',
      lbl_hum: '상대습도',
      preset_heading: '개발 시나리오 프리셋',
      unit_index: '지수 (0~100)',
      unit_real: '실측 (ASTM/ISO)',
      target_heading: '목표 물리적 특성 설정',
      btn_reset: '초기화',
      constraints_heading: '원가 · 탄소(ESG) · 규제 제약 조건',
      lbl_max_mats: '최대 소재 수',
      opt_max_2: '최대 2종',
      opt_max_3: '최대 3종',
      opt_max_4: '최대 4종',
      lbl_max_cost: '단가 상한 (₩/kg)',
      opt_unlimited: '제한 없음',
      opt_cost_6k: '6,000원 이하',
      opt_cost_15k: '15,000원 이하',
      opt_cost_35k: '35,000원 이하',
      opt_cost_80k: '80,000원 이하',
      lbl_max_co2: '탄소 상한 (kgCO₂e)',
      opt_co2_25: '2.5 이하 (초저탄소)',
      opt_co2_45: '4.5 이하 (저탄소)',
      opt_co2_80: '8.0 이하 (표준)',
      lbl_compliance: '필수 규제 · 인증 조건',
      lbl_allowed_cats: '허용 소재군',
      chk_feasible: '공정 가능 배합만',
      chk_low_cost: '저원가 우선',
      chk_low_co2: '저탄소 우선',
      btn_reopt: '최적 배합 · 파레토 곡선 재탐색',
      selected_heading: '선택 배합 상세 분석',
      selected_sub: '파레토 점이나 후보 카드를 탭해 비교하세요',
      legend_target: '목표',
      legend_pred: '예측',
      pareto_heading: '파레토 프론티어 (Trade-off) 분석',
      pareto_sub: '최적해 곡선 위 각 점을 탭해 절충 배합을 선택하세요',
      pareto_m1: '적합도 vs 원가 (₩/kg)',
      pareto_m2: '강성 vs 유연성',
      pareto_m3: '경량성 vs 탄소발자국 (CO₂)',
      pareto_m4: '내열성 vs 원가 (₩/kg)',
      top_candidates: '상위 추천 후보 배합',
      mix_heading: '배합 구성 (최대 6종)',
      mix_sub: '질량 분율(%)을 조절해 물성 변화를 검증합니다',
      btn_norm: '100% 정규화',
      btn_baseline: '기준 저장',
      btn_save_ver: '버전 저장',
      lbl_mix_bar: '배합 비율 시각화',
      btn_add: '+ 추가',
      btn_copy_targets: '현재 물성으로 대체 배합 역탐색 →',
      btn_copy_json: 'JSON 복사',
      diag_heading: '상호작용 · 공정성 · 상용화제 자동 처방',
      bom_heading: '생산 배치 BOM 계산기',
      btn_bom_csv: 'BOM CSV (Excel) 다운로드',
      btn_print_pdf: '기술 성적서 PDF 인쇄',
      mix_pred_heading: '예측 물리적 특성 · ESG · 가공 조건',
      mix_detail_heading: '6대 핵심 물성 · 실측 공학 환산치',
      mc_heading: '양산 공차 시뮬레이션 설정',
      mc_sub: '배합 랩의 현재 배합을 대상으로 500회 Monte Carlo 검증',
      lbl_mc_prop: '검증 대상 물성',
      lbl_mc_ratio_tol: '원료 계량 허용 오차 (±%)',
      lbl_mc_temp_tol: '운용/공정 온도 편차 (±°C)',
      lbl_lsl: '규격 하한 (LSL)',
      lbl_usl: '규격 상한 (USL)',
      btn_mc_run: '500회 Monte Carlo 재실행',
      mc_hist_heading: '물성 분포 히스토그램 및 규격(LSL / USL) 판정',
      mc_tornado_heading: '민감도 토네이도 차트 (Tornado Sensitivity)',
      mc_tornado_sub: '어떤 원료의 계량 오차가 물성 변동에 가장 큰 영향을 미치는지 순위화합니다',
      ml_heading: 'Physics-Informed GP 머신러닝 보정',
      ml_sub: '실측 실험 데이터로 물리 모델 오차를 학습하고 95% 신뢰구간(±σ) 산출',
      chk_ml_enable: 'ML 보정 적용',
      btn_load_sample: '샘플 실측 8건 로드',
      btn_csv_import: 'CSV 임포트',
      btn_csv_export: 'CSV 내보내기',
      exp_form_title: '배합 랩의 현재 배합을 실측 데이터로 등록',
      ph_exp_label: '시편명 (예: LAB-09)',
      ph_exp_h: '실측 경도',
      ph_exp_s: '실측 강성',
      ph_exp_f: '실측 유연',
      ph_exp_t: '실측 인장',
      ph_exp_th: '실측 내열',
      btn_exp_add: '+ 등록·학습',
      doe_heading: '베이지안 Mixture DOE (다음 시편 실험 추천)',
      doe_sub: '최소 실험 횟수로 목표 물성에 도달할 다음 제작 배합 5건',
      btn_doe_csv: '실험계획표 CSV',
      lbl_doe_strategy: '탐색 전략 (활용 ↔ 탐험)',
      lbl_doe_exploit: '목표 근접 정밀 검증',
      lbl_doe_explore: '미탐색 영역·불확실성 해소',
      ver_heading: '배합 버전 관리 · 다중 시편 비교표',
      ver_sub: '여러 배합 대안(A/B/C안)을 저장하고 물성·원가·탄소를 비교하세요',
      ph_ver_name: '버전명 (예: 2차 시편-난연)',
      btn_ver_save: '+ 현재 저장',
      btn_ver_csv: '비교표 CSV',
      btn_pdf_print_short: 'PDF 인쇄',
      lib_heading: '상용 그레이드 소재 데이터베이스 (TDS)',
      lib_sub: '물성, 밀도, 단가, 탄소발자국(CO₂), 가공온도, 인증',
      btn_tds_upload: 'TDS CSV 업로드',
      btn_db_download: 'DB CSV 다운로드',
      ph_lib_search: '소재명, 그레이드, 인증(FDA, UL94) 검색...',
      cm_heading: '신규 소재 / 사내 그레이드 등록',
      cm_sub: '로컬 자동 저장 · 모든 엔진에 즉시 반영',
      lbl_cm_name: '소재명',
      ph_cm_name: '예: 바이오 나일론 PA11',
      lbl_cm_grade: '대표 그레이드 / 비고',
      ph_cm_grade: '예: Arkema Rilsan PA11',
      lbl_cm_cat: '분류',
      opt_cat_matrix: '고분자 수지',
      opt_cat_elastomer: '탄성체/고무',
      opt_cat_fiber: '강화 섬유',
      opt_cat_additive: '기능성 첨가제',
      lbl_cm_density: '밀도 (g/cm³)',
      lbl_cm_cost: '단가 (₩/kg)',
      lbl_cm_co2: '탄소 (kgCO₂e/kg)',
      btn_cm_add: '+ 커스텀 소재 등록',
      footer_engine: '완전 오프라인 복합재 시뮬레이션 엔진'
    },
    en: {
      app_subtitle: 'Inverse Design · Pareto Trade-off · GP ML Calibration · Monte Carlo Cpk · Mixture DOE · ESG/BOM',
      ml_active: 'ML Active',
      btn_update_full: 'Check Updates',
      btn_update_short: 'Update',
      btn_pdf_full: 'PDF Report',
      btn_pdf_short: 'PDF',
      tab_1: '1. Inverse · Pareto',
      tab_2: '2. Mixer Lab · BOM',
      tab_3: '3. Tolerance · Cpk',
      tab_4: '4. ML · DOE',
      tab_5: '5. Versions',
      tab_6: '6. Material DB',
      mnav_1: 'Design',
      mnav_2: 'Mixer',
      mnav_3: 'Cpk',
      mnav_4: 'ML·DOE',
      mnav_5: 'Ver',
      mnav_6: 'DB',
      proc_short_title: 'Process',
      proc_full_title: 'Process & Env',
      proc_opt_inj: 'Injection Molding',
      proc_opt_ext: 'Extrusion Molding',
      proc_opt_cmp: 'Compression / Prepreg',
      proc_opt_fdm: '3D Printing (FDM/FFF)',
      ori_opt_3d: 'Fiber Orient: Isotropic (3D)',
      ori_opt_2d: 'Fiber Orient: Planar (2D)',
      ori_opt_1d: 'Fiber Orient: Unidirectional (1D)',
      lbl_temp: 'Temp',
      lbl_hum: 'Humidity',
      preset_heading: 'Application Presets',
      unit_index: 'Index (0–100)',
      unit_real: 'SI Units (ASTM/ISO)',
      target_heading: 'Target Physical Properties',
      btn_reset: 'Reset',
      constraints_heading: 'Cost · Carbon (ESG) · Compliance Constraints',
      lbl_max_mats: 'Max Components',
      opt_max_2: 'Up to 2',
      opt_max_3: 'Up to 3',
      opt_max_4: 'Up to 4',
      lbl_max_cost: 'Max Cost (₩/kg)',
      opt_unlimited: 'No Limit',
      opt_cost_6k: '≤ ₩6,000',
      opt_cost_15k: '≤ ₩15,000',
      opt_cost_35k: '≤ ₩35,000',
      opt_cost_80k: '≤ ₩80,000',
      lbl_max_co2: 'Max CO₂ (kgCO₂e)',
      opt_co2_25: '≤ 2.5 (Ultra-low)',
      opt_co2_45: '≤ 4.5 (Low-carbon)',
      opt_co2_80: '≤ 8.0 (Standard)',
      lbl_compliance: 'Required Compliance & ESG',
      lbl_allowed_cats: 'Allowed Material Families',
      chk_feasible: 'Processable only',
      chk_low_cost: 'Prioritize low cost',
      chk_low_co2: 'Prioritize low CO₂',
      btn_reopt: 'Optimize Formulations & Pareto Front',
      selected_heading: 'Selected Formulation Analysis',
      selected_sub: 'Tap any Pareto point or candidate card to compare',
      legend_target: 'Target',
      legend_pred: 'Predicted',
      pareto_heading: 'Pareto Frontier (Trade-off) Analysis',
      pareto_sub: 'Tap points along the non-dominated curve to pick a trade-off',
      pareto_m1: 'Match Score vs Cost (₩/kg)',
      pareto_m2: 'Stiffness vs Flexibility',
      pareto_m3: 'Lightweight vs Carbon Footprint (CO₂)',
      pareto_m4: 'Thermal Resistance vs Cost (₩/kg)',
      top_candidates: 'Top Recommended Formulations',
      mix_heading: 'Blend Composition (up to 6)',
      mix_sub: 'Adjust mass fractions (%) to simulate composite behavior',
      btn_norm: 'Normalize 100%',
      btn_baseline: 'Set Baseline',
      btn_save_ver: 'Save Version',
      lbl_mix_bar: 'Composition Breakdown',
      btn_add: '+ Add',
      btn_copy_targets: 'Reverse-search alternatives from current properties →',
      btn_copy_json: 'Copy JSON',
      diag_heading: 'Synergy · Processability · Auto-Compatibilizer',
      bom_heading: 'Production Batch BOM Calculator',
      btn_bom_csv: 'Export BOM CSV (Excel)',
      btn_print_pdf: 'Print Technical PDF',
      mix_pred_heading: 'Predicted Properties · ESG · Processing',
      mix_detail_heading: '6 Core Properties & Engineering Units',
      mc_heading: 'Production Tolerance Simulation',
      mc_sub: '500-trial Monte Carlo verification for the active blend',
      lbl_mc_prop: 'Target Property',
      lbl_mc_ratio_tol: 'Dosing Tolerance (±%)',
      lbl_mc_temp_tol: 'Operating Temp Variation (±°C)',
      lbl_lsl: 'Lower Spec (LSL)',
      lbl_usl: 'Upper Spec (USL)',
      btn_mc_run: 'Run 500 Monte Carlo Trials',
      mc_hist_heading: 'Property Distribution & Spec (LSL / USL) Yield',
      mc_tornado_heading: 'Tornado Sensitivity Chart',
      mc_tornado_sub: 'Ranks which ingredient dosing error impacts property variance most',
      ml_heading: 'Physics-Informed GP ML Calibration',
      ml_sub: 'Learns residual error from lab data with 95% confidence intervals (±σ)',
      chk_ml_enable: 'Apply ML Calibration',
      btn_load_sample: 'Load 8 Sample Labs',
      btn_csv_import: 'Import CSV',
      btn_csv_export: 'Export CSV',
      exp_form_title: 'Log Active Blend as Measured Lab Specimen',
      ph_exp_label: 'Specimen ID (e.g. LAB-09)',
      ph_exp_h: 'Hardness',
      ph_exp_s: 'Stiffness',
      ph_exp_f: 'Flex',
      ph_exp_t: 'Tensile',
      ph_exp_th: 'Thermal',
      btn_exp_add: '+ Log & Train',
      doe_heading: 'Bayesian Mixture DOE (Next Lab Runs)',
      doe_sub: 'Designs 5 optimal next specimens to reach targets in minimal trials',
      btn_doe_csv: 'Export DOE Plan CSV',
      lbl_doe_strategy: 'Strategy (Exploit ↔ Explore)',
      lbl_doe_exploit: 'Refine near target',
      lbl_doe_explore: 'Explore uncertain space',
      ver_heading: 'Formulation Versions & Side-by-Side Comparison',
      ver_sub: 'Save candidate versions (A/B/C) to compare properties, cost, and CO₂',
      ph_ver_name: 'Version name (e.g. Trial 2 - FR)',
      btn_ver_save: '+ Save Current',
      btn_ver_csv: 'Export Comparison CSV',
      btn_pdf_print_short: 'Print PDF',
      lib_heading: 'Commercial Material Database (TDS)',
      lib_sub: 'Properties, density, cost, carbon footprint (CO₂), processing temp & compliance',
      btn_tds_upload: 'Import TDS CSV',
      btn_db_download: 'Export DB CSV',
      ph_lib_search: 'Search material, grade, compliance (FDA, UL94)...',
      cm_heading: 'Register Custom Material / Grade',
      cm_sub: 'Saved locally · immediately available across all engines',
      lbl_cm_name: 'Material Name',
      ph_cm_name: 'e.g. Bio-Nylon PA11',
      lbl_cm_grade: 'Representative Grade / Note',
      ph_cm_grade: 'e.g. Arkema Rilsan PA11',
      lbl_cm_cat: 'Category',
      opt_cat_matrix: 'Polymer Matrix',
      opt_cat_elastomer: 'Elastomer / Rubber',
      opt_cat_fiber: 'Reinforcing Fiber',
      opt_cat_additive: 'Functional Additive',
      lbl_cm_density: 'Density (g/cm³)',
      lbl_cm_cost: 'Cost (₩/kg)',
      lbl_cm_co2: 'Carbon (kgCO₂e/kg)',
      btn_cm_add: '+ Register Material',
      footer_engine: '100% Offline Composite Formulation Engine'
    }
  };

  function t(key, params) {
    let str = (DICT[MatSim.lang] && DICT[MatSim.lang][key]) || DICT.ko[key] || key;
    if (params) {
      for (const [k, v] of Object.entries(params)) {
        str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
      }
    }
    return str;
  }

  function applyStaticI18n() {
    if (typeof document === 'undefined') return;
    document.documentElement.lang = MatSim.lang;
    document.title = MatSim.tr(
      'MatLab Sim Pro v2.3.0 — 상용 소재 배합 · 역설계 · DOE 시뮬레이터',
      'MatLab Sim Pro v2.3.0 — Commercial Material Formulation & DOE Simulator'
    );
    document.querySelectorAll('[data-i18n]').forEach((el) => {
      const k = el.getAttribute('data-i18n');
      if (k) el.textContent = t(k);
    });
    document.querySelectorAll('[data-i18n-placeholder]').forEach((el) => {
      const k = el.getAttribute('data-i18n-placeholder');
      if (k) el.setAttribute('placeholder', t(k));
    });
    const langBtn = document.getElementById('lang-toggle');
    if (langBtn) {
      langBtn.textContent = MatSim.lang === 'ko' ? 'EN' : '한';
      langBtn.title = MatSim.lang === 'ko' ? 'Switch to English' : '한국어로 전환';
    }
  }

  function setLang(lang) {
    MatSim.lang = lang === 'en' ? 'en' : 'ko';
    try { localStorage.setItem(LANG_STORAGE_KEY, MatSim.lang); } catch (_) {}
    applyStaticI18n();
  }

  // Localized entity helpers
  MatSim.t = t;
  MatSim.setLang = setLang;
  MatSim.applyStaticI18n = applyStaticI18n;
  MatSim.matName = (m) => (m ? (MatSim.isEn() ? (m.nameEn || m.name) : m.name) : '');
  MatSim.matShort = (m) => (m ? (MatSim.isEn() ? (m.shortEn || m.short) : m.short) : '');
  MatSim.matGrade = (m) => (m ? (MatSim.isEn() ? (m.gradeEn || m.grade || '') : (m.grade || '')) : '');
  MatSim.matNote = (m) => (m ? (MatSim.isEn() ? (m.noteEn || m.note || '') : (m.note || '')) : '');
  MatSim.propLabel = (p) => (MatSim.isEn() ? p.en : p.label);
  MatSim.propDesc = (p) => (MatSim.isEn() ? (p.descEn || p.desc) : p.desc);
  MatSim.catLabel = (k) => {
    const c = MatSim.CATEGORIES && MatSim.CATEGORIES[k];
    return c ? (MatSim.isEn() ? c.labelEn : c.label) : k;
  };
  MatSim.catBadge = (k) => {
    const c = MatSim.CATEGORIES && MatSim.CATEGORIES[k];
    return c ? (MatSim.isEn() ? c.badgeEn : c.badge) : k;
  };
  MatSim.compLabel = (tag) => {
    const c = MatSim.COMPLIANCE_TAGS && MatSim.COMPLIANCE_TAGS[tag];
    return c ? (MatSim.isEn() ? c.labelEn : c.label) : tag;
  };
  MatSim.presetName = (pr) => (MatSim.isEn() ? (pr.nameEn || pr.name) : pr.name);
})(window);
