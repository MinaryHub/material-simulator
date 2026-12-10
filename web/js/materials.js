(function (global) {
  const MatSim = (global.MatSim = global.MatSim || {});
  const tr = (ko, en) => (MatSim.tr ? MatSim.tr(ko, en) : ko);

  function clamp(v, lo, hi) {
    return Math.max(lo, Math.min(hi, v));
  }

  function densityToLightweight(density) {
    return clamp(100 - ((density - 0.85) / 1.75) * 100, 0, 100);
  }

  function lightweightToDensity(score) {
    return 0.85 + ((100 - clamp(score, 0, 100)) / 100) * 1.75;
  }

  const CATEGORIES = {
    matrix: { label: '기본 플라스틱 (수지)', labelEn: 'Base Plastic (Matrix)', badge: '플라스틱', badgeEn: 'Plastic', desc: '형태를 이루는 기본 원료', descEn: 'Main structural base resin' },
    elastomer: { label: '고무 · 탄성체', labelEn: 'Rubber / Elastic', badge: '고무·탄성', badgeEn: 'Rubber', desc: '부드러운 감촉과 충격 흡수', descEn: 'Soft feel & shock absorption' },
    fiber: { label: '강화 섬유', labelEn: 'Strength Fiber', badge: '강화섬유', badgeEn: 'Fiber', desc: '단단함과 버티는 힘을 크게 보강', descEn: 'Dramatically boosts rigidity & strength' },
    additive: { label: '기능성 첨가제', labelEn: 'Helper Additive', badge: '첨가제', badgeEn: 'Additive', desc: '경도·난연·혼합 안정·유연성 조절', descEn: 'Tunes hardness, flame safety, bonding, or flex' }
  };

  const COMPLIANCE_TAGS = {
    RoHS: { label: 'RoHS (유해물질 Free)', labelEn: 'RoHS Safe', desc: '유해물질 제한 지침 충족', descEn: 'Restriction of Hazardous Substances' },
    REACH: { label: 'REACH (EU 안전)', labelEn: 'REACH Safe', desc: 'EU 화학물질 안전 등록 충족', descEn: 'EU Chemical Safety Compliant' },
    FDA: { label: 'FDA 피부·식품 안전', labelEn: 'FDA Skin/Food Safe', desc: '식품·피부 접촉 안전 등급', descEn: 'Food & Skin Contact Safe' },
    'UL94-V0': { label: 'UL94 V-0 (불에 잘 안 탐)', labelEn: 'UL94 V-0 Flame Safe', desc: '고난연 등급 충족 잠재력', descEn: 'Flame Retardant UL94 V-0 Capable' },
    ECO: { label: '친환경 (바이오·재생)', labelEn: 'ECO (Bio/Recycled)', desc: '바이오 유래 또는 재활용 원료', descEn: 'Bio-derived or Recycled Content' }
  };

  const CHART_COLORS = [
    'var(--chart-1)',
    'var(--chart-2)',
    'var(--chart-3)',
    'var(--chart-4)',
    'var(--chart-5)',
    'var(--chart-6)'
  ];

  const PROPS = [
    {
      id: 'hardness',
      label: '경도 (표면 단단함)',
      en: 'Hardness',
      unitLabel: 'Shore A/D',
      simple: '눌렀을 때 단단함 · 긁힘 저항',
      simpleEn: 'Surface firmness & scratch resistance',
      desc: '표면 압입 및 스크래치 저항성 (ASTM D2240)',
      descEn: 'Surface indentation & scratch resistance (ASTM D2240)',
      realMin: 15,
      realMax: 95,
      realStep: 1,
      toRealNum: (score) => +(15 + clamp(score, 0, 100) * 0.8).toFixed(1),
      fromRealNum: (real) => clamp(Math.round((Number(real) - 15) / 0.8), 0, 100),
      formatReal: (v) =>
        v < 45
          ? `Shore A ${Math.round(25 + v * 1.5)}`
          : `Shore D ${Math.round(35 + (v - 45) * 1.09)}`
    },
    {
      id: 'stiffness',
      label: '강성 (안 휘어짐)',
      en: 'Stiffness',
      unitLabel: 'GPa (탄성계수)',
      simple: '힘을 줬을 때 휘어지지 않고 버티는 힘',
      simpleEn: 'Resistance to bending under load (Rigidity)',
      desc: '인장·굴곡 탄성계수 (ISO 527 / ASTM D790)',
      descEn: 'Tensile & flexural modulus (ISO 527 / ASTM D790)',
      realMin: 0.01,
      realMax: 200,
      realStep: 0.5,
      toRealNum: (score) => +(0.005 * Math.pow(46000, clamp(score, 0, 100) / 100)).toFixed(2),
      fromRealNum: (real) => {
        const g = Math.max(0.005, Number(real) || 0.005);
        return clamp(Math.round((Math.log(g / 0.005) / Math.log(46000)) * 100), 0, 100);
      },
      formatReal: (v) => {
        const gpa = 0.005 * Math.pow(46000, clamp(v, 0, 100) / 100);
        return gpa < 1 ? `${Math.round(gpa * 1000)} MPa` : `${gpa.toFixed(gpa >= 20 ? 1 : 2)} GPa`;
      }
    },
    {
      id: 'flexibility',
      label: '유연성 (부드럽게 휨)',
      en: 'Flexibility',
      unitLabel: '% (늘어남)',
      simple: '부러지지 않고 구부러지거나 늘어나는 정도',
      simpleEn: 'How far it bends or stretches before snapping',
      desc: '파단 없이 굽히고 늘어나는 능력 (ASTM D638)',
      descEn: 'Elongation at break & bendability (ASTM D638)',
      realMin: 1,
      realMax: 600,
      realStep: 5,
      toRealNum: (score) => +(0.5 * Math.pow(1300, clamp(score, 0, 100) / 100)).toFixed(1),
      fromRealNum: (real) => {
        const pct = Math.max(0.5, Number(real) || 0.5);
        return clamp(Math.round((Math.log(pct / 0.5) / Math.log(1300)) * 100), 0, 100);
      },
      formatReal: (v) => {
        const pct = 0.5 * Math.pow(1300, clamp(v, 0, 100) / 100);
        const pfx = tr('늘어남 ', 'Stretch ');
        return pct < 10 ? `${pfx}${pct.toFixed(1)}%` : `${pfx}${Math.round(pct)}%`;
      }
    },
    {
      id: 'tensile',
      label: '인장강도 (당김 버팀)',
      en: 'Pull Strength',
      unitLabel: 'MPa (인장강도)',
      simple: '양쪽으로 당겼을 때 끊어지지 않는 힘',
      simpleEn: 'Max pulling force before tearing (Tensile)',
      desc: '최대 인장 파괴 응력 (ISO 527)',
      descEn: 'Ultimate tensile strength (ISO 527)',
      realMin: 5,
      realMax: 3000,
      realStep: 10,
      toRealNum: (score) => Math.round(5 * Math.pow(700, clamp(score, 0, 100) / 100)),
      fromRealNum: (real) => {
        const mpa = Math.max(5, Number(real) || 5);
        return clamp(Math.round((Math.log(mpa / 5) / Math.log(700)) * 100), 0, 100);
      },
      formatReal: (v) => {
        const mpa = 5 * Math.pow(700, clamp(v, 0, 100) / 100);
        return `${Math.round(mpa).toLocaleString()} MPa`;
      }
    },
    {
      id: 'thermal',
      label: '내열성 (열 견딤)',
      en: 'Heat Resistance',
      unitLabel: '°C (변형온도)',
      simple: '열에 녹거나 휘어지지 않고 버티는 온도',
      simpleEn: 'Max temp before softening under load (HDT)',
      desc: '열변형온도 HDT @0.45MPa (ISO 75)',
      descEn: 'Heat deflection temp HDT @0.45MPa (ISO 75)',
      realMin: 40,
      realMax: 320,
      realStep: 5,
      toRealNum: (score) => Math.round(40 + clamp(score, 0, 100) * 2.8),
      fromRealNum: (real) => clamp(Math.round((Number(real) - 40) / 2.8), 0, 100),
      formatReal: (v) => `${Math.round(40 + clamp(v, 0, 100) * 2.8)} °C`
    },
    {
      id: 'lightweight',
      label: '경량성 (가벼움)',
      en: 'Light Weight',
      unitLabel: 'g/cm³ (밀도)',
      simple: '같은 크기일 때 얼마나 가벼운지 (물=1.0)',
      simpleEn: 'How light it feels for its size (Water = 1.0)',
      desc: '비중이 낮아 가벼운 정도 (ISO 1183)',
      descEn: 'Low specific gravity / weight savings (ISO 1183)',
      realMin: 0.85,
      realMax: 2.6,
      realStep: 0.05,
      toRealNum: (score) => +lightweightToDensity(score).toFixed(2),
      fromRealNum: (real) => Math.round(densityToLightweight(Number(real) || 1.2)),
      formatReal: (v, sim) =>
        sim
          ? `${sim.density.toFixed(2)} g/cm³`
          : `${lightweightToDensity(v).toFixed(2)} g/cm³`
    }
  ];

  const BASE_MATERIALS = [
    {
      id: 'epoxy', name: '에폭시 수지 (Epoxy DGEBA)', nameEn: 'Epoxy Resin (DGEBA)', short: '에폭시', shortEn: 'Epoxy',
      grade: 'Kukdo YD-128 급', gradeEn: 'Kukdo YD-128 Class',
      category: 'matrix', density: 1.20, cost: 12000, co2: 5.8,
      procTemp: [80, 160], moistureSens: 0.15, izod: 8,
      tags: ['RoHS', 'REACH'],
      props: { hardness: 84, stiffness: 66, flexibility: 18, tensile: 58, thermal: 70 },
      note: '높은 경도·접착력·내화학성, 열경화성 복합재 표준 매트릭스',
      noteEn: 'High hardness, adhesion & chemical resistance; standard thermoset matrix'
    },
    {
      id: 'pc', name: '폴리카보네이트 (PC)', nameEn: 'Polycarbonate (PC)', short: 'PC', shortEn: 'PC',
      grade: 'LG LUPOY PC-1300 급', gradeEn: 'LG LUPOY PC-1300 Class',
      category: 'matrix', density: 1.20, cost: 6500, co2: 4.9,
      procTemp: [270, 310], moistureSens: 0.2, izod: 68,
      tags: ['RoHS', 'REACH', 'FDA'],
      props: { hardness: 70, stiffness: 58, flexibility: 52, tensile: 54, thermal: 64 },
      note: '내충격성과 치수안정성이 뛰어난 엔지니어링 플라스틱',
      noteEn: 'High impact strength & dimensional stability engineering thermoplastic'
    },
    {
      id: 'abs', name: 'ABS 수지 (고충격 그레이드)', nameEn: 'ABS Resin (High-Impact)', short: 'ABS', shortEn: 'ABS',
      grade: 'LG HI-121H 급', gradeEn: 'LG HI-121H Class',
      category: 'matrix', density: 1.05, cost: 3400, co2: 3.6,
      procTemp: [210, 250], moistureSens: 0.15, izod: 42,
      tags: ['RoHS', 'REACH'],
      props: { hardness: 66, stiffness: 55, flexibility: 44, tensile: 48, thermal: 48 },
      note: '우수한 사출 성형성과 표면 광택, 전자제품 외장 표준 소재',
      noteEn: 'Excellent injection moldability & gloss for consumer enclosures'
    },
    {
      id: 'pp', name: '폴리프로필렌 (PP Homo)', nameEn: 'Polypropylene (PP Homo)', short: 'PP', shortEn: 'PP',
      grade: 'Lotte J-150 급', gradeEn: 'Lotte J-150 Class',
      category: 'matrix', density: 0.90, cost: 2200, co2: 1.9,
      procTemp: [190, 240], moistureSens: 0.02, izod: 22,
      tags: ['RoHS', 'REACH', 'FDA'],
      props: { hardness: 54, stiffness: 46, flexibility: 62, tensile: 38, thermal: 44 },
      note: '초경량·저비용 범용 수지, 내화학·내피로성 우수',
      noteEn: 'Ultralight, low-cost commodity resin with strong fatigue resistance'
    },
    {
      id: 'rpp', name: '재생 폴리프로필렌 (PCR rPP)', nameEn: 'Recycled PP (PCR rPP)', short: '재생PP', shortEn: 'rPP',
      grade: 'PCR-85 친환경 급', gradeEn: 'PCR-85 Eco Class',
      category: 'matrix', density: 0.92, cost: 1900, co2: 0.75,
      procTemp: [190, 235], moistureSens: 0.05, izod: 18,
      tags: ['RoHS', 'REACH', 'ECO'],
      props: { hardness: 51, stiffness: 43, flexibility: 56, tensile: 34, thermal: 41 },
      note: '초저탄소(CO₂ 60%↓) 재생 수지, ESG/친환경 제품 핵심 모재',
      noteEn: 'Ultra-low-carbon (60% less CO₂) recycled resin for ESG products'
    },
    {
      id: 'pa66', name: '나일론 66 (PA66)', nameEn: 'Nylon 66 (PA66)', short: 'PA66', shortEn: 'PA66',
      grade: 'BASF Ultramid A3K 급', gradeEn: 'BASF Ultramid A3K Class',
      category: 'matrix', density: 1.14, cost: 5800, co2: 6.4,
      procTemp: [275, 300], moistureSens: 0.65, izod: 30,
      tags: ['RoHS', 'REACH'],
      props: { hardness: 72, stiffness: 60, flexibility: 46, tensile: 62, thermal: 76 },
      note: '내마모·내열·기계적 강도 균형, 흡습 시 강성 소폭 저하·유연성 증가',
      noteEn: 'Wear, heat & mechanical balance; slight moisture plasticization'
    },
    {
      id: 'peek', name: 'PEEK (슈퍼 엔프라)', nameEn: 'PEEK (Super Engineering)', short: 'PEEK', shortEn: 'PEEK',
      grade: 'Victrex 450G 급', gradeEn: 'Victrex 450G Class',
      category: 'matrix', density: 1.32, cost: 110000, co2: 14.5,
      procTemp: [370, 400], moistureSens: 0.04, izod: 26,
      tags: ['RoHS', 'REACH', 'FDA', 'UL94-V0'],
      props: { hardness: 88, stiffness: 72, flexibility: 34, tensile: 70, thermal: 95 },
      note: '초고내열·고유 난연(V-0)·고강성 항공/반도체/의료용 수지',
      noteEn: 'Ultra-high heat, inherent UL94 V-0 & stiffness for aero/semicon/med'
    },
    {
      id: 'pla', name: 'PLA (바이오 폴리머)', nameEn: 'PLA (Bio-Polymer)', short: 'PLA', shortEn: 'PLA',
      grade: 'NatureWorks 4032D 급', gradeEn: 'NatureWorks 4032D Class',
      category: 'matrix', density: 1.24, cost: 3800, co2: 1.3,
      procTemp: [185, 215], moistureSens: 0.35, izod: 6,
      tags: ['RoHS', 'REACH', 'FDA', 'ECO'],
      props: { hardness: 76, stiffness: 64, flexibility: 14, tensile: 48, thermal: 24 },
      note: '식물 유래 생분해 친환경 수지, 강성은 높으나 내열·충격성 낮음',
      noteEn: 'Plant-derived biodegradable resin; stiff but low heat/impact resistance'
    },
    {
      id: 'petg', name: 'PETG (글리콜 개질 PET)', nameEn: 'PETG Copolyester', short: 'PETG', shortEn: 'PETG',
      grade: 'SK ECOZEN 급', gradeEn: 'SK ECOZEN Class',
      category: 'matrix', density: 1.27, cost: 4200, co2: 2.6,
      procTemp: [220, 255], moistureSens: 0.22, izod: 35,
      tags: ['RoHS', 'REACH', 'FDA', 'ECO'],
      props: { hardness: 68, stiffness: 54, flexibility: 54, tensile: 50, thermal: 46 },
      note: '우수한 투명성·내화학성·식품접촉 안전성, 3D프린팅/패키징 다용도',
      noteEn: 'High clarity, chemical resistance & food-contact safety'
    },
    {
      id: 'tpu', name: 'TPU (열가소성 우레탄)', nameEn: 'TPU (Thermoplastic Urethane)', short: 'TPU', shortEn: 'TPU',
      grade: 'BASF Elastollan 1185A 급', gradeEn: 'BASF Elastollan 1185A Class',
      category: 'elastomer', density: 1.18, cost: 8500, co2: 4.4,
      procTemp: [195, 225], moistureSens: 0.25, izod: 92,
      tags: ['RoHS', 'REACH', 'FDA'],
      props: { hardness: 44, stiffness: 22, flexibility: 86, tensile: 46, thermal: 48 },
      note: '뛰어난 탄성 복원력·내마모성·내충격성, 보호 케이스/웨어러블 핵심',
      noteEn: 'Superior elastic recovery, abrasion & shock resistance'
    },
    {
      id: 'silicone', name: '실리콘 고무 (LSR/HTV)', nameEn: 'Silicone Rubber (LSR/HTV)', short: '실리콘', shortEn: 'Silicone',
      grade: 'Wacker Elastosil LR3003 급', gradeEn: 'Wacker Elastosil LR3003 Class',
      category: 'elastomer', density: 1.15, cost: 15000, co2: 5.2,
      procTemp: [120, 180], moistureSens: 0.02, izod: 85,
      tags: ['RoHS', 'REACH', 'FDA', 'UL94-V0'],
      props: { hardness: 24, stiffness: 10, flexibility: 95, tensile: 24, thermal: 88 },
      note: '극강의 유연성·고내열·생체적합성, 피부 접촉/고온 씰링 최적',
      noteEn: 'Extreme flexibility, wide thermal stability & biocompatibility'
    },
    {
      id: 'epdm', name: 'EPDM 탄성 고무', nameEn: 'EPDM Elastomer', short: 'EPDM', shortEn: 'EPDM',
      grade: 'Kumho KEP-270 급', gradeEn: 'Kumho KEP-270 Class',
      category: 'elastomer', density: 0.92, cost: 4200, co2: 2.7,
      procTemp: [150, 190], moistureSens: 0.02, izod: 88,
      tags: ['RoHS', 'REACH'],
      props: { hardness: 30, stiffness: 14, flexibility: 92, tensile: 28, thermal: 58 },
      note: '초경량·저비용 탄성체, 우수한 충격 흡수 및 옥외 내후성',
      noteEn: 'Ultralight, economical rubber with weather & impact resistance'
    },
    {
      id: 'cf', name: '탄소섬유 (Carbon Fiber T700)', nameEn: 'Carbon Fiber (T700)', short: '탄소섬유', shortEn: 'CF',
      grade: 'Toray T700S 12K 급', gradeEn: 'Toray T700S 12K Class',
      category: 'fiber', density: 1.76, cost: 48000, co2: 24.0,
      procTemp: [100, 420], moistureSens: 0.01, izod: 32,
      tags: ['RoHS', 'REACH', 'UL94-V0'],
      props: { hardness: 94, stiffness: 99, flexibility: 6, tensile: 99, thermal: 92 },
      note: '최고 수준의 비강성·비강도, 항공/드론 경량 구조재 핵심 보강재',
      noteEn: 'Unmatched specific modulus & tensile strength for structural composites'
    },
    {
      id: 'gf', name: '유리섬유 (E-Glass Fiber)', nameEn: 'Glass Fiber (E-Glass)', short: '유리섬유', shortEn: 'GF',
      grade: 'OCV Chopped Strand 급', gradeEn: 'OCV Chopped Strand Class',
      category: 'fiber', density: 2.54, cost: 4500, co2: 2.5,
      procTemp: [100, 420], moistureSens: 0.02, izod: 28,
      tags: ['RoHS', 'REACH', 'UL94-V0'],
      props: { hardness: 88, stiffness: 86, flexibility: 10, tensile: 84, thermal: 86 },
      note: '가성비 최고의 강성·내열 보강 섬유 (밀도 높음, 자동차/전기 표준)',
      noteEn: 'Best cost-performance stiffness & HDT reinforcement (higher density)'
    },
    {
      id: 'aramid', name: '아라미드 섬유 (Kevlar 49)', nameEn: 'Aramid Fiber (Kevlar 49)', short: '아라미드', shortEn: 'Aramid',
      grade: 'DuPont Kevlar 49 급', gradeEn: 'DuPont Kevlar 49 Class',
      category: 'fiber', density: 1.44, cost: 42000, co2: 18.0,
      procTemp: [100, 380], moistureSens: 0.12, izod: 78,
      tags: ['RoHS', 'REACH', 'UL94-V0'],
      props: { hardness: 80, stiffness: 90, flexibility: 22, tensile: 95, thermal: 90 },
      note: '방탄/고인성 섬유, 탄소섬유 대비 월등한 내충격·인열 저항',
      noteEn: 'Ballistic-grade toughness with high impact & tear resistance'
    },
    {
      id: 'cnf', name: '바이오 셀룰로오스 나노섬유 (CNF)', nameEn: 'Bio Cellulose Nanofiber (CNF)', short: '바이오CNF', shortEn: 'Bio-CNF',
      grade: 'Tempo-CNF 친환경 급', gradeEn: 'Tempo-CNF Eco Class',
      category: 'fiber', density: 1.50, cost: 18000, co2: 1.1,
      procTemp: [100, 230], moistureSens: 0.50, izod: 24,
      tags: ['RoHS', 'REACH', 'FDA', 'ECO'],
      props: { hardness: 78, stiffness: 84, flexibility: 18, tensile: 78, thermal: 52 },
      note: '초저탄소 식물성 나노 보강재, 친환경 바이오 복합재 경량 보강',
      noteEn: 'Ultra-low-carbon plant-derived nanofiber for bio-composites'
    },
    {
      id: 'silica', name: '나노 실리카 (Nano-Silica)', nameEn: 'Nano-Silica', short: '나노실리카', shortEn: 'SiO₂',
      grade: 'Evonik Aerosil R812 급', gradeEn: 'Evonik Aerosil R812 Class',
      category: 'additive', density: 2.20, cost: 28000, co2: 4.1,
      procTemp: [80, 450], moistureSens: 0.05, izod: 10,
      tags: ['RoHS', 'REACH', 'FDA', 'UL94-V0'],
      props: { hardness: 98, stiffness: 82, flexibility: 5, tensile: 50, thermal: 96 },
      note: '소량(3~15%) 첨가 시 표면 경도·내스크래치·내열성 시너지 극대화',
      noteEn: 'Small loading (3–15%) boosts surface hardness & thermal stability'
    },
    {
      id: 'graphene', name: '그래핀 나노시트 (Graphene)', nameEn: 'Graphene Nanoplatelets', short: '그래핀', shortEn: 'Graphene',
      grade: 'xGnP M-15 급', gradeEn: 'xGnP M-15 Class',
      category: 'additive', density: 2.10, cost: 350000, co2: 38.0,
      procTemp: [80, 450], moistureSens: 0.01, izod: 20,
      tags: ['RoHS', 'REACH', 'UL94-V0'],
      props: { hardness: 96, stiffness: 100, flexibility: 15, tensile: 100, thermal: 98 },
      note: '극소량(1~7%) 분산으로 강성·강도·열전도·차폐 성능 대폭 향상',
      noteEn: 'Trace loading (1–7%) yields dramatic modulus, strength & thermal synergy'
    },
    {
      id: 'plasticizer', name: '유연화제 / 내충격 개질제', nameEn: 'Bio-Plasticizer / Impact Modifier', short: '유연화제', shortEn: 'Modifier',
      grade: 'Bio-ATBC / POE-g-MAH 급', gradeEn: 'Bio-ATBC / POE-g-MAH Class',
      category: 'additive', density: 0.98, cost: 7200, co2: 2.1,
      procTemp: [100, 290], moistureSens: 0.08, izod: 80,
      tags: ['RoHS', 'REACH', 'FDA', 'ECO'],
      props: { hardness: 12, stiffness: 6, flexibility: 98, tensile: 16, thermal: 32 },
      note: '비프탈레이트 친환경 유연화제, 취성 완화 및 내충격성 향상',
      noteEn: 'Phthalate-free eco modifier reducing brittleness & boosting impact'
    },
    {
      id: 'fr_ath', name: '비할로겐 난연제 (ATH/APP)', nameEn: 'Halogen-Free Flame Retardant (ATH)', short: '난연제', shortEn: 'FR-ATH',
      grade: 'Nabaltec Apyral 40CD 급', gradeEn: 'Nabaltec Apyral 40CD Class',
      category: 'additive', density: 2.40, cost: 5200, co2: 1.6,
      procTemp: [80, 280], moistureSens: 0.04, izod: 12,
      tags: ['RoHS', 'REACH', 'UL94-V0'],
      props: { hardness: 82, stiffness: 70, flexibility: 8, tensile: 34, thermal: 92 },
      note: '15~30% 처방 시 UL94 V-0 난연 등급 확보 지원, 친환경 비할로겐계',
      noteEn: '15–30% loading enables halogen-free UL94 V-0 flame retardancy'
    },
    {
      id: 'compatibilizer', name: '상용화제 / 커플링제 (MAH-g / Silane)', nameEn: 'Compatibilizer (MAH-g / Silane)', short: '상용화제', shortEn: 'Compat.',
      grade: 'ExxonMobil Exxelor 급', gradeEn: 'ExxonMobil Exxelor Class',
      category: 'additive', density: 0.95, cost: 9800, co2: 2.9,
      procTemp: [120, 320], moistureSens: 0.05, izod: 55,
      tags: ['RoHS', 'REACH'],
      props: { hardness: 48, stiffness: 36, flexibility: 68, tensile: 44, thermal: 58 },
      note: '2~6% 소량 첨가로 이종 수지·섬유 계면 접착력 및 상분리 문제 해결',
      noteEn: '2–6% dosing fixes phase separation & improves fiber-matrix bonding'
    }
  ];

  const PRESETS = [
    {
      id: 'phone_case',
      name: '스마트폰 보호 케이스', nameEn: 'Phone Protective Case',
      desc: '표면 긁힘 저항 + 낙하 충격흡수 + 가벼움',
      descEn: 'Scratch-resistant surface + high drop flex + light',
      partVolumeCm3: 24,
      targets: { hardness: 58, stiffness: 38, flexibility: 74, tensile: 48, thermal: 50, lightweight: 84 },
      weights: { hardness: 2, stiffness: 1, flexibility: 3, tensile: 1, thermal: 0, lightweight: 2 },
      compliance: ['RoHS']
    },
    {
      id: 'dyson_bin',
      name: '투명 청소기 먼지통', nameEn: 'Clear Vacuum Dust Bin',
      desc: '단단하고 충격에 절대 안 깨지는 외장',
      descEn: 'Rigid, crystal-tough & shatter-proof housing',
      partVolumeCm3: 180,
      targets: { hardness: 71, stiffness: 58, flexibility: 52, tensile: 55, thermal: 62, lightweight: 79 },
      weights: { hardness: 2, stiffness: 2, flexibility: 2, tensile: 2, thermal: 1, lightweight: 1 },
      compliance: ['RoHS']
    },
    {
      id: 'power_drill',
      name: '전동드릴 하우징', nameEn: 'Power Drill Housing',
      desc: '높은 강성 + 낙하 충격 저항 + 내열 내구성',
      descEn: 'High stiffness + drop toughness + motor heat safety',
      partVolumeCm3: 145,
      targets: { hardness: 78, stiffness: 76, flexibility: 34, tensile: 74, thermal: 76, lightweight: 68 },
      weights: { hardness: 2, stiffness: 3, flexibility: 2, tensile: 3, thermal: 2, lightweight: 1 },
      compliance: ['RoHS']
    },
    {
      id: 'luggage_shell',
      name: '여행용 하드 캐리어', nameEn: 'Hard Suitcase Shell',
      desc: '초경량 + 찌그러져도 복원되는 고충격 탄성',
      descEn: 'Ultralight + dent-rebounding impact toughness',
      partVolumeCm3: 1650,
      targets: { hardness: 62, stiffness: 50, flexibility: 66, tensile: 52, thermal: 48, lightweight: 89 },
      weights: { hardness: 2, stiffness: 2, flexibility: 3, tensile: 2, thermal: 0, lightweight: 3 },
      compliance: ['RoHS']
    },
    {
      id: 'drone_frame',
      name: '초경량 드론 프레임', nameEn: 'Ultralight Drone Frame',
      desc: '금속 대체급 강성·인장강도 + 초경량',
      descEn: 'Metal-like stiffness & pull strength + ultralight',
      partVolumeCm3: 65,
      targets: { hardness: 84, stiffness: 90, flexibility: 18, tensile: 88, thermal: 75, lightweight: 72 },
      weights: { hardness: 2, stiffness: 3, flexibility: 1, tensile: 3, thermal: 1, lightweight: 3 },
      compliance: ['RoHS']
    },
    {
      id: 'wearable_strap',
      name: '피부안전 워치 스트랩', nameEn: 'Skin-Safe Watch Strap',
      desc: 'FDA 피부안전 + 부드러운 착용감 + 내한/내열',
      descEn: 'FDA skin-safe + soft wrist comfort + sweat/heat proof',
      partVolumeCm3: 14,
      targets: { hardness: 32, stiffness: 16, flexibility: 90, tensile: 32, thermal: 78, lightweight: 82 },
      weights: { hardness: 2, stiffness: 2, flexibility: 3, tensile: 1, thermal: 2, lightweight: 2 },
      compliance: ['FDA']
    },
    {
      id: 'kitchen_spatula',
      name: '오븐용 조리 주걱', nameEn: 'Oven Kitchen Spatula',
      desc: 'FDA 식품안전 + 220°C 고내열 + 유연한 끝단',
      descEn: 'FDA food-safe + 220°C cooking heat + flexible tip',
      partVolumeCm3: 38,
      targets: { hardness: 38, stiffness: 22, flexibility: 86, tensile: 34, thermal: 84, lightweight: 80 },
      weights: { hardness: 1, stiffness: 1, flexibility: 3, tensile: 1, thermal: 3, lightweight: 1 },
      compliance: ['FDA']
    },
    {
      id: 'auto_housing',
      name: '엔진룸 난연 커넥터', nameEn: 'Under-Hood FR Connector',
      desc: 'UL94 V-0 난연 + 240°C 고내열 + 치수 안정성',
      descEn: 'UL94 V-0 flame-safe + high heat + low shrinkage',
      partVolumeCm3: 28,
      targets: { hardness: 80, stiffness: 76, flexibility: 30, tensile: 72, thermal: 84, lightweight: 60 },
      weights: { hardness: 2, stiffness: 3, flexibility: 1, tensile: 2, thermal: 3, lightweight: 1 },
      compliance: ['RoHS', 'UL94-V0']
    },
    {
      id: 'flex_armor',
      name: '스포츠 보호대 기어', nameEn: 'Sport Protective Gear',
      desc: '높은 인장강도 + 유연한 굴곡 양립',
      descEn: 'High tear strength + flexible body-contour fit',
      partVolumeCm3: 95,
      targets: { hardness: 62, stiffness: 58, flexibility: 62, tensile: 76, thermal: 68, lightweight: 78 },
      weights: { hardness: 1, stiffness: 2, flexibility: 3, tensile: 3, thermal: 1, lightweight: 2 },
      compliance: ['RoHS']
    },
    {
      id: 'eco_packaging',
      name: '초저탄소 친환경 케이스', nameEn: 'Low-Carbon Eco Case',
      desc: '바이오·재생 원료 60%↑ + 저탄소 + 균형 강도',
      descEn: '60%+ Bio/Recycled content + ultra-low CO₂',
      partVolumeCm3: 45,
      targets: { hardness: 64, stiffness: 62, flexibility: 44, tensile: 52, thermal: 44, lightweight: 80 },
      weights: { hardness: 2, stiffness: 2, flexibility: 2, tensile: 2, thermal: 1, lightweight: 2 },
      compliance: ['ECO']
    }
  ];

  const SAMPLE_LAB_EXPERIMENTS = [
    {
      id: 'EXP-01', label: 'PC/TPU-70/30 시편', labelEn: 'PC/TPU-70/30 Specimen',
      items: [{ id: 'pc', weight: 70 }, { id: 'tpu', weight: 30 }],
      measured: { hardness: 63.5, stiffness: 47.0, flexibility: 68.5, tensile: 53.0, thermal: 58.0, lightweight: 81.2 }
    },
    {
      id: 'EXP-02', label: 'PA66/CF-70/30 시편', labelEn: 'PA66/CF-70/30 Specimen',
      items: [{ id: 'pa66', weight: 70 }, { id: 'cf', weight: 30 }],
      measured: { hardness: 81.0, stiffness: 83.5, flexibility: 24.5, tensile: 84.0, thermal: 86.5, lightweight: 75.5 }
    },
    {
      id: 'EXP-03', label: 'PP/GF-65/35 시편', labelEn: 'PP/GF-65/35 Specimen',
      items: [{ id: 'pp', weight: 65 }, { id: 'gf', weight: 35 }],
      measured: { hardness: 67.5, stiffness: 70.0, flexibility: 31.0, tensile: 64.5, thermal: 66.0, lightweight: 81.0 }
    },
    {
      id: 'EXP-04', label: 'Epoxy/CF/Silica-55/40/5 시편', labelEn: 'Epoxy/CF/SiO2-55/40/5',
      items: [{ id: 'epoxy', weight: 55 }, { id: 'cf', weight: 40 }, { id: 'silica', weight: 5 }],
      measured: { hardness: 93.5, stiffness: 91.0, flexibility: 10.5, tensile: 86.5, thermal: 89.0, lightweight: 67.8 }
    },
    {
      id: 'EXP-05', label: 'Silicone/TPU-75/25 시편', labelEn: 'Silicone/TPU-75/25',
      items: [{ id: 'silicone', weight: 75 }, { id: 'tpu', weight: 25 }],
      measured: { hardness: 29.0, stiffness: 13.5, flexibility: 94.0, tensile: 31.5, thermal: 79.0, lightweight: 82.4 }
    },
    {
      id: 'EXP-06', label: 'PC/Aramid/TPU-50/25/25 시편', labelEn: 'PC/Aramid/TPU-50/25/25',
      items: [{ id: 'pc', weight: 50 }, { id: 'aramid', weight: 25 }, { id: 'tpu', weight: 25 }],
      measured: { hardness: 68.0, stiffness: 64.5, flexibility: 53.5, tensile: 71.5, thermal: 71.0, lightweight: 77.6 }
    },
    {
      id: 'EXP-07', label: 'rPP/CNF/Modifier-70/20/10', labelEn: 'rPP/CNF/Modifier-70/20/10',
      items: [{ id: 'rpp', weight: 70 }, { id: 'cnf', weight: 20 }, { id: 'plasticizer', weight: 10 }],
      measured: { hardness: 56.0, stiffness: 54.5, flexibility: 55.0, tensile: 48.0, thermal: 45.5, lightweight: 91.5 }
    },
    {
      id: 'EXP-08', label: 'PEEK/CF/Graphene-65/32/3', labelEn: 'PEEK/CF/Graphene-65/32/3',
      items: [{ id: 'peek', weight: 65 }, { id: 'cf', weight: 32 }, { id: 'graphene', weight: 3 }],
      measured: { hardness: 95.5, stiffness: 96.5, flexibility: 18.0, tensile: 95.0, thermal: 98.5, lightweight: 65.5 }
    }
  ];

  // Calibrated real-world everyday benchmarks aligned with the engineering unit curves above
  const REAL_WORLD_BENCHMARKS = {
    hardness: [
      { max: 15, en: 'Silicone watch strap / gel insole', ko: '실리콘 시계줄 · 젤 깔창 수준' },
      { max: 30, en: 'Pencil eraser / sneaker outsole', ko: '지우개 · 운동화 밑창 수준' },
      { max: 44, en: 'Car tire tread / soft phone bumper', ko: '자동차 타이어 · 말랑한 폰 범퍼 수준' },
      { max: 57, en: 'Shopping cart wheel / flexible container lid', ko: '쇼핑카트 바퀴 · 유연한 반찬통 뚜껑 수준' },
      { max: 69, en: 'Hard phone case / soda bottle cap', ko: '하드 폰케이스 · 페트병 뚜껑 수준' },
      { max: 81, en: 'LEGO brick / construction hard hat', ko: '레고 블록 · 산업용 안전모 수준' },
      { max: 91, en: 'Bowling ball / bike helmet outer shell', ko: '볼링공 · 자전거 헬멧 외피 수준' },
      { max: 100, en: 'Ceramic coating / industrial epoxy floor', ko: '세라믹 코팅 · 고경도 에폭시 바닥 수준' }
    ],
    stiffness: [
      { max: 16, en: 'Rubber band / soft silicone tube', ko: '고무줄 · 말랑한 실리콘 튜브 수준' },
      { max: 32, en: 'Sneaker foam sole / soft TPU tool grip', ko: '운동화 쿠션 · 유연한 TPU 손잡이 수준' },
      { max: 47, en: 'Squeeze bottle / flexible plastic ruler', ko: '말랑한 튜브 용기 · 휘어지는 플라스틱 자 수준' },
      { max: 59, en: 'LEGO brick / laptop plastic body (ABS/PC)', ko: '레고 블록 · 노트북 플라스틱 외장 수준' },
      { max: 71, en: 'Hardwood plank / fiberglass fishing rod', ko: '단단한 원목 · 유리섬유 낚싯대 수준' },
      { max: 82, en: 'Power drill housing / reinforced skateboard', ko: '전동드릴 하우징 · 강화 보드 수준' },
      { max: 92, en: 'Aluminum bike frame (~70 GPa)', ko: '알루미늄 자전거 프레임 수준 (~70 GPa)' },
      { max: 100, en: 'Carbon racing frame / structural steel (~200 GPa)', ko: '카본 레이싱 프레임 · 구조용 강철 수준' }
    ],
    flexibility: [
      { max: 20, en: 'Ceramic mug / carbon plate (snaps if bent)', ko: '도자기 · 카본 판재 수준 (거의 안 휘어짐)' },
      { max: 38, en: 'Acrylic ruler / rigid epoxy (slight flex only)', ko: '아크릴 자 · 단단한 에폭시 수준 (살짝만 휨)' },
      { max: 55, en: 'Credit card / sturdy plastic clip', ko: '신용카드 · 단단한 플라스틱 클립 수준' },
      { max: 70, en: 'Zip tie / folding plastic lid hinge', ko: '케이블 타이 · 접히는 뚜껑 경첩 수준' },
      { max: 84, en: 'Flexible TPU phone case / sport strap', ko: '유연한 TPU 폰케이스 · 스포츠 밴드 수준' },
      { max: 100, en: 'Silicone band / rubber glove (stretches far)', ko: '실리콘 밴드 · 고무장갑처럼 쭉 늘어남' }
    ],
    tensile: [
      { max: 24, en: 'Silicone band / grocery bag film', ko: '실리콘 밴드 · 비닐봉지 필름 수준' },
      { max: 42, en: 'Water bottle / household plastic (30–70 MPa)', ko: '일반 플라스틱 · 생수병 수준 (30~70 MPa)' },
      { max: 58, en: 'Nylon climbing strap / reinforced gear', ko: '나일론 등산 스트랩 · 강화 플라스틱 부품 수준' },
      { max: 72, en: 'Aluminum 6061 / mild steel (~350 MPa)', ko: '알루미늄 6061 · 일반 연강 수준 (~350 MPa)' },
      { max: 86, en: 'Titanium / high-strength car body steel', ko: '티타늄 · 자동차 초고장력 강판 수준' },
      { max: 100, en: 'Aerospace carbon / Kevlar bulletproof fiber', ko: '항공용 카본 · 케블라 방탄 섬유 수준' }
    ],
    thermal: [
      { max: 15, en: 'Room temp / warm tap water (warps in hot car)', ko: '실내 상온 · 따뜻한 물 (여름 차 안 변형 주의)' },
      { max: 30, en: 'Boiling water (100°C) / dishwasher container', ko: '끓는 물(100°C) · 식기세척기 용기 수준' },
      { max: 48, en: 'Steam sterilizer / hot car dashboard (~150°C)', ko: '열탕 소독 · 뜨거운 차량 대시보드 수준' },
      { max: 66, en: 'Oven silicone mold / air-fryer housing (~200°C)', ko: '오븐 실리콘 몰드 · 에어프라이어 외장 수준' },
      { max: 84, en: 'Car engine bay / solder-safe connector (~250°C)', ko: '자동차 엔진룸 · 납땜 내열 커넥터 수준' },
      { max: 100, en: 'Aerospace PEEK / non-stick pan grade (~300°C)', ko: '항공·반도체 초고내열 · 프라이팬 코팅급' }
    ],
    lightweight: [
      { max: 29, en: 'Glass / aluminum heft (~2.3–2.7 g/cm³)', ko: '강화유리 · 알루미늄과 비슷한 묵직함' },
      { max: 54, en: 'Glass-filled part / magnesium alloy feel', ko: '유리섬유 복합재 · 마그네슘 합금 수준' },
      { max: 74, en: 'Carbon composite (~half the weight of aluminum)', ko: '카본 복합재 (알루미늄의 절반 무게)' },
      { max: 90, en: 'Standard light plastic (like water / LEGO)', ko: '물과 비슷한 가벼운 플라스틱 (레고 · 폰케이스)' },
      { max: 100, en: 'Floats on water! (like ice / bottle cap)', ko: '물에 뜰 만큼 가벼움 (얼음 · 페트병 뚜껑 수준)' }
    ]
  };

  function getRealWorldExample(propId, score, sim) {
    let val = clamp(Number(score) || 0, 0, 100);
    if (propId === 'lightweight' && sim && typeof sim.density === 'number') {
      val = densityToLightweight(sim.density);
    }
    const tiers = REAL_WORLD_BENCHMARKS[propId];
    if (!tiers) return { en: '', ko: '' };
    for (const tier of tiers) {
      if (val <= tier.max) return tier;
    }
    return tiers[tiers.length - 1];
  }

  function realWorldExample(propId, score, sim) {
    const ex = getRealWorldExample(propId, score, sim);
    return tr(ex.ko, ex.en);
  }

  function izodExample(izod) {
    const v = Number(izod) || 0;
    if (v < 10) return tr('아크릴·유리처럼 낙하 충격에 약함', 'Brittle like acrylic / glass');
    if (v < 25) return tr('일반 생활 플라스틱 수준', 'Standard household plastic');
    if (v < 50) return tr('여행용 캐리어 · ABS 수준', 'Tough suitcase shell (ABS)');
    if (v < 80) return tr('안전 고글 · 폴리카보네이트급', 'Safety goggles / PC shield');
    return tr('고무 범퍼 · 충격 흡수재급', 'Rubber bumper / shock absorber');
  }

  // Commercial-grade processing, drying, crystallinity & thermal constants per material ID
  const EXTRA_SPEC = {
    epoxy:          { kTherm: 0.22, shrinkPct: 0.45, flowScore: 76, dryTemp: 0,   dryHours: 0, crystalline: false },
    pc:             { kTherm: 0.20, shrinkPct: 0.60, flowScore: 62, dryTemp: 120, dryHours: 4, crystalline: false },
    abs:            { kTherm: 0.18, shrinkPct: 0.55, flowScore: 84, dryTemp: 80,  dryHours: 3, crystalline: false },
    pp:             { kTherm: 0.16, shrinkPct: 1.55, flowScore: 92, dryTemp: 0,   dryHours: 0, crystalline: true },
    rpp:            { kTherm: 0.16, shrinkPct: 1.60, flowScore: 86, dryTemp: 70,  dryHours: 2, crystalline: true },
    pa66:           { kTherm: 0.25, shrinkPct: 1.45, flowScore: 78, dryTemp: 80,  dryHours: 5, crystalline: true },
    peek:           { kTherm: 0.25, shrinkPct: 1.15, flowScore: 46, dryTemp: 150, dryHours: 3, crystalline: true },
    pla:            { kTherm: 0.13, shrinkPct: 0.40, flowScore: 88, dryTemp: 55,  dryHours: 4, crystalline: true },
    petg:           { kTherm: 0.20, shrinkPct: 0.45, flowScore: 80, dryTemp: 65,  dryHours: 4, crystalline: false },
    tpu:            { kTherm: 0.19, shrinkPct: 0.85, flowScore: 74, dryTemp: 90,  dryHours: 4, crystalline: false },
    silicone:       { kTherm: 0.24, shrinkPct: 2.20, flowScore: 68, dryTemp: 0,   dryHours: 0, crystalline: false },
    epdm:           { kTherm: 0.26, shrinkPct: 1.80, flowScore: 64, dryTemp: 0,   dryHours: 0, crystalline: false },
    cf:             { kTherm: 9.50, shrinkPct: 0.05, flowScore: 22, dryTemp: 0,   dryHours: 0, crystalline: false, conductive: true },
    gf:             { kTherm: 1.10, shrinkPct: 0.10, flowScore: 30, dryTemp: 0,   dryHours: 0, crystalline: false },
    aramid:         { kTherm: 0.04, shrinkPct: 0.08, flowScore: 24, dryTemp: 100, dryHours: 3, crystalline: false },
    cnf:            { kTherm: 0.45, shrinkPct: 0.20, flowScore: 34, dryTemp: 80,  dryHours: 4, crystalline: false },
    silica:         { kTherm: 1.40, shrinkPct: 0.05, flowScore: 28, dryTemp: 0,   dryHours: 0, crystalline: false },
    graphene:       { kTherm: 180.0, shrinkPct: 0.02, flowScore: 18, dryTemp: 0,  dryHours: 0, crystalline: false, conductive: true },
    plasticizer:    { kTherm: 0.15, shrinkPct: 0.90, flowScore: 98, dryTemp: 0,   dryHours: 0, crystalline: false },
    fr_ath:         { kTherm: 0.85, shrinkPct: 0.25, flowScore: 42, dryTemp: 0,   dryHours: 0, crystalline: false },
    compatibilizer: { kTherm: 0.18, shrinkPct: 0.80, flowScore: 90, dryTemp: 0,   dryHours: 0, crystalline: false }
  };

  // 3-Step Beginner Guided Wizard Configuration
  const WIZARD_STEPS = {
    useCase: [
      { id: 'indoor', label: '실내 외장·케이스', labelEn: 'Indoor Case / Body' },
      { id: 'drop',   label: '낙하·충격 보호',   labelEn: 'Drop & Impact Gear' },
      { id: 'skin',   label: '피부·식품 접촉',   labelEn: 'Skin / Food Safe' },
      { id: 'heat',   label: '고온·전장·난연',   labelEn: 'High Heat / Flame' },
      { id: 'frame',  label: '초경량 구조 프레임', labelEn: 'Structural Frame' }
    ],
    feel: [
      { id: 'soft',        label: '고무처럼 말랑함',     labelEn: 'Soft like Rubber' },
      { id: 'flex_tough',  label: '유연하고 질김',       labelEn: 'Bendy & Tough' },
      { id: 'hard_tough',  label: '단단하고 안 깨짐',    labelEn: 'Hard & Shatter-Proof' },
      { id: 'metal_stiff', label: '금속처럼 안 휘어짐',  labelEn: 'Rigid like Metal' }
    ],
    priority: [
      { id: 'balanced', label: '성능·원가 균형', labelEn: 'Balanced' },
      { id: 'low_cost', label: '최저 원가',      labelEn: 'Lowest Cost' },
      { id: 'lightest', label: '최소 무게',      labelEn: 'Lightest Weight' },
      { id: 'eco',      label: '친환경·저탄소',  labelEn: 'Eco / Low CO₂' }
    ]
  };

  function computeWizardProfile(ans) {
    const use = (ans && ans.useCase) || 'drop';
    const feel = (ans && ans.feel) || 'hard_tough';
    const prio = (ans && ans.priority) || 'balanced';

    // Base feel profiles (calibrated to real achievable composite combinations)
    const feelMap = {
      soft:        { targets: { hardness: 30, stiffness: 15, flexibility: 90, tensile: 30, thermal: 56, lightweight: 82 }, weights: { hardness: 2, stiffness: 2, flexibility: 3, tensile: 1, thermal: 1, lightweight: 2 } },
      flex_tough:  { targets: { hardness: 54, stiffness: 40, flexibility: 74, tensile: 50, thermal: 52, lightweight: 84 }, weights: { hardness: 2, stiffness: 1, flexibility: 3, tensile: 2, thermal: 1, lightweight: 2 } },
      hard_tough:  { targets: { hardness: 70, stiffness: 60, flexibility: 48, tensile: 58, thermal: 60, lightweight: 78 }, weights: { hardness: 2, stiffness: 2, flexibility: 2, tensile: 2, thermal: 1, lightweight: 2 } },
      metal_stiff: { targets: { hardness: 84, stiffness: 86, flexibility: 20, tensile: 84, thermal: 76, lightweight: 70 }, weights: { hardness: 2, stiffness: 3, flexibility: 1, tensile: 3, thermal: 2, lightweight: 2 } }
    };

    const base = feelMap[feel] || feelMap.hard_tough;
    const targets = { ...base.targets };
    const weights = { ...base.weights };
    const compliance = ['RoHS'];
    let partVolumeCm3 = 35;
    let ambientTemp = 25;
    let costPriority = false;
    let co2Priority = false;

    if (use === 'indoor') {
      partVolumeCm3 = 48;
      weights.thermal = 0;
    } else if (use === 'drop') {
      partVolumeCm3 = 32;
      targets.flexibility = clamp(targets.flexibility + 8, 22, 92);
      weights.flexibility = Math.max(weights.flexibility, 2);
    } else if (use === 'skin') {
      partVolumeCm3 = 20;
      if (!compliance.includes('FDA')) compliance.push('FDA');
      if (feel === 'metal_stiff') {
        targets.stiffness = 72;
        targets.tensile = 70;
      }
    } else if (use === 'heat') {
      partVolumeCm3 = 30;
      targets.thermal = Math.max(targets.thermal, 82);
      weights.thermal = 3;
      ambientTemp = 95;
      if (!compliance.includes('UL94-V0')) compliance.push('UL94-V0');
    } else if (use === 'frame') {
      partVolumeCm3 = 70;
      targets.stiffness = Math.max(targets.stiffness, 78);
      targets.tensile = Math.max(targets.tensile, 76);
      targets.lightweight = Math.max(targets.lightweight, 72);
      weights.stiffness = 3;
      weights.lightweight = 3;
    }

    if (prio === 'low_cost') {
      costPriority = true;
      targets.stiffness = Math.min(targets.stiffness, 80);
    } else if (prio === 'lightest') {
      targets.lightweight = clamp(targets.lightweight + 8, 72, 92);
      weights.lightweight = 3;
    } else if (prio === 'eco') {
      co2Priority = true;
      if (!compliance.includes('ECO') && use !== 'heat') compliance.push('ECO');
      if (use !== 'heat') {
        targets.thermal = Math.min(targets.thermal, 55);
        targets.stiffness = Math.min(targets.stiffness, 76);
      }
    }

    return {
      targets,
      weights,
      compliance,
      partVolumeCm3,
      ambientTemp,
      costPriority,
      co2Priority
    };
  }

  const MATERIALS = BASE_MATERIALS.map((m) => {
    const extra = EXTRA_SPEC[m.id] || { kTherm: 0.20, shrinkPct: 0.70, flowScore: 72, dryTemp: 0, dryHours: 0, crystalline: false };
    return {
      ...m,
      ...extra,
      props: { ...m.props },
      tags: [...m.tags],
      procTemp: [...m.procTemp]
    };
  });

  const matMap = new Map();
  function rebuildMaterialIndex() {
    matMap.clear();
    for (let i = 0; i < MATERIALS.length; i++) {
      matMap.set(MATERIALS[i].id, MATERIALS[i]);
    }
  }
  rebuildMaterialIndex();

  function getMaterialById(id) {
    let m = matMap.get(id);
    if (!m) {
      rebuildMaterialIndex();
      m = matMap.get(id);
    }
    return m;
  }

  MatSim.clamp = clamp;
  MatSim.densityToLightweight = densityToLightweight;
  MatSim.lightweightToDensity = lightweightToDensity;
  MatSim.CATEGORIES = CATEGORIES;
  MatSim.COMPLIANCE_TAGS = COMPLIANCE_TAGS;
  MatSim.CHART_COLORS = CHART_COLORS;
  MatSim.PROPS = PROPS;
  MatSim.REAL_WORLD_BENCHMARKS = REAL_WORLD_BENCHMARKS;
  MatSim.getRealWorldExample = getRealWorldExample;
  MatSim.realWorldExample = realWorldExample;
  MatSim.izodExample = izodExample;
  MatSim.WIZARD_STEPS = WIZARD_STEPS;
  MatSim.computeWizardProfile = computeWizardProfile;
  MatSim.MATERIALS = MATERIALS;
  MatSim.PRESETS = PRESETS;
  MatSim.SAMPLE_LAB_EXPERIMENTS = SAMPLE_LAB_EXPERIMENTS;
  MatSim.rebuildMaterialIndex = rebuildMaterialIndex;
  MatSim.getMaterialById = getMaterialById;
})(window);
