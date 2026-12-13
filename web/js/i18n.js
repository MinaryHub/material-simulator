(function (global) {
  const MatSim = (global.MatSim = global.MatSim || {});
  const LANG_STORAGE_KEY = 'matlab_sim_lang_v2';

  // English is the default language unless the user explicitly selected Korean or passed ?lang=ko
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
    return 'en';
  }

  MatSim.lang = detectInitialLang();
  MatSim.isEn = () => MatSim.lang === 'en';
  MatSim.tr = (ko, en) => (MatSim.lang === 'en' ? en : ko);

  const DICT = {
    en: {
      app_subtitle: 'Smart Material Blend Finder · Real-World Feel · Factory Quality & AI Lab',
      ml_active: 'AI Active',
      btn_guide_full: 'Guide',
      btn_guide_short: '?',
      btn_update_full: 'Check Updates',
      btn_update_short: 'Updates',
      btn_pdf_full: 'PDF Report',
      btn_pdf_short: 'PDF',
      btn_more: 'More',
      tab_1: 'Find',
      tab_2: 'Mix',
      tab_3: 'Verify',
      tab_4: 'Library',
      mnav_1: 'Find',
      mnav_2: 'Mix',
      mnav_3: 'Verify',
      mnav_4: 'Library',
      subtab_quality: 'Quality Check',
      subtab_ai: 'AI & DOE',
      subtab_compare: 'Compare',
      drawer_advanced: 'Process · Budget · Safety Filters',
      drawer_pareto: 'Trade-off Curve (Pareto Frontier)',
      drawer_custom_mat: '+ Add Material',
      btn_view_result: 'View Result ↓',
      easy_goal_heading: 'What are you making?',
      pro_goal_heading: 'Target & Constraints',
      preset_select_placeholder: 'Quick Example Product (10)...',
      easy_sliders_toggle: 'Adjust feel sliders manually',
      pro_rec_tab_overview: 'Overview',
      pro_rec_tab_curves: 'Curves',
      pro_rec_tab_pareto: 'Trade-off',
      mix_tab_feel: 'Feel Benchmarks',
      mix_tab_curves: 'Behavior Curves',
      mc_tab_hist: 'Batch Distribution',
      mc_tab_tornado: 'Ingredient Impact',
      mc_tol_drawer: 'Tolerances & Pass Limits (LSL/USL)',
      exp_drawer_add: '+ Log New Lab Test Result',
      menu_guide: 'Term & Unit Guide',
      menu_theme: 'Switch Theme',
      lbl_units: 'Units',
      lbl_batch: 'Batch',
      prio_tap_hint: 'Tap priority pill to cycle',
      proc_short_title: 'Molding',
      proc_full_title: 'Molding & Use Conditions',
      proc_opt_inj: 'Injection Molding (Standard Plastic)',
      proc_opt_ext: 'Extrusion (Tubes & Sheets)',
      proc_opt_cmp: 'Compression / Prepreg (Panels)',
      proc_opt_fdm: '3D Printing (FDM / FFF)',
      ori_opt_3d: 'Fiber: Random 3D (Even all ways)',
      ori_opt_2d: 'Fiber: Flat 2D (Sheet layers)',
      ori_opt_1d: 'Fiber: Aligned 1D (Strongest 1-way)',
      lbl_temp: 'Use Temp',
      lbl_hum: 'Humidity',
      preset_heading: 'Quick Product Presets',
      unit_index: 'Simple (0–100)',
      unit_real: 'Lab Units (ASTM/ISO)',
      target_heading: 'Target Feel & Performance',
      btn_reset: 'Reset',
      constraints_heading: 'Budget · Eco (CO₂) · Safety Rules',
      lbl_max_mats: 'Max Ingredients',
      opt_max_2: 'Up to 2',
      opt_max_3: 'Up to 3',
      opt_max_4: 'Up to 4',
      lbl_max_cost: 'Max Cost (₩/kg)',
      opt_unlimited: 'No Limit',
      opt_cost_6k: '≤ ₩6,000',
      opt_cost_15k: '≤ ₩15,000',
      opt_cost_35k: '≤ ₩35,000',
      opt_cost_80k: '≤ ₩80,000',
      lbl_max_co2: 'Max Carbon (kgCO₂e)',
      opt_co2_25: '≤ 2.5 (Ultra-low CO₂)',
      opt_co2_45: '≤ 4.5 (Low CO₂)',
      opt_co2_80: '≤ 8.0 (Standard)',
      lbl_compliance: 'Required Safety & Eco Standards',
      lbl_allowed_cats: 'Allowed Ingredient Types',
      chk_feasible: 'Easy to mold only',
      chk_low_cost: 'Prefer lower cost',
      chk_low_co2: 'Prefer lower CO₂',
      btn_reopt: 'Find Best Material Recipes',
      selected_heading: 'Selected Recipe Breakdown',
      selected_sub: 'Tap any dot on the chart or card below to compare feel, cost, and safety',
      legend_target: 'Target',
      legend_pred: 'Predicted',
      pareto_heading: 'Best Trade-off Chart (Pareto Curve)',
      pareto_sub: 'Each dot is an optimal compromise (e.g., higher strength vs. lower cost). Tap a dot to inspect it.',
      pareto_m1: 'Target Match vs Cost (₩/kg)',
      pareto_m2: 'Stiffness (Rigid) vs Flexibility (Bendy)',
      pareto_m3: 'Light Weight vs Carbon Footprint (CO₂)',
      pareto_m4: 'Heat Resistance vs Cost (₩/kg)',
      top_candidates: 'Top Recommended Recipes',
      mix_heading: 'Custom Recipe Mixer (up to 6)',
      mix_sub: 'Adjust ingredient ratios (%) to test how the material feels and performs',
      btn_norm: 'Auto-Balance 100%',
      btn_baseline: 'Pin Before',
      btn_save_ver: 'Save Version',
      lbl_mix_bar: 'Ingredient Mix Ratio',
      btn_add: '+ Add',
      btn_copy_targets: 'Find cheaper/cleaner alternatives with this same feel →',
      btn_copy_json: 'Copy JSON',
      diag_heading: 'Mixing Health & Auto Bonding Helper',
      diag_explain: 'Checks if ingredients separate when melted and suggests a bonding additive (compatibilizer) if needed.',
      bom_heading: 'Batch Recipe & Cost Sheet (BOM)',
      bom_explain: 'BOM (Bill of Materials): Exact ingredient weights and raw material cost for your target batch size.',
      btn_bom_csv: 'Download Cost Sheet CSV',
      btn_print_pdf: 'Print Spec Sheet PDF',
      mix_pred_heading: 'Predicted Feel · Safety · Molding Temp',
      mix_detail_heading: '6 Core Properties & Real-World Comparisons',
      mc_heading: 'Factory Production Stability Test',
      mc_sub: 'Runs 1,000 virtual factory batches (Monte Carlo) with weighing & temp errors to check defect risk',
      lbl_mc_prop: 'Property to Check',
      lbl_mc_ratio_tol: 'Weighing Error Tolerance (±%)',
      lbl_mc_temp_tol: 'Temp Swing During Use/Molding (±°C)',
      lbl_lsl: 'Min Pass Limit (LSL)',
      lbl_usl: 'Max Pass Limit (USL)',
      btn_mc_run: 'Re-run 1,000 Virtual Batches',
      mc_hist_heading: 'Batch Results Distribution (Pass / Fail Limits)',
      mc_hist_sub: 'Bars between the dashed Min (LSL) and Max (USL) lines pass quality inspection.',
      mc_tornado_heading: 'Which Ingredient Error Matters Most?',
      mc_tornado_sub: 'Longer bars mean small weighing mistakes in that ingredient cause bigger quality swings.',
      ml_heading: 'AI Calibration with Real Lab Data',
      ml_sub: 'Enter real lab test numbers so the AI corrects prediction error and shows an accuracy range (±σ)',
      chk_ml_enable: 'Use AI Calibration',
      btn_load_sample: 'Load 8 Sample Tests',
      btn_csv_import: 'Import CSV',
      btn_csv_export: 'Export CSV',
      exp_form_title: 'Log Active Recipe as a Real Lab Test Result',
      ph_exp_label: 'Test ID (e.g. LAB-09)',
      ph_exp_h: 'Hardness',
      ph_exp_s: 'Stiffness',
      ph_exp_f: 'Flex',
      ph_exp_t: 'Strength',
      ph_exp_th: 'Heat',
      btn_exp_add: '+ Save & Train AI',
      doe_heading: 'Smart Next-Test Planner (DOE)',
      doe_sub: 'Suggests the 5 best physical samples to make next so you hit your target in fewer lab trials',
      btn_doe_csv: 'Download Test Plan CSV',
      lbl_doe_strategy: 'Search Style (Safe vs. New Ideas)',
      lbl_doe_exploit: 'Fine-tune near target',
      lbl_doe_explore: 'Try untested combinations',
      ver_heading: 'Saved Recipes Side-by-Side Comparison',
      ver_sub: 'Save multiple options (Plan A / B / C) to compare feel, cost, and CO₂ in one table',
      ph_ver_name: 'Name (e.g. Option B - Eco)',
      btn_ver_save: '+ Save Active',
      btn_ver_csv: 'Export Table CSV',
      btn_pdf_print_short: 'Print PDF',
      lib_heading: 'Material Library (21 Commercial Grades)',
      lib_sub: 'Spec sheets (TDS): properties, weight, cost, carbon footprint, molding temp & safety approvals',
      btn_tds_upload: 'Import CSV',
      btn_db_download: 'Export CSV',
      ph_lib_search: 'Search material, grade, safety (FDA, UL94)...',
      cm_heading: 'Add Your Own Material',
      cm_sub: 'Saved on your device · instantly usable in all calculators',
      lbl_cm_name: 'Material Name',
      ph_cm_name: 'e.g. Bio-Nylon PA11',
      lbl_cm_grade: 'Product Grade / Notes',
      ph_cm_grade: 'e.g. Arkema Rilsan PA11',
      lbl_cm_cat: 'Type',
      opt_cat_matrix: 'Base Plastic (Matrix)',
      opt_cat_elastomer: 'Rubber / Elastic',
      opt_cat_fiber: 'Strength Fiber',
      opt_cat_additive: 'Helper Additive',
      lbl_cm_density: 'Density (g/cm³)',
      lbl_cm_cost: 'Cost (₩/kg)',
      lbl_cm_co2: 'Carbon (kgCO₂e/kg)',
      btn_cm_add: '+ Add Material',
      footer_engine: '100% Offline Material Blend Engine',
      guide_title: 'Plain-Language Term & Unit Guide',
      guide_sub: 'Quick everyday explanations of every material property and engineering term used in this app.',
      guide_close: 'Close',
      mode_easy: 'Easy',
      mode_pro: 'Pro',
      wiz_title: '3-Step Guided Material Finder',
      wiz_sub: 'Answer 3 everyday questions to auto-configure feel, safety & budget — or tap a product preset below.',
      wiz_q1: '1. Where is it used?',
      wiz_q2: '2. Desired hand feel?',
      wiz_q3: '3. Top priority?',
      trio_heading: '3 Smart Picks for Your Goal',
      pro_bar_title: 'Pro Inverse-Design & Part Costing',
      lbl_pin_mat: 'Lock Base Material (Pin)',
      opt_pin_none: 'Auto (Any Material)',
      lbl_max_fiber: 'Max Fiber Loading',
      opt_fib_20: '≤ 20% (High flow)',
      opt_fib_35: '≤ 35% (Standard screw)',
      opt_fib_50: '≤ 50% (Structural)',
      lbl_fiber_len: 'Fiber Aspect / Length',
      fiblen_short: 'Short Fiber (L/d≈20)',
      fiblen_lft: 'Long Fiber LFT (L/d≈80)',
      fiblen_cont: 'Continuous UD / Prepreg',
      lbl_part_vol: 'Part Volume (cm³)',
      curve_ss_tab: 'Bend vs. Snap Curve',
      curve_temp_tab: 'Heat Stiffness Curve'
    },
    ko: {
      app_subtitle: '스마트 소재 배합 찾기 · 현실 감촉 비교 · 양산 품질 & AI 랩',
      ml_active: 'AI 보정중',
      btn_guide_full: '용어',
      btn_guide_short: '?',
      btn_update_full: '업데이트 확인',
      btn_update_short: '업데이트',
      btn_pdf_full: 'PDF 성적서',
      btn_pdf_short: 'PDF',
      btn_more: '메뉴',
      tab_1: '찾기',
      tab_2: '배합',
      tab_3: '검증',
      tab_4: '소재',
      mnav_1: '찾기',
      mnav_2: '배합',
      mnav_3: '검증',
      mnav_4: '소재',
      subtab_quality: '양산 검사',
      subtab_ai: 'AI · 실험',
      subtab_compare: '저장 비교',
      drawer_advanced: '성형 공정 · 예산 · 안전 인증 필터',
      drawer_pareto: '성능 vs 원가 균형점 차트 (파레토)',
      drawer_custom_mat: '+ 새 원료 추가',
      btn_view_result: '결과 보기 ↓',
      easy_goal_heading: '어떤 소재를 찾으시나요?',
      pro_goal_heading: '목표 물성 · 역설계 조건',
      preset_select_placeholder: '예시 제품으로 바로 채우기 (10종)...',
      easy_sliders_toggle: '세부 감촉 슬라이더 직접 조절',
      pro_rec_tab_overview: '핵심 스펙',
      pro_rec_tab_curves: '거동 곡선',
      pro_rec_tab_pareto: '파레토',
      mix_tab_feel: '현실 감촉 비교',
      mix_tab_curves: '공학 거동 곡선',
      mc_tab_hist: '합격 분포 차트',
      mc_tab_tornado: '원료별 민감도',
      mc_tol_drawer: '오차 범위 · 합격 기준(LSL/USL) 설정',
      exp_drawer_add: '+ 새 실측 데이터 직접 입력',
      menu_guide: '쉬운 용어 가이드',
      menu_theme: '테마 전환 (라이트/다크)',
      lbl_units: '입력 단위',
      lbl_batch: '생산량',
      prio_tap_hint: '중요도 배지를 눌러 변경',
      proc_short_title: '성형조건',
      proc_full_title: '성형 · 사용 환경',
      proc_opt_inj: '사출 성형 (일반 플라스틱)',
      proc_opt_ext: '압출 성형 (튜브 · 판재)',
      proc_opt_cmp: '압축 / 프리프레그 (고강도 판재)',
      proc_opt_fdm: '3D 프린팅 (FDM / FFF)',
      ori_opt_3d: '섬유: 무작위 3D (모든 방향 균일)',
      ori_opt_2d: '섬유: 평면 배열 2D (판재형)',
      ori_opt_1d: '섬유: 한 방향 정렬 1D (최대 강성)',
      lbl_temp: '사용온도',
      lbl_hum: '습도',
      preset_heading: '제품별 빠른 프리셋',
      unit_index: '쉬운 점수 (0~100)',
      unit_real: '실험 단위 (ASTM/ISO)',
      target_heading: '원하는 감촉 · 성능 목표',
      btn_reset: '초기화',
      constraints_heading: '예산 · 친환경(CO₂) · 안전 인증 조건',
      lbl_max_mats: '최대 원료 수',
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
      lbl_compliance: '필수 안전 · 친환경 인증',
      lbl_allowed_cats: '사용할 원료 종류',
      chk_feasible: '성형 쉬운 배합만',
      chk_low_cost: '저원가 우선',
      chk_low_co2: '저탄소 우선',
      btn_reopt: '최적 소재 배합 다시 찾기',
      selected_heading: '선택한 배합 상세 보기',
      selected_sub: '차트의 점이나 아래 후보 카드를 눌러 감촉·원가·안전성을 비교하세요',
      legend_target: '목표',
      legend_pred: '예측',
      pareto_heading: '성능 vs 원가 균형점 차트 (파레토)',
      pareto_sub: '성능을 높이면 원가가 오르는 등 가장 유리한 타협점들을 점으로 보여줍니다. 점을 눌러 선택하세요.',
      pareto_m1: '목표 일치도 vs 원가 (₩/kg)',
      pareto_m2: '단단함(강성) vs 휘어짐(유연성)',
      pareto_m3: '가벼움(경량성) vs 탄소 배출 (CO₂)',
      pareto_m4: '열 견딤(내열성) vs 원가 (₩/kg)',
      top_candidates: '추천 배합 순위',
      mix_heading: '직접 배합 실험실 (최대 6종)',
      mix_sub: '원료 비율(%)을 조절하면 감촉·강도·원가가 실시간으로 바뀝니다',
      btn_norm: '합계 100% 맞추기',
      btn_baseline: '비교 기준 고정',
      btn_save_ver: '버전 저장',
      lbl_mix_bar: '원료 비율 구성',
      btn_add: '+ 추가',
      btn_copy_targets: '이 감촉과 비슷한 다른 배합 찾기 →',
      btn_copy_json: 'JSON 복사',
      diag_heading: '혼합 진단 · 층분리 방지제(상용화제) 자동 처방',
      diag_explain: '서로 잘 안 섞이는 원료가 있는지 확인하고, 필요 시 결합을 돕는 첨가제(상용화제)를 자동 추천합니다.',
      bom_heading: '생산 원료 소요량 · 원가표 (BOM)',
      bom_explain: 'BOM(자재명세서): 생산 목표 무게(kg)에 맞춰 원료별 필요 중량과 총 원재료비를 계산합니다.',
      btn_bom_csv: '원가표 CSV (엑셀) 저장',
      btn_print_pdf: '기술 성적서 PDF 인쇄',
      mix_pred_heading: '예측 감촉 · 안전 인증 · 성형 온도',
      mix_detail_heading: '6대 핵심 물성 & 현실 제품 수준 비교',
      mc_heading: '공장 양산 안정성 검사 (불량률 예측)',
      mc_sub: '원료 계량 오차와 온도 변화를 넣어 1,000번 가상 양산(Monte Carlo)하여 합격률과 불량률(PPM)을 계산합니다',
      lbl_mc_prop: '검사할 물성',
      lbl_mc_ratio_tol: '원료 계량 오차 범위 (±%)',
      lbl_mc_temp_tol: '작업/사용 온도 편차 (±°C)',
      lbl_lsl: '합격 최소 기준 (LSL)',
      lbl_usl: '합격 최대 기준 (USL)',
      btn_mc_run: '1,000회 가상 양산 다시 검사',
      mc_hist_heading: '1,000회 가상 생산 결과 분포 (합격 구간 판정)',
      mc_hist_sub: '점선으로 표시된 최소(LSL)~최대(USL) 기준 안에 들어오는 막대가 합격품입니다.',
      mc_tornado_heading: '어느 원료의 오차가 품질에 가장 큰 영향을 주나?',
      mc_tornado_sub: '막대가 길수록 그 원료를 조금만 잘못 계량해도 최종 물성이 크게 흔들립니다.',
      ml_heading: '실제 실험값으로 AI 예측 정확도 보정',
      ml_sub: '직접 측정한 시편 결과를 입력하면 AI가 오차를 학습해 예측을 보정하고 오차 범위(±σ)를 알려줍니다',
      chk_ml_enable: 'AI 보정 켜기',
      btn_load_sample: '샘플 실험 8건 불러오기',
      btn_csv_import: 'CSV 불러오기',
      btn_csv_export: 'CSV 저장',
      exp_form_title: '현재 배합의 실제 측정값 등록하기',
      ph_exp_label: '시편 이름 (예: LAB-09)',
      ph_exp_h: '실측 경도',
      ph_exp_s: '실측 강성',
      ph_exp_f: '실측 유연',
      ph_exp_t: '실측 인장',
      ph_exp_th: '실측 내열',
      btn_exp_add: '+ 등록 · AI 학습',
      doe_heading: '다음 시편 실험 자동 추천 (DOE)',
      doe_sub: '최소한의 시편만 만들어 목표 성능에 도달할 수 있도록 다음 실험 배합 5가지를 추천합니다',
      btn_doe_csv: '실험계획표 CSV 저장',
      lbl_doe_strategy: '추천 성향 (안전 개선 ↔ 새로운 탐색)',
      lbl_doe_exploit: '목표 근처 정밀 개선',
      lbl_doe_explore: '안 해본 조합 폭넓게 탐색',
      ver_heading: '저장한 배합 한눈에 비교하기',
      ver_sub: '여러 후보(A안/B안/C안)를 저장해 감촉·원가·탄소 배출을 나란히 비교하세요',
      ph_ver_name: '이름 (예: 2차 시편-친환경)',
      btn_ver_save: '+ 현재 배합 저장',
      btn_ver_csv: '비교표 CSV 저장',
      btn_pdf_print_short: 'PDF 인쇄',
      lib_heading: '소재 사전 (상용 원료 21종 물성표)',
      lib_sub: '원료별 감촉 점수, 무게(밀도), 단가, 탄소 배출, 성형 온도, 안전 인증 정보',
      btn_tds_upload: 'CSV 불러오기',
      btn_db_download: 'CSV 저장',
      ph_lib_search: '소재명, 제품명, 인증(FDA, UL94) 검색...',
      cm_heading: '내 원료 직접 추가하기',
      cm_sub: '기기에 자동 저장되며 모든 계산에 바로 사용됩니다',
      lbl_cm_name: '소재명',
      ph_cm_name: '예: 바이오 나일론 PA11',
      lbl_cm_grade: '제품 그레이드 / 메모',
      ph_cm_grade: '예: Arkema Rilsan PA11',
      lbl_cm_cat: '종류',
      opt_cat_matrix: '기본 플라스틱 (수지)',
      opt_cat_elastomer: '고무 · 탄성체',
      opt_cat_fiber: '강화 섬유',
      opt_cat_additive: '기능성 첨가제',
      lbl_cm_density: '밀도 (g/cm³)',
      lbl_cm_cost: '단가 (₩/kg)',
      lbl_cm_co2: '탄소 (kgCO₂e/kg)',
      btn_cm_add: '+ 원료 등록',
      footer_engine: '100% 오프라인 소재 배합 시뮬레이터',
      guide_title: '쉬운 용어 · 단위 설명서',
      guide_sub: '앱에 나오는 물성 수치와 공학 용어를 일상 예시로 쉽게 풀어 설명합니다.',
      guide_close: '닫기',
      mode_easy: '초보',
      mode_pro: '프로',
      wiz_title: '3단계 쉬운 소재 찾기 가이드',
      wiz_sub: '일상적인 질문 3개만 고르면 감촉·안전 인증·예산 목표가 자동으로 맞춰집니다.',
      wiz_q1: '1. 어디에 쓰나요?',
      wiz_q2: '2. 원하는 손끝 감촉은?',
      wiz_q3: '3. 가장 중요한 기준은?',
      trio_heading: '목표 맞춤 3대 핵심 추천',
      pro_bar_title: '전문가 역설계 제약 · 부품 단가 계산',
      lbl_pin_mat: '필수 고정 원료 (Pin)',
      opt_pin_none: '자동 (제한 없음)',
      lbl_max_fiber: '섬유 함량 상한',
      opt_fib_20: '20% 이하 (고유동)',
      opt_fib_35: '35% 이하 (표준 사출)',
      opt_fib_50: '50% 이하 (고강성)',
      lbl_fiber_len: '섬유 길이 (L/d)',
      fiblen_short: '단섬유 (L/d≈20)',
      fiblen_lft: '장섬유 LFT (L/d≈80)',
      fiblen_cont: '연속섬유 UD / 프리프레그',
      lbl_part_vol: '부품 체적 (cm³)',
      curve_ss_tab: '힘-늘어남 곡선',
      curve_temp_tab: '온도별 강성 유지율'
    }
  };

  const GLOSSARY = [
    {
      termEn: 'Hardness (Shore A / Shore D)',
      termKo: '경도 (Shore A / Shore D)',
      descEn: 'How hard the surface feels against scratching or poking. Shore A is for soft rubbers (eraser ≈ 60A, car tire ≈ 70A); Shore D is for firmer plastics (phone case ≈ 50D, LEGO ≈ 70D, bowling ball ≈ 80D).',
      descKo: '표면을 눌렀을 때 단단하고 긁힘을 버티는 정도입니다. 말랑한 고무는 Shore A(지우개 ≈ 60A, 타이어 ≈ 70A), 단단한 플라스틱은 Shore D(폰케이스 ≈ 50D, 레고 ≈ 70D, 볼링공 ≈ 80D)로 표기합니다.'
    },
    {
      termEn: 'Stiffness / Modulus (MPa / GPa)',
      termKo: '강성 · 탄성계수 (MPa / GPa)',
      descEn: 'How much force it takes to bend the part. Soft rubber is <30 MPa, LEGO/ABS plastic is ~2 GPa, hardwood is ~8 GPa, aluminum bike frames are ~70 GPa, and carbon racing frames exceed 100 GPa.',
      descKo: '힘을 줬을 때 휘어지지 않고 버티는 뻣뻣함입니다. 고무는 30 MPa 이하, 레고/ABS는 약 2 GPa, 원목은 약 8 GPa, 알루미늄 자전거는 약 70 GPa, 카본 레이싱 프레임은 100 GPa 이상입니다.'
    },
    {
      termEn: 'Flexibility / Elongation (%)',
      termKo: '유연성 · 파단신율 (%)',
      descEn: 'How far a material can bend or stretch before snapping. Ceramic/carbon snaps at 1–2%, a credit card flexes ~15%, a zip tie ~50%, and silicone rubber stretches 200–500%+.',
      descKo: '부러지지 않고 구부러지거나 늘어나는 한계입니다. 도자기·카본은 1~2%에서 부러지고, 신용카드는 ~15%, 케이블 타이는 ~50%, 실리콘 고무는 200~500% 이상 늘어납니다.'
    },
    {
      termEn: 'Tensile Strength (MPa)',
      termKo: '인장강도 (MPa)',
      descEn: 'Maximum pulling force before tearing apart. Household plastics are 30–70 MPa, 6061 aluminum is ~310 MPa, and aerospace carbon/Kevlar fibers reach 1,500–3,500 MPa.',
      descKo: '양쪽으로 잡아당겼을 때 끊어지지 않고 버티는 최대 힘입니다. 일반 플라스틱은 30~70 MPa, 알루미늄 6061은 ~310 MPa, 항공용 카본·방탄 섬유는 1,500~3,500 MPa에 달합니다.'
    },
    {
      termEn: 'Heat Resistance / HDT (°C)',
      termKo: '내열성 · 열변형온도 HDT (°C)',
      descEn: 'Temperature where the part starts softening under load. Boiling water is 100°C, baking silicone handles ~200°C, and car engine bay parts need ~240°C+.',
      descKo: '하중을 받은 상태에서 열 때문에 휘어지기 시작하는 온도입니다. 끓는 물이 100°C, 오븐 실리콘이 약 200°C, 자동차 엔진룸 부품은 약 240°C 이상이 필요합니다.'
    },
    {
      termEn: 'Impact Resistance (Izod, kJ/m²)',
      termKo: '충격 저항 (Izod, kJ/m²)',
      descEn: 'How well it survives sudden drops or hits without cracking. Brittle acrylic/PLA is <10, suitcase ABS is ~35–45, and safety-goggle polycarbonate is 60+.',
      descKo: '떨어뜨리거나 부딪혔을 때 깨지지 않는 정도입니다. 아크릴/PLA는 10 미만, 여행용 캐리어(ABS)는 35~45, 안전 고글(PC)은 60 이상입니다.'
    },
    {
      termEn: 'Bend vs. Snap Curve (Stress-Strain)',
      termKo: '힘-늘어남 곡선 (응력-변형률 · 연성 vs 취성)',
      descEn: 'Shows how a part fails when overloaded: Brittle materials rise steeply and snap without warning; Ductile plastics yield (bend) safely before breaking; Elastomers stretch far and bounce back.',
      descKo: '과한 힘을 받았을 때 부품이 어떻게 버티는지 보여줍니다. 취성 소재는 예고 없이 갑자기 부러지고, 연성 플라스틱은 먼저 휘어지며 충격을 흡수하며, 탄성체는 길게 늘어났다 복원됩니다.'
    },
    {
      termEn: 'MD/TD Directional Shrinkage, Warpage & Pre-Drying',
      termKo: '방향별 수축 편차 (MD/TD 휨) & 호퍼 사전 건조',
      descEn: 'Fibers align with melt flow (MD), shrinking much less along flow than across flow (TD). A large MD vs. TD gap can twist flat parts (warpage). Hygroscopic resins (PA66, PC, PETG, PLA) must be pre-dried before molding to prevent moisture bubbles.',
      descKo: '섬유가 수지 흐름 방향(MD)으로 정렬되면 직각 방향(TD)과 수축률 차이가 생겨 평평한 부품이 뒤틀릴(Warpage) 수 있습니다. 또한 수분을 흡수하는 수지(PA66, PC, PETG, PLA)는 성형 전 호퍼 건조를 해야 기포와 강도 저하를 막을 수 있습니다.'
    },
    {
      termEn: 'Pareto Trade-off Curve',
      termKo: '파레토 균형점 (Pareto)',
      descEn: 'The best possible compromise points. No other recipe beats a Pareto point on BOTH goals (like lower cost AND higher strength) at the same time.',
      descKo: '두 가지 목표(예: 원가는 낮추고 강도는 높이기)를 동시에 만족하는 가장 유리한 타협점들입니다. 이 곡선 위의 점보다 두 조건 모두 뛰어난 배합은 없습니다.'
    },
    {
      termEn: 'Bonding Helper (Compatibilizer)',
      termKo: '층분리 방지제 (상용화제)',
      descEn: 'Like soap mixing oil and water — adding 2–6% compatibilizer helps incompatible plastics or fibers bond tightly instead of peeling apart.',
      descKo: '물과 기름을 섞어주는 유화제처럼, 잘 안 섞이는 플라스틱이나 섬유 사이에 2~6% 넣어 층 분리와 강도 저하를 막는 첨가제입니다.'
    },
    {
      termEn: 'Cpk & LSL / USL (Quality Check)',
      termKo: '공정 안정성 (Cpk) & 합격 기준 (LSL/USL)',
      descEn: 'LSL/USL are your Min/Max acceptable limits. Cpk measures how safely production stays inside them: ≥1.33 = very stable factory quality, 1.0–1.33 = monitor closely, <1.0 = high defect risk.',
      descKo: 'LSL/USL은 합격 최소/최대 기준입니다. Cpk는 양산 시 그 기준 안에 얼마나 안정적으로 들어오는지 나타냅니다(1.33 이상 매우 안정, 1.0~1.33 주의, 1.0 미만 불량 위험).'
    },
    {
      termEn: 'AI Calibration (GP ML) & Next-Test Planner (DOE)',
      termKo: 'AI 실측 보정 (GP ML) & 실험 추천 (DOE)',
      descEn: 'AI Calibration learns from your real lab measurements to tighten predictions and estimate error (±σ). DOE (Design of Experiments) recommends which 5 physical samples to test next for fastest results.',
      descKo: 'AI 보정은 실제 시편 측정값으로 계산 오차를 줄이고 오차 범위(±σ)를 알려줍니다. DOE(실험계획법)는 가장 적은 실험 횟수로 목표에 도달할 다음 5가지 시편 조합을 추천합니다.'
    },
    {
      termEn: 'BOM & TDS',
      termKo: 'BOM (원가표) & TDS (소재 물성표)',
      descEn: 'BOM (Bill of Materials) lists exact kg and cost per ingredient for a production batch. TDS (Technical Data Sheet) is the supplier spec sheet for each raw material.',
      descKo: 'BOM은 생산 배치(예: 100kg)에 필요한 원료별 무게와 비용 표이고, TDS는 원료 제조사가 제공하는 공식 물성 규격서입니다.'
    }
  ];

  function t(key, params) {
    let str = (DICT[MatSim.lang] && DICT[MatSim.lang][key]) || DICT.en[key] || DICT.ko[key] || key;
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
      'MatLab Sim Pro — 쉬운 소재 배합 · 감촉 비교 · 원가 시뮬레이터',
      'MatLab Sim Pro — Material Blend Finder & Real-World Feel Simulator'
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
      langBtn.textContent = MatSim.lang === 'en' ? '한' : 'EN';
      langBtn.title = MatSim.lang === 'en' ? '한국어로 전환 (Switch to Korean)' : 'Switch to English (영어로 전환)';
    }
  }

  function setLang(lang) {
    MatSim.lang = lang === 'ko' ? 'ko' : 'en';
    try { localStorage.setItem(LANG_STORAGE_KEY, MatSim.lang); } catch (_) {}
    applyStaticI18n();
  }

  // Localized entity helpers
  MatSim.t = t;
  MatSim.GLOSSARY = GLOSSARY;
  MatSim.setLang = setLang;
  MatSim.applyStaticI18n = applyStaticI18n;
  MatSim.matName = (m) => (m ? (MatSim.isEn() ? (m.nameEn || m.name) : m.name) : '');
  MatSim.matShort = (m) => (m ? (MatSim.isEn() ? (m.shortEn || m.short) : m.short) : '');
  MatSim.matGrade = (m) => (m ? (MatSim.isEn() ? (m.gradeEn || m.grade || '') : (m.grade || '')) : '');
  MatSim.matNote = (m) => (m ? (MatSim.isEn() ? (m.noteEn || m.note || '') : (m.note || '')) : '');
  MatSim.propLabel = (p) => (MatSim.isEn() ? p.en : p.label);
  MatSim.propDesc = (p) => (MatSim.isEn() ? (p.descEn || p.desc) : p.desc);
  MatSim.propSimple = (p) => (MatSim.isEn() ? (p.simpleEn || p.descEn || p.desc) : (p.simple || p.desc));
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
