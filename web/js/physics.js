(function (global) {
  const MatSim = (global.MatSim = global.MatSim || {});
  const tr = (ko, en) => (MatSim.tr ? MatSim.tr(ko, en) : ko);

  const DEFAULT_PROCESS = {
    processType: 'injection',
    orientation: '3d',
    fiberLength: 'short',
    ambientTemp: 25,
    humidity: 50
  };

  const PROCESS_TYPES = {
    injection: { label: '사출 성형', labelEn: 'Injection Molding', stiffMod: 1.0, tensMod: 1.0, flexMod: 1.0, flowReq: 52 },
    extrusion: { label: '압출 성형', labelEn: 'Extrusion', stiffMod: 1.03, tensMod: 1.02, flexMod: 1.02, flowReq: 45 },
    compression: { label: '압축 / 프리프레그', labelEn: 'Compression / Prepreg', stiffMod: 1.08, tensMod: 1.09, flexMod: 0.96, flowReq: 25 },
    fdm: { label: '3D 프린팅 (FDM)', labelEn: '3D Printing (FDM)', stiffMod: 0.93, tensMod: 0.87, flexMod: 0.88, flowReq: 58 }
  };

  const ORIENTATION_FACTORS = {
    '3d': { label: '무작위 3D', labelEn: 'Random 3D', k: 0.66, xi: 3.5, fiberBoost: 1.0, aniso: 0.25 },
    '2d': { label: '평면 2D', labelEn: 'Planar 2D', k: 0.78, xi: 8.0, fiberBoost: 1.25, aniso: 0.55 },
    '1d': { label: '단방향 1D', labelEn: 'Aligned 1D', k: 0.91, xi: 24.0, fiberBoost: 1.55, aniso: 0.92 }
  };

  const FIBER_LENGTHS = {
    short:      { label: '단섬유 (L/d≈20)', labelEn: 'Short Fiber (L/d≈20)', xiMul: 1.0, tensBonus: 0,   izodMul: 1.0,  flowPen: 0 },
    lft:        { label: '장섬유 LFT (L/d≈80)', labelEn: 'Long Fiber LFT (L/d≈80)', xiMul: 2.2, tensBonus: 4.2, izodMul: 1.28, flowPen: 7 },
    continuous: { label: '연속섬유 UD/직물', labelEn: 'Continuous Fiber', xiMul: 6.5, tensBonus: 9.5, izodMul: 1.45, flowPen: 24 }
  };

  const LOG_46000 = Math.log(46000);
  function stiffScoreToGPa(score) {
    return 0.005 * Math.exp((MatSim.clamp(score, 0, 100) / 100) * LOG_46000);
  }
  function gpaToStiffScore(gpa) {
    const g = Math.max(0.005, gpa);
    return MatSim.clamp((Math.log(g / 0.005) / LOG_46000) * 100, 0, 100);
  }

  function simulatePhysicsRaw(items, processCond, fastMode) {
    const clamp = MatSim.clamp;
    const proc = processCond || DEFAULT_PROCESS;
    const pType = proc.processType || 'injection';
    const pOri = proc.orientation || '3d';
    const pFibLen = proc.fiberLength || 'short';
    const ambientTemp = proc.ambientTemp !== undefined ? proc.ambientTemp : 25;
    const humidity = proc.humidity !== undefined ? proc.humidity : 50;

    let sumW = 0;
    const valid = [];
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      const rawW = Number(it.weight) || 0;
      if (rawW <= 0) continue;
      const mat = it.mat || MatSim.getMaterialById(it.id);
      if (!mat) continue;
      valid.push({ mat, rawW });
      sumW += rawW;
    }

    if (valid.length === 0 || sumW <= 0) {
      return {
        items: [],
        props: { hardness: 0, stiffness: 0, flexibility: 0, tensile: 0, thermal: 0, lightweight: 0 },
        izod: 0,
        density: 0,
        cost: 0,
        co2: 0,
        moldability: 0,
        shrinkPct: 0,
        shrinkMD: 0,
        shrinkTD: 0,
        shrinkDiff: 0,
        warpageRisk: 'low',
        drying: { needed: false, tempC: 0, hours: 0, text: '' },
        thermalCond: 0,
        esdStatus: 'insulator',
        readinessScore: 0,
        procWindow: [0, 0],
        compliance: { RoHS: false, REACH: false, FDA: false, 'UL94-V0': false, ECO: false },
        synergies: [],
        warnings: [tr('소재를 1개 이상 추가해 주세요.', 'Please add at least one material.')],
        compatAdvice: null,
        feasible: false
      };
    }

    // 1. Exact Mass Fraction (w) & Volume Fraction (vf) via Inverse Density Rule
    let invRho = 0;
    const norm = new Array(valid.length);
    for (let i = 0; i < valid.length; i++) {
      const w = valid[i].rawW / sumW;
      const mat = valid[i].mat;
      const vol = w / mat.density;
      invRho += vol;
      norm[i] = { mat, w, vol, vf: 0 };
    }
    const density = 1 / invRho;
    const lightweight = MatSim.densityToLightweight(density);

    let fMatrix = 0, fElastomer = 0, fFiber = 0, fAdditive = 0;
    let vfFiber = 0, vfBinder = 0, vfCryst = 0;
    let cost = 0, co2 = 0;
    let linHard = 0, linStiff = 0, invStiff = 0;
    let linFlex = 0, logFlex = 0;
    let linTens = 0, linTherm = 0, linIzod = 0;
    let moistureFactor = 0, flowBase = 0, shrinkBase = 0;
    let matrixGPaWeighted = 0, matrixVfSum = 0;
    let fiberGPaWeighted = 0, fiberVfSum = 0;
    let kLogSum = 0;
    let maxDryTemp = 0, maxDryHours = 0;

    const byId = Object.create(null);
    const vfById = Object.create(null);

    for (let i = 0; i < norm.length; i++) {
      const entry = norm[i];
      const mat = entry.mat;
      const w = entry.w;
      const vf = entry.vol * density;
      entry.vf = vf;

      byId[mat.id] = (byId[mat.id] || 0) + w;
      vfById[mat.id] = (vfById[mat.id] || 0) + vf;

      if (mat.category === 'matrix') {
        fMatrix += w;
        vfBinder += vf;
        if (mat.crystalline) vfCryst += vf;
        matrixGPaWeighted += vf * stiffScoreToGPa(mat.props.stiffness);
        matrixVfSum += vf;
      } else if (mat.category === 'elastomer') {
        fElastomer += w;
        vfBinder += vf;
        matrixGPaWeighted += vf * stiffScoreToGPa(mat.props.stiffness);
        matrixVfSum += vf;
      } else if (mat.category === 'fiber') {
        fFiber += w;
        vfFiber += vf;
        fiberGPaWeighted += vf * stiffScoreToGPa(mat.props.stiffness);
        fiberVfSum += vf;
      } else {
        fAdditive += w;
      }

      if (w >= 0.06 && mat.dryTemp > 0) {
        if (mat.dryTemp > maxDryTemp) maxDryTemp = mat.dryTemp;
        if (mat.dryHours > maxDryHours) maxDryHours = mat.dryHours;
      }

      cost += w * mat.cost;
      co2 += w * (mat.co2 || 3.5);

      const p = mat.props;
      linHard += vf * p.hardness;
      linStiff += vf * p.stiffness;
      invStiff += vf / Math.max(p.stiffness, 4);
      linFlex += w * p.flexibility;
      logFlex += w * Math.log(Math.max(p.flexibility, 2));
      linTens += vf * p.tensile;
      linTherm += w * p.thermal;
      linIzod += w * (mat.izod || 20);
      moistureFactor += w * (mat.moistureSens || 0.1);
      flowBase += vf * (mat.flowScore || 72);
      shrinkBase += vf * (mat.shrinkPct || 0.7);
      kLogSum += vf * Math.log(Math.max(0.04, mat.kTherm || 0.2));
    }

    const fBinder = fMatrix + fElastomer;
    const wCompat = byId.compatibilizer || 0;
    const reussStiff = 1 / invStiff;
    const geoFlex = Math.exp(logFlex);

    const ori = ORIENTATION_FACTORS[pOri] || ORIENTATION_FACTORS['3d'];
    const fibInfo = FIBER_LENGTHS[pFibLen] || FIBER_LENGTHS.short;
    let alphaStiff = ori.k;
    if (fFiber > 0.05 && fBinder >= 0.25) alphaStiff = Math.min(0.96, ori.k + 0.08);
    if (fElastomer > 0.45) alphaStiff = 0.50;

    // 2. True Volume-Fraction Halpin-Tsai Micromechanics (with Fiber Aspect Ratio L/d)
    let stiffness = alphaStiff * linStiff + (1 - alphaStiff) * reussStiff;
    if (fiberVfSum >= 0.03 && matrixVfSum >= 0.20) {
      const Em = matrixGPaWeighted / matrixVfSum;
      const Ef = fiberGPaWeighted / fiberVfSum;
      const ratio = Ef / Math.max(0.005, Em);
      const xi = ori.xi * fibInfo.xiMul;
      const eta = (ratio - 1) / (ratio + xi);
      const vfEff = clamp(fiberVfSum / (fiberVfSum + matrixVfSum), 0.01, 0.72);
      const Ec = Em * ((1 + xi * eta * vfEff) / Math.max(0.08, 1 - eta * vfEff));
      const htScore = gpaToStiffScore(Ec);
      stiffness = 0.68 * htScore + 0.32 * stiffness;
    }

    let hardness = linHard;
    let flexibility = 0.62 * linFlex + 0.38 * geoFlex;
    let tensile = linTens + (fFiber >= 0.06 ? fibInfo.tensBonus * Math.min(1, fFiber / 0.25) : 0);
    let thermal = linTherm;
    let izod = linIzod * (fFiber >= 0.06 ? fibInfo.izodMul : 1.0);

    // Fiber embrittlement at high volume fraction
    if (fFiber > 0.30) {
      flexibility -= (fFiber - 0.30) * 18;
      izod *= 1 - Math.min(0.35, (fFiber - 0.30) * 0.6);
    }
    if (fElastomer > 0.35 && fMatrix > 0.15) {
      hardness -= Math.min(5, (fElastomer - 0.35) * 10);
    }

    const pMod = PROCESS_TYPES[pType] || PROCESS_TYPES.injection;
    stiffness *= pMod.stiffMod;
    tensile *= pMod.tensMod;
    flexibility *= pMod.flexMod;

    const synergies = [];
    const warnings = [];
    let warnCount = 0;
    let compatAdvice = null;
    const oriLabel = fastMode ? '' : tr(ori.label, ori.labelEn);

    if (fFiber >= 0.06 && pFibLen === 'continuous' && (pType === 'injection' || pType === 'extrusion')) {
      warnCount++;
      if (!fastMode) {
        warnings.push(
          tr(
            '연속섬유는 일반 사출/압출 스크류 성형이 불가능합니다 — 압축/프리프레그 공정 또는 장섬유(LFT)를 선택하세요.',
            'Continuous fibers cannot run in standard screw injection/extrusion — switch to Compression/Prepreg or LFT pellets.'
          )
        );
      }
    }

    // 3. Nonlinear Synergies & Phase/Processing Diagnostics
    if (fFiber >= 0.08 && fFiber <= 0.65 && fBinder >= 0.30) {
      const peak = Math.sin(((fFiber - 0.08) / 0.57) * Math.PI);
      const sBonus = +((3.2 + peak * 4.8) * ori.fiberBoost).toFixed(1);
      const tBonus = +((3.8 + peak * 5.8) * ori.fiberBoost).toFixed(1);
      const thBonus = +(2.0 + peak * 3.5).toFixed(1);
      stiffness += sBonus;
      tensile += tBonus;
      thermal += thBonus;
      if (!fastMode) {
        synergies.push(
          tr(
            `섬유 보강 시너지 [${oriLabel}] (강성 +${sBonus}, 인장 +${tBonus}, 내열 +${thBonus})`,
            `Fiber reinforcement boost [${oriLabel}] (Stiffness +${sBonus}, Strength +${tBonus}, Heat +${thBonus})`
          )
        );
      }
    }

    const wGraph = byId.graphene || 0;
    const vfGraph = vfById.graphene || 0;
    if (wGraph >= 0.01 && wGraph <= 0.09 && fBinder >= 0.40) {
      const gPeak = Math.sin((wGraph / 0.09) * Math.PI);
      const gBoost = +(4.0 + gPeak * 6.5).toFixed(1);
      stiffness += gBoost;
      tensile += gBoost;
      thermal += +(gBoost * 0.7).toFixed(1);
      hardness += +(gBoost * 0.5).toFixed(1);
      if (!fastMode) {
        synergies.push(
          tr(
            `그래핀 나노 분산 시너지 (강성·인장 +${gBoost})`,
            `Graphene nano-dispersion boost (Stiffness & Strength +${gBoost})`
          )
        );
      }
    } else if (wGraph > 0.12) {
      const pen = Math.min(22, (wGraph - 0.12) * 55);
      tensile -= pen;
      flexibility -= pen * 0.7;
      warnCount++;
      if (!fastMode) {
        warnings.push(
          tr(
            '그래핀이 12%를 넘어 뭉침 현상과 깨짐 위험이 높습니다.',
            'Graphene above 12% clumps together and makes parts brittle.'
          )
        );
      }
    }

    const wSilica = byId.silica || 0;
    if (wSilica >= 0.02 && wSilica <= 0.18 && fBinder >= 0.40) {
      const siPeak = Math.sin((wSilica / 0.18) * Math.PI);
      const hBoost = +(3.5 + siPeak * 5.0).toFixed(1);
      const thBoost = +(2.0 + siPeak * 4.0).toFixed(1);
      hardness += hBoost;
      thermal += thBoost;
      if (!fastMode) {
        synergies.push(
          tr(
            `나노실리카 표면 경화 효과 (경도 +${hBoost}, 내열 +${thBoost})`,
            `Nano-silica surface hardening (Hardness +${hBoost}, Heat +${thBoost})`
          )
        );
      }
    } else if (wSilica > 0.25) {
      const pen = Math.min(18, (wSilica - 0.25) * 40);
      tensile -= pen;
      flexibility -= pen * 0.6;
      warnCount++;
      if (!fastMode) {
        warnings.push(
          tr(
            '나노실리카가 25%를 넘어 용융 점도가 너무 높아집니다.',
            'Nano-silica above 25% makes molten plastic too thick to mold cleanly.'
          )
        );
      }
    }

    const wPlastic = byId.plasticizer || 0;
    const toughenFrac = fElastomer + wPlastic;
    if (fMatrix >= 0.40 && toughenFrac >= 0.10 && toughenFrac <= 0.38) {
      const fBoost = +(4.0 + Math.sin(((toughenFrac - 0.10) / 0.28) * Math.PI) * 4.5).toFixed(1);
      flexibility += fBoost;
      izod += 14;
      if (!fastMode) {
        synergies.push(
          tr(
            `충격 흡수 강인화 효과 (유연성 +${fBoost}, 낙하 충격 저항 향상)`,
            `Impact toughening effect (Flexibility +${fBoost}, higher drop resistance)`
          )
        );
      }
    }

    const wFR = byId.fr_ath || 0;
    if (wFR >= 0.15 && wFR <= 0.35) {
      thermal += 5.5;
      if (!fastMode) {
        synergies.push(
          tr(
            '친환경 난연제 적정 비율 충족 → UL94 V-0 난연 등급 지원',
            'Effective flame-retardant loading → supports UL94 V-0 fire safety'
          )
        );
      }
    } else if (wFR > 0.40) {
      tensile -= 12;
      flexibility -= 10;
      warnCount++;
      if (!fastMode) {
        warnings.push(
          tr(
            '난연제가 40%를 초과해 강도와 성형 흐름성이 떨어집니다.',
            'Flame retardant above 40% weakens strength and reduces molding flow.'
          )
        );
      }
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
        if (!fastMode) {
          synergies.push(
            tr(
              `층분리 방지제(${Math.round(wCompat * 100)}%) 적용 → 계면 결합 안정화 (인장 +4.5)`,
              `Bonding helper (${Math.round(wCompat * 100)}%) locks layers together (+4.5 Pull Strength)`
            )
          );
        }
      } else {
        tensile -= 6.5;
        warnCount++;
        const reason = fastMode
          ? ''
          : hasSiliconeMismatch
            ? tr('실리콘과 단단한 플라스틱이 서로 잘 섞이지 않음', 'Silicone and rigid plastic tend to separate when melted')
            : tr('PP/EPDM 계열과 극성 플라스틱/섬유가 잘 붙지 않음', 'PP/EPDM and polar plastics/fibers do not bond well naturally');
        if (!fastMode) {
          warnings.push(
            tr(
              `${reason} — 방지제(상용화제) 4% 첨가를 권장합니다.`,
              `${reason} — adding 4% bonding helper (compatibilizer) fixes this.`
            )
          );
        }
        compatAdvice = { id: 'compatibilizer', recommendedPct: 4, reason };
      }
    } else if (wCompat > 0.10) {
      warnCount++;
      if (!fastMode) {
        warnings.push(
          tr(
            '방지제(상용화제)가 10%를 넘었습니다. 보통 2~6%가 가장 좋습니다.',
            'Bonding helper is above 10% (2–6% is typically optimal).'
          )
        );
      }
    }

    if (fBinder < 0.25) {
      const pen = (0.25 - fBinder) * 85;
      tensile -= pen;
      hardness -= pen * 0.4;
      warnCount++;
      if (!fastMode) {
        warnings.push(
          tr(
            '기본 플라스틱·고무 비율이 25% 미만이라 성형 시 뭉쳐지지 않습니다.',
            'Base plastic/rubber is under 25% — not enough binder to hold shape when molded.'
          )
        );
      }
    }
    if (wPlastic > 0.30) {
      thermal -= (wPlastic - 0.30) * 35;
      warnCount++;
      if (!fastMode) {
        warnings.push(
          tr(
            '유연화제가 30%를 넘어 표면 끈적임 및 내열 저하 위험이 있습니다.',
            'Plasticizer above 30% may feel oily on the surface and soften in heat.'
          )
        );
      }
    }

    // 4. Operating Temp & Humidity Derating
    const hdtC = 40 + clamp(thermal, 0, 100) * 2.8;
    if (ambientTemp > 35) {
      const tempRatio = (ambientTemp - 25) / Math.max(30, hdtC - 25);
      if (tempRatio > 0.45) {
        const drop = clamp((tempRatio - 0.45) * 38, 0, 45);
        stiffness -= drop;
        hardness -= drop * 0.7;
        tensile -= drop * 0.65;
        flexibility += Math.min(12, drop * 0.35);
      }
      if (ambientTemp > hdtC * 0.92) {
        warnCount++;
        if (!fastMode) {
          warnings.push(
            tr(
              `사용 온도(${ambientTemp}°C)가 소재 내열 한계(${Math.round(hdtC)}°C)에 너무 가깝습니다.`,
              `Use temp (${ambientTemp}°C) is close to or above the heat limit (${Math.round(hdtC)}°C).`
            )
          );
        }
      }
    } else if (ambientTemp < 0) {
      const coldDrop = clamp((0 - ambientTemp) * 0.28, 0, 16);
      flexibility -= coldDrop;
      izod *= 1 - coldDrop * 0.015;
      stiffness += coldDrop * 0.2;
    }

    if (humidity > 65 && moistureFactor > 0.15) {
      const humDelta = ((humidity - 50) / 50) * moistureFactor * 12;
      stiffness -= humDelta;
      hardness -= humDelta * 0.6;
      flexibility += humDelta * 0.5;
    }

    // 5. Processing Window Overlap
    let procMin = 180, procMax = 260;
    let binderCount = 0;
    let maxMin = -1e9, minMax = 1e9, wSumB = 0, avgMinAcc = 0, avgMaxAcc = 0;
    for (let i = 0; i < norm.length; i++) {
      const b = norm[i];
      if ((b.mat.category === 'matrix' || b.mat.category === 'elastomer') && b.w >= 0.08) {
        binderCount++;
        if (b.mat.procTemp[0] > maxMin) maxMin = b.mat.procTemp[0];
        if (b.mat.procTemp[1] < minMax) minMax = b.mat.procTemp[1];
        wSumB += b.w;
        avgMinAcc += b.mat.procTemp[0] * b.w;
        avgMaxAcc += b.mat.procTemp[1] * b.w;
      }
    }
    let windowMismatch = false;
    if (binderCount > 0) {
      if (maxMin > minMax) {
        windowMismatch = true;
        warnCount++;
        if (!fastMode) {
          warnings.push(
            tr(
              `원료 간 성형 온도 차이(${maxMin}°C vs ${minMax}°C) — 특수 배합 장비가 필요합니다.`,
              `Molding temperature mismatch (${maxMin}°C vs ${minMax}°C) — requires specialized compounding.`
            )
          );
        }
        procMin = Math.round(avgMinAcc / wSumB);
        procMax = Math.round(avgMaxAcc / wSumB);
      } else {
        procMin = maxMin;
        procMax = minMax;
      }
    }

    // 6. Commercial Production Metrics: Melt Flowability, Anisotropic MD/TD Shrinkage, Warpage, Drying, Thermal, ESD & Readiness
    const fillerLoad = vfFiber + fAdditive * 0.7;
    const viscosityDrag = Math.pow(Math.max(0, fillerLoad), 1.35) * 48 + (fFiber >= 0.06 ? fibInfo.flowPen : 0);
    const moldability = Math.round(clamp(flowBase - viscosityDrag + (wPlastic * 22) - (windowMismatch ? 18 : 0), 10, 99));

    // Anisotropic shrinkage (MD = Melt Flow Direction, TD = Transverse Direction)
    const mdSupp = 1 - Math.min(0.84, vfFiber * (1.25 + ori.aniso * 1.1));
    const tdSupp = 1 - Math.min(0.46, vfFiber * (0.65 - ori.aniso * 0.25));
    const crystAniso = 1 + (vfCryst * 0.14);
    const shrinkMD = +clamp(shrinkBase * mdSupp, 0.03, 2.4).toFixed(2);
    const shrinkTD = +clamp(shrinkBase * tdSupp * (vfFiber >= 0.04 ? crystAniso : 1.02), 0.04, 2.5).toFixed(2);
    const shrinkPct = +((shrinkMD + shrinkTD) / 2).toFixed(2);
    const shrinkDiff = +Math.abs(shrinkTD - shrinkMD).toFixed(2);
    const warpageRisk = (shrinkDiff >= 0.50 || shrinkPct >= 1.65)
      ? 'high'
      : (shrinkDiff >= 0.26 || shrinkPct >= 1.18)
        ? 'medium'
        : 'low';

    if (!fastMode && warpageRisk === 'high' && vfFiber >= 0.08) {
      warnings.push(
        tr(
          `방향별 수축률 편차(MD ${shrinkMD}% vs TD ${shrinkTD}%)가 커서 사출 후 휨(Warpage) 변형 주의가 필요합니다.`,
          `High directional shrinkage gap (MD ${shrinkMD}% vs TD ${shrinkTD}%) — design balanced gates/ribs to prevent warpage.`
        )
      );
    }

    // Pre-drying hopper prescription (cap drying temp safely below lowest binder melt start)
    const safeDryTemp = maxDryTemp > 0 ? Math.min(maxDryTemp, Math.max(55, procMin - 45)) : 0;
    const drying = safeDryTemp > 0
      ? {
          needed: true,
          tempC: safeDryTemp,
          hours: maxDryHours,
          text: fastMode ? '' : `${safeDryTemp}°C · ${maxDryHours}h`
        }
      : {
          needed: false,
          tempC: 0,
          hours: 0,
          text: fastMode ? '' : tr('건조 불필요', 'No drying needed')
        };

    // Percolation thermal & electrical conductivity for Carbon Fiber / Graphene
    const vfCF = vfById.cf || 0;
    let thermalCond = Math.exp(kLogSum);
    if (vfGraph >= 0.015) thermalCond += Math.pow(vfGraph * 100, 1.35) * 0.45;
    if (vfCF >= 0.08) thermalCond += vfCF * 4.2 * (pOri === '1d' ? 1.8 : pOri === '2d' ? 1.3 : 1.0);
    thermalCond = +clamp(thermalCond, 0.08, 28).toFixed(2);

    const esdStatus = (vfGraph >= 0.02 || vfCF >= 0.14)
      ? 'emi'
      : (vfGraph >= 0.008 || vfCF >= 0.07)
        ? 'esd'
        : 'insulator';

    const flowGap = Math.max(0, pMod.flowReq - moldability);
    const warpPen = warpageRisk === 'high' ? 6 : warpageRisk === 'medium' ? 2 : 0;
    const readinessScore = Math.round(
      clamp(
        98 - warnCount * 16 - flowGap * 0.75 - warpPen - (windowMismatch ? 12 : 0) - (humidity > 75 && moistureFactor > 0.35 ? 6 : 0),
        15,
        99
      )
    );

    // 7. Compliance
    let rohs = true, reach = true, fda = true, v0All = true, ecoRatio = 0;
    for (let i = 0; i < norm.length; i++) {
      const tags = norm[i].mat.tags || [];
      if (!tags.includes('RoHS')) rohs = false;
      if (!tags.includes('REACH')) reach = false;
      if (!tags.includes('FDA')) fda = false;
      if (!tags.includes('UL94-V0')) v0All = false;
      if (tags.includes('ECO')) ecoRatio += norm[i].w;
    }
    const compliance = {
      RoHS: rohs,
      REACH: reach,
      FDA: fda,
      'UL94-V0': v0All || (wFR >= 0.15 && (byId.pp || 0) + (byId.rpp || 0) < 0.75) || (byId.peek || 0) >= 0.60,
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
      items: norm.map(({ mat, w, vf }) => ({ id: mat.id, mat, weight: w, volFrac: vf })),
      props,
      physicsProps: { ...props },
      uncertainty: null,
      mlCalibrated: false,
      izod: +clamp(izod, 2, 120).toFixed(1),
      density,
      cost,
      co2: +co2.toFixed(2),
      ecoRatio: Math.round(ecoRatio * 100),
      moldability,
      shrinkPct,
      shrinkMD,
      shrinkTD,
      shrinkDiff,
      warpageRisk,
      drying,
      thermalCond,
      esdStatus,
      readinessScore,
      procWindow: [procMin, procMax],
      compliance,
      synergies,
      warnings,
      warnCount,
      compatAdvice,
      feasible: warnCount === 0
    };
  }

  function simulateBlend(items, processCond, skipML, fastMode) {
    const base = simulatePhysicsRaw(items, processCond, fastMode);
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

  // Generate Engineering Stress-Strain & Temperature-Modulus Behavior Curves
  function computeBehaviorCurves(sim, processCond) {
    const clamp = MatSim.clamp;
    const p = (sim && sim.props) || { stiffness: 50, tensile: 50, flexibility: 50, thermal: 50 };
    const E_GPa = stiffScoreToGPa(p.stiffness);
    const utsMPa = 5 * Math.pow(700, clamp(p.tensile, 0, 100) / 100);
    const breakPct = 0.5 * Math.pow(1300, clamp(p.flexibility, 0, 100) / 100);
    const hdtC = Math.round(40 + clamp(p.thermal, 0, 100) * 2.8);

    // 1. Stress-Strain Curve (25 points)
    let mode = 'ductile';
    if (breakPct < 7.5) mode = 'brittle';
    else if (breakPct > 85 && E_GPa < 0.45) mode = 'elastomer';

    const ssPoints = [];
    const steps = 24;
    let yieldStrain = breakPct;
    let yieldStress = utsMPa;

    if (mode === 'brittle') {
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const eps = +(u * breakPct).toFixed(2);
        const sig = +(utsMPa * (1.22 * u - 0.22 * u * u)).toFixed(1);
        ssPoints.push({ strain: eps, stress: Math.max(0, sig) });
      }
    } else if (mode === 'elastomer') {
      yieldStrain = +(breakPct * 0.25).toFixed(1);
      yieldStress = +(utsMPa * 0.34).toFixed(1);
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const eps = +(u * breakPct).toFixed(1);
        // Hyperelastic S-curve (initial compliance -> plateau -> chain-locking upturn)
        const sCurve = 0.35 * (1 - Math.exp(-4.2 * u)) + 0.65 * Math.pow(u, 2.15);
        ssPoints.push({ strain: eps, stress: +(utsMPa * sCurve).toFixed(1) });
      }
    } else {
      // Ductile engineering plastic (elastic ramp -> yield knee -> plastic draw -> break)
      yieldStrain = +clamp(Math.min(breakPct * 0.22, (utsMPa / Math.max(80, E_GPa * 1000)) * 100 * 1.45), 1.6, 7.5).toFixed(2);
      yieldStress = +(utsMPa * 0.92).toFixed(1);
      for (let i = 0; i <= steps; i++) {
        const u = i / steps;
        const eps = +(u * breakPct).toFixed(2);
        let sig;
        if (eps <= yieldStrain) {
          const r = eps / Math.max(0.1, yieldStrain);
          sig = yieldStress * Math.sin((r * Math.PI) / 2);
        } else {
          const r = (eps - yieldStrain) / Math.max(0.1, breakPct - yieldStrain);
          const dip = yieldStress * (1 - 0.06 * Math.sin(Math.min(1, r * 2.5) * Math.PI));
          sig = dip + (utsMPa - yieldStress) * Math.pow(r, 1.3);
        }
        ssPoints.push({ strain: eps, stress: +Math.max(0, sig).toFixed(1) });
      }
    }

    // 2. Temperature vs Stiffness Retention Curve (-40°C to 220°C)
    const vfFiber = sim && sim.items ? sim.items.reduce((a, it) => a + (it.mat.category === 'fiber' ? (it.volFrac || 0) : 0), 0) : 0;
    const residualFloor = clamp(0.08 + vfFiber * 0.85, 0.08, 0.52);
    const steepness = vfFiber >= 0.08 ? 22 : 14;
    const tempPoints = [];
    for (let t = -40; t <= 220; t += 10) {
      let factor;
      if (t <= 25) {
        factor = 1 + ((25 - t) / 65) * 0.14;
      } else {
        const sig = 1 / (1 + Math.exp((t - hdtC) / steepness));
        const sig25 = 1 / (1 + Math.exp((25 - hdtC) / steepness));
        const normSig = clamp(sig / Math.max(0.1, sig25), 0, 1);
        factor = residualFloor + (1 - residualFloor) * normSig;
      }
      const modGPa = +(E_GPa * factor).toFixed(3);
      const retPct = Math.round(clamp(factor * 100, 5, 120));
      tempPoints.push({ tempC: t, modulusGPa: modGPa, retentionPct: retPct });
    }

    return {
      mode,
      E_GPa: +E_GPa.toFixed(2),
      utsMPa: Math.round(utsMPa),
      breakPct: breakPct < 15 ? +breakPct.toFixed(1) : Math.round(breakPct),
      yieldStrain,
      yieldStress,
      ssPoints,
      hdtC,
      safeMaxC: Math.max(35, Math.round(hdtC * 0.86)),
      ambientTemp: (processCond && processCond.ambientTemp !== undefined) ? processCond.ambientTemp : 25,
      tempPoints
    };
  }

  MatSim.DEFAULT_PROCESS = DEFAULT_PROCESS;
  MatSim.PROCESS_TYPES = PROCESS_TYPES;
  MatSim.ORIENTATION_FACTORS = ORIENTATION_FACTORS;
  MatSim.FIBER_LENGTHS = FIBER_LENGTHS;
  MatSim.simulatePhysicsRaw = simulatePhysicsRaw;
  MatSim.simulateBlend = simulateBlend;
  MatSim.computeBehaviorCurves = computeBehaviorCurves;
})(window);
