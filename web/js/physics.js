(function (global) {
  const MatSim = (global.MatSim = global.MatSim || {});
  const tr = (ko, en) => (MatSim.tr ? MatSim.tr(ko, en) : ko);

  const DEFAULT_PROCESS = {
    processType: 'injection',
    orientation: '3d',
    ambientTemp: 25,
    humidity: 50
  };

  const PROCESS_TYPES = {
    injection: { label: '사출 성형 (Injection)', labelEn: 'Injection Molding', stiffMod: 1.0, tensMod: 1.0, flexMod: 1.0 },
    extrusion: { label: '압출 성형 (Extrusion)', labelEn: 'Extrusion Molding', stiffMod: 1.03, tensMod: 1.02, flexMod: 1.02 },
    compression: { label: '압축 / 프리프레그 (Compression)', labelEn: 'Compression / Prepreg', stiffMod: 1.08, tensMod: 1.09, flexMod: 0.96 },
    fdm: { label: '3D 프린팅 (FDM/FFF)', labelEn: '3D Printing (FDM/FFF)', stiffMod: 0.93, tensMod: 0.87, flexMod: 0.88 }
  };

  const ORIENTATION_FACTORS = {
    '3d': { label: '등방성 (3D 랜덤)', labelEn: 'Isotropic (3D)', k: 0.68, fiberBoost: 1.0 },
    '2d': { label: '평면 배향 (2D 시트)', labelEn: 'Planar (2D Sheet)', k: 0.78, fiberBoost: 1.25 },
    '1d': { label: '단방향 배향 (1D UD)', labelEn: 'Unidirectional (1D UD)', k: 0.90, fiberBoost: 1.55 }
  };

  function simulatePhysicsRaw(items, processCond) {
    const clamp = MatSim.clamp;
    const proc = { ...DEFAULT_PROCESS, ...(processCond || {}) };

    const valid = items
      .map((it) => ({ mat: MatSim.getMaterialById(it.id), rawW: Number(it.weight) || 0 }))
      .filter((it) => it.mat && it.rawW > 0);

    if (valid.length === 0) {
      return {
        items: [],
        props: { hardness: 0, stiffness: 0, flexibility: 0, tensile: 0, thermal: 0, lightweight: 0 },
        izod: 0,
        density: 0,
        cost: 0,
        co2: 0,
        procWindow: [0, 0],
        compliance: { RoHS: false, REACH: false, FDA: false, 'UL94-V0': false, ECO: false },
        synergies: [],
        warnings: [tr('소재를 1개 이상 추가해 주세요.', 'Please add at least one material.')],
        compatAdvice: null,
        feasible: false
      };
    }

    const sumW = valid.reduce((a, b) => a + b.rawW, 0);
    const norm = valid.map((it) => ({ mat: it.mat, w: it.rawW / sumW }));

    let fMatrix = 0, fElastomer = 0, fFiber = 0, fAdditive = 0;
    const byId = {};
    for (const { mat, w } of norm) {
      byId[mat.id] = (byId[mat.id] || 0) + w;
      if (mat.category === 'matrix') fMatrix += w;
      else if (mat.category === 'elastomer') fElastomer += w;
      else if (mat.category === 'fiber') fFiber += w;
      else fAdditive += w;
    }
    const fBinder = fMatrix + fElastomer;
    const wCompat = byId.compatibilizer || 0;

    const invRho = norm.reduce((acc, { mat, w }) => acc + w / mat.density, 0);
    const density = 1 / invRho;
    const lightweight = MatSim.densityToLightweight(density);
    const cost = norm.reduce((acc, { mat, w }) => acc + w * mat.cost, 0);
    const co2 = norm.reduce((acc, { mat, w }) => acc + w * (mat.co2 || 3.5), 0);

    let linHard = 0, linStiff = 0, invStiff = 0;
    let linFlex = 0, logFlex = 0;
    let linTens = 0, linTherm = 0, linIzod = 0;
    let moistureFactor = 0;

    for (const { mat, w } of norm) {
      const p = mat.props;
      linHard += w * p.hardness;
      linStiff += w * p.stiffness;
      invStiff += w / Math.max(p.stiffness, 4);
      linFlex += w * p.flexibility;
      logFlex += w * Math.log(Math.max(p.flexibility, 2));
      linTens += w * p.tensile;
      linTherm += w * p.thermal;
      linIzod += w * (mat.izod || 20);
      moistureFactor += w * (mat.moistureSens || 0.1);
    }

    const reussStiff = 1 / invStiff;
    const geoFlex = Math.exp(logFlex);

    const ori = ORIENTATION_FACTORS[proc.orientation] || ORIENTATION_FACTORS['3d'];
    const oriLabel = tr(ori.label, ori.labelEn);
    let alphaStiff = ori.k;
    if (fFiber > 0.05 && fBinder >= 0.25) alphaStiff = Math.min(0.94, ori.k + 0.08);
    if (fElastomer > 0.45) alphaStiff = 0.50;

    let stiffness = alphaStiff * linStiff + (1 - alphaStiff) * reussStiff;
    let hardness = linHard;
    let flexibility = 0.62 * linFlex + 0.38 * geoFlex;
    let tensile = linTens;
    let thermal = linTherm;
    let izod = linIzod;

    if (fFiber > 0.30) {
      flexibility -= (fFiber - 0.30) * 18;
      izod *= 1 - Math.min(0.35, (fFiber - 0.30) * 0.6);
    }

    if (fElastomer > 0.35 && fMatrix > 0.15) {
      hardness -= Math.min(5, (fElastomer - 0.35) * 10);
    }

    const pMod = PROCESS_TYPES[proc.processType] || PROCESS_TYPES.injection;
    stiffness *= pMod.stiffMod;
    tensile *= pMod.tensMod;
    flexibility *= pMod.flexMod;

    const synergies = [];
    const warnings = [];
    let compatAdvice = null;

    if (fFiber >= 0.08 && fFiber <= 0.65 && fBinder >= 0.30) {
      const peak = Math.sin(((fFiber - 0.08) / 0.57) * Math.PI);
      const sBonus = +((3.5 + peak * 5.0) * ori.fiberBoost).toFixed(1);
      const tBonus = +((4.0 + peak * 6.0) * ori.fiberBoost).toFixed(1);
      const thBonus = +(2.0 + peak * 3.5).toFixed(1);
      stiffness += sBonus;
      tensile += tBonus;
      thermal += thBonus;
      synergies.push(
        tr(
          `섬유-매트릭스 복합 보강 시너지 [${oriLabel}] (강성 +${sBonus}, 인장 +${tBonus}, 내열 +${thBonus})`,
          `Fiber-matrix reinforcement synergy [${oriLabel}] (Stiffness +${sBonus}, Tensile +${tBonus}, Thermal +${thBonus})`
        )
      );
    }

    const wGraph = byId.graphene || 0;
    if (wGraph >= 0.01 && wGraph <= 0.09 && fBinder >= 0.40) {
      const gPeak = Math.sin((wGraph / 0.09) * Math.PI);
      const gBoost = +(4.0 + gPeak * 6.5).toFixed(1);
      stiffness += gBoost;
      tensile += gBoost;
      thermal += +(gBoost * 0.7).toFixed(1);
      hardness += +(gBoost * 0.5).toFixed(1);
      synergies.push(
        tr(
          `그래핀 최적 나노 분산 시너지 (강성·인장 +${gBoost})`,
          `Graphene optimal nano-dispersion synergy (Stiffness/Tensile +${gBoost})`
        )
      );
    } else if (wGraph > 0.12) {
      const pen = Math.min(22, (wGraph - 0.12) * 55);
      tensile -= pen;
      flexibility -= pen * 0.7;
      warnings.push(
        tr(
          '그래핀 함량이 12%를 초과하여 입자 응집(Agglomeration) 및 취성 위험이 높습니다.',
          'Graphene exceeds 12%, causing agglomeration and embrittlement risk.'
        )
      );
    }

    const wSilica = byId.silica || 0;
    if (wSilica >= 0.02 && wSilica <= 0.18 && fBinder >= 0.40) {
      const siPeak = Math.sin((wSilica / 0.18) * Math.PI);
      const hBoost = +(3.5 + siPeak * 5.0).toFixed(1);
      const thBoost = +(2.0 + siPeak * 4.0).toFixed(1);
      hardness += hBoost;
      thermal += thBoost;
      synergies.push(
        tr(
          `나노실리카 표면 경화 시너지 (경도 +${hBoost}, 내열 +${thBoost})`,
          `Nano-silica surface hardening synergy (Hardness +${hBoost}, Thermal +${thBoost})`
        )
      );
    } else if (wSilica > 0.25) {
      const pen = Math.min(18, (wSilica - 0.25) * 40);
      tensile -= pen;
      flexibility -= pen * 0.6;
      warnings.push(
        tr(
          '나노실리카 비율이 25%를 초과하여 점도 상승 및 분산 불량 위험이 있습니다.',
          'Nano-silica exceeds 25%, increasing melt viscosity and dispersion defects.'
        )
      );
    }

    const wPlastic = byId.plasticizer || 0;
    const toughenFrac = fElastomer + wPlastic;
    if (fMatrix >= 0.40 && toughenFrac >= 0.10 && toughenFrac <= 0.38) {
      const fBoost = +(4.0 + Math.sin(((toughenFrac - 0.10) / 0.28) * Math.PI) * 4.5).toFixed(1);
      flexibility += fBoost;
      izod += 14;
      synergies.push(
        tr(
          `매트릭스 강인화(Toughening) 효과 (유연성 +${fBoost}, 충격강도 향상)`,
          `Matrix toughening effect (Flexibility +${fBoost}, improved Izod impact)`
        )
      );
    }

    const wFR = byId.fr_ath || 0;
    if (wFR >= 0.15 && wFR <= 0.35) {
      thermal += 5.5;
      synergies.push(
        tr(
          '비할로겐 난연제(ATH/APP) 유효 함량 충족 → UL94 V-0 난연 등급 지원',
          'Effective halogen-free FR loading (ATH/APP) → supports UL94 V-0 rating'
        )
      );
    } else if (wFR > 0.40) {
      tensile -= 12;
      flexibility -= 10;
      warnings.push(
        tr(
          '난연제 비율이 40%를 초과하여 기계적 강도 및 성형 유동성이 저하됩니다.',
          'Flame retardant exceeds 40%, degrading mechanical strength & melt flow.'
        )
      );
    }

    const wSilicone = byId.silicone || 0;
    const wRigidPolar = (byId.epoxy || 0) + (byId.pc || 0) + (byId.pla || 0) + (byId.pa66 || 0);
    const wNonPolar = (byId.pp || 0) + (byId.rpp || 0) + (byId.epdm || 0);
    const wPolarFiberOrResin = (byId.gf || 0) + (byId.cnf || 0) + (byId.pa66 || 0) + (byId.pc || 0);

    const hasSiliconeMismatch = wSilicone >= 0.15 && wRigidPolar >= 0.20;
    const hasPolarMismatch = wNonPolar >= 0.20 && wPolarFiberOrResin >= 0.20;

    if (hasSiliconeMismatch || hasPolarMismatch) {
      if (wCompat >= 0.02 && wCompat <= 0.08) {
        tensile += 4.5;
        izod += 8;
        synergies.push(
          tr(
            `상용화제(${Math.round(wCompat * 100)}%) 계면 결합 개선 → 상분리 해소 및 인장 +4.5`,
            `Compatibilizer (${Math.round(wCompat * 100)}%) improves interfacial bonding → resolves phase separation (+4.5 Tensile)`
          )
        );
      } else {
        tensile -= 6.5;
        const reason = hasSiliconeMismatch
          ? tr('실리콘과 극성 경질 수지 간 상분리 경향', 'Phase separation between silicone and rigid polar resin')
          : tr('비극성 폴리올레핀(PP/EPDM)과 극성 수지/섬유 간 계면 접착 저하', 'Weak interfacial adhesion between non-polar polyolefin and polar resin/fiber');
        warnings.push(
          tr(
            `${reason}이 감지되었습니다. 상용화제(MAH-g / Silane) 4% 처방이 권장됩니다.`,
            `${reason}. Adding 4% compatibilizer (MAH-g / Silane) is recommended.`
          )
        );
        compatAdvice = { id: 'compatibilizer', recommendedPct: 4, reason };
      }
    } else if (wCompat > 0.10) {
      warnings.push(
        tr(
          '상용화제 비율이 10%를 초과했습니다. 통상 2~6%가 최적입니다.',
          'Compatibilizer exceeds 10% (optimal dosing is typically 2–6%).'
        )
      );
    }

    if (fBinder < 0.25) {
      const pen = (0.25 - fBinder) * 85;
      tensile -= pen;
      hardness -= pen * 0.4;
      warnings.push(
        tr(
          '바인더(수지/탄성체) 비율이 25% 미만으로 성형성 및 결합력이 급격히 저하됩니다.',
          'Binder (matrix/elastomer) is below 25%, severely hurting moldability & cohesion.'
        )
      );
    }
    if (wPlastic > 0.30) {
      thermal -= (wPlastic - 0.30) * 35;
      warnings.push(
        tr(
          '유연화제 함량이 30%를 초과하여 표면 블리딩(이행) 및 내열성 저하가 우려됩니다.',
          'Plasticizer exceeds 30%, risking surface bleeding and lower HDT.'
        )
      );
    }

    const hdtC = 40 + clamp(thermal, 0, 100) * 2.8;
    if (proc.ambientTemp > 35) {
      const tempRatio = (proc.ambientTemp - 25) / Math.max(30, hdtC - 25);
      if (tempRatio > 0.45) {
        const drop = clamp((tempRatio - 0.45) * 38, 0, 45);
        stiffness -= drop;
        hardness -= drop * 0.7;
        tensile -= drop * 0.65;
        flexibility += Math.min(12, drop * 0.35);
      }
      if (proc.ambientTemp > hdtC * 0.92) {
        warnings.push(
          tr(
            `작동 온도(${proc.ambientTemp}°C)가 예측 내열 한계(${Math.round(hdtC)}°C)에 근접/초과했습니다.`,
            `Operating temp (${proc.ambientTemp}°C) approaches/exceeds predicted HDT (${Math.round(hdtC)}°C).`
          )
        );
      }
    } else if (proc.ambientTemp < 0) {
      const coldDrop = clamp((0 - proc.ambientTemp) * 0.28, 0, 16);
      flexibility -= coldDrop;
      izod *= 1 - coldDrop * 0.015;
      stiffness += coldDrop * 0.2;
    }

    if (proc.humidity > 65 && moistureFactor > 0.15) {
      const humDelta = ((proc.humidity - 50) / 50) * moistureFactor * 12;
      stiffness -= humDelta;
      hardness -= humDelta * 0.6;
      flexibility += humDelta * 0.5;
    }

    const binders = norm.filter((x) => (x.mat.category === 'matrix' || x.mat.category === 'elastomer') && x.w >= 0.08);
    let procMin = 180, procMax = 260;
    if (binders.length > 0) {
      procMin = Math.max(...binders.map((b) => b.mat.procTemp[0]));
      procMax = Math.min(...binders.map((b) => b.mat.procTemp[1]));
      if (procMin > procMax) {
        const avgMin = Math.round(binders.reduce((a, b) => a + b.mat.procTemp[0] * b.w, 0) / binders.reduce((a, b) => a + b.w, 0));
        const avgMax = Math.round(binders.reduce((a, b) => a + b.mat.procTemp[1] * b.w, 0) / binders.reduce((a, b) => a + b.w, 0));
        warnings.push(
          tr(
            `모재 간 가공 온도 범위 불일치(${procMin}°C vs ${procMax}°C) — 열분해 방지를 위한 특수 공정이 필요합니다.`,
            `Processing temperature window mismatch (${procMin}°C vs ${procMax}°C) — special compounding required.`
          )
        );
        procMin = avgMin;
        procMax = avgMax;
      }
    }

    const hasAllTag = (tag) => norm.every(({ mat }) => (mat.tags || []).includes(tag));
    const ecoRatio = norm.reduce((acc, { mat, w }) => acc + ((mat.tags || []).includes('ECO') ? w : 0), 0);
    const v0Inherently = norm.every(({ mat }) => (mat.tags || []).includes('UL94-V0'));
    const compliance = {
      RoHS: hasAllTag('RoHS'),
      REACH: hasAllTag('REACH'),
      FDA: hasAllTag('FDA'),
      'UL94-V0': v0Inherently || (wFR >= 0.15 && (byId.pp || 0) + (byId.rpp || 0) < 0.75) || (byId.peek || 0) >= 0.60,
      ECO: ecoRatio >= 0.60
    };

    const props = {
      hardness: +clamp(hardness, 0, 100).toFixed(1),
      stiffness: +clamp(stiffness, 0, 100).toFixed(1),
      flexibility: +clamp(flexibility, 0, 100).toFixed(1),
      tensile: +clamp(tensile, 0, 100).toFixed(1),
      thermal: +clamp(thermal, 0, 100).toFixed(1),
      lightweight: +clamp(lightweight, 0, 100).toFixed(1)
    };

    return {
      items: norm.map(({ mat, w }) => ({ id: mat.id, mat, weight: w })),
      props,
      physicsProps: { ...props },
      uncertainty: null,
      mlCalibrated: false,
      izod: +clamp(izod, 2, 120).toFixed(1),
      density,
      cost,
      co2: +co2.toFixed(2),
      ecoRatio: Math.round(ecoRatio * 100),
      procWindow: [procMin, procMax],
      compliance,
      synergies,
      warnings,
      compatAdvice,
      feasible: warnings.length === 0
    };
  }

  function simulateBlend(items, processCond, skipML) {
    const base = simulatePhysicsRaw(items, processCond);
    if (!skipML && base.items.length > 0 && MatSim.mlModel && MatSim.mlModel.enabled && MatSim.mlModel.trained) {
      const pred = MatSim.predictMLResidual(base.items, base.props);
      if (pred) {
        base.props = pred.calibratedProps;
        base.uncertainty = pred.uncertainty;
        base.mlCalibrated = true;
      }
    }
    return base;
  }

  MatSim.DEFAULT_PROCESS = DEFAULT_PROCESS;
  MatSim.PROCESS_TYPES = PROCESS_TYPES;
  MatSim.ORIENTATION_FACTORS = ORIENTATION_FACTORS;
  MatSim.simulatePhysicsRaw = simulatePhysicsRaw;
  MatSim.simulateBlend = simulateBlend;
})(window);
