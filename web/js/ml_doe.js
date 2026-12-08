(function (global) {
  const MatSim = (global.MatSim = global.MatSim || {});

  // =========================================================================
  // 1. PHYSICS-INFORMED GAUSSIAN PROCESS REGRESSION (RBF KERNEL + CHOLESKY)
  // =========================================================================
  MatSim.mlModel = {
    enabled: false,
    trained: false,
    experiments: [],
    featureIds: [],
    X: [],
    L: null,
    alphas: {},
    lengthScale: 0.48,
    signalVar: 18.0,
    noiseVar: 1.5,
    metrics: null
  };

  function encodeComposition(items, featureIds) {
    const map = {};
    let sum = 0;
    for (const it of items) {
      const w = Number(it.weight) || 0;
      if (w > 0) {
        map[it.id] = (map[it.id] || 0) + w;
        sum += w;
      }
    }
    if (sum <= 0) sum = 1;
    const vec = new Array(featureIds.length + 4).fill(0);
    for (let i = 0; i < featureIds.length; i++) {
      vec[i] = (map[featureIds[i]] || 0) / sum;
    }
    // Category-level transfer features (weighted 0.45 so similar material families share info)
    const cats = ['matrix', 'elastomer', 'fiber', 'additive'];
    for (const [id, w] of Object.entries(map)) {
      const m = MatSim.getMaterialById(id);
      if (!m) continue;
      const cIdx = cats.indexOf(m.category);
      if (cIdx >= 0) vec[featureIds.length + cIdx] += (w / sum) * 0.45;
    }
    return vec;
  }

  function sqDist(a, b) {
    let s = 0;
    for (let i = 0; i < a.length; i++) {
      const d = a[i] - b[i];
      s += d * d;
    }
    return s;
  }

  function rbfKernel(a, b, l, sf2) {
    return sf2 * Math.exp(-sqDist(a, b) / (2 * l * l));
  }

  function cholesky(A) {
    const n = A.length;
    const L = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < n; i++) {
      for (let j = 0; j <= i; j++) {
        let sum = A[i][j];
        for (let k = 0; k < j; k++) sum -= L[i][k] * L[j][k];
        if (i === j) {
          L[i][j] = Math.sqrt(Math.max(sum, 1e-8));
        } else {
          L[i][j] = sum / L[j][j];
        }
      }
    }
    return L;
  }

  function solveLower(L, b) {
    const n = L.length;
    const y = new Array(n).fill(0);
    for (let i = 0; i < n; i++) {
      let sum = b[i];
      for (let k = 0; k < i; k++) sum -= L[i][k] * y[k];
      y[i] = sum / L[i][i];
    }
    return y;
  }

  function solveUpperFromLowerT(L, y) {
    const n = L.length;
    const x = new Array(n).fill(0);
    for (let i = n - 1; i >= 0; i--) {
      let sum = y[i];
      for (let k = i + 1; k < n; k++) sum -= L[k][i] * x[k];
      x[i] = sum / L[i][i];
    }
    return x;
  }

  function trainMLCalibration(experiments, processCond) {
    const valid = (experiments || []).filter((e) => e && e.items && e.items.length > 0 && e.measured);
    if (valid.length < 2) {
      MatSim.mlModel.trained = false;
      MatSim.mlModel.experiments = valid;
      MatSim.mlModel.metrics = null;
      return {
        ok: false,
        message: MatSim.tr
          ? MatSim.tr('ML 보정 모델 학습에는 최소 2건 이상의 실험 데이터가 필요합니다.', 'At least 2 lab experiments are required to train GP calibration.')
          : 'ML 보정 모델 학습에는 최소 2건 이상의 실험 데이터가 필요합니다.'
      };
    }

    const featureIds = MatSim.MATERIALS.map((m) => m.id);
    const X = valid.map((e) => encodeComposition(e.items, featureIds));
    const n = X.length;
    const l = MatSim.mlModel.lengthScale;
    const sf2 = MatSim.mlModel.signalVar;
    const sn2 = MatSim.mlModel.noiseVar;

    // Build Kernel Matrix K
    const K = Array.from({ length: n }, () => new Array(n).fill(0));
    for (let i = 0; i < n; i++) {
      for (let j = i; j < n; j++) {
        const val = rbfKernel(X[i], X[j], l, sf2) + (i === j ? sn2 : 0);
        K[i][j] = val;
        K[j][i] = val;
      }
    }

    const L = cholesky(K);
    const alphas = {};
    const physicsPreds = valid.map((e) => MatSim.simulatePhysicsRaw(e.items, processCond).props);

    // Exact LOOCV inverse diagonal K^-1_ii via solving K * e_i
    const KinvDiag = new Array(n).fill(1);
    for (let i = 0; i < n; i++) {
      const ei = new Array(n).fill(0);
      ei[i] = 1;
      const col = solveUpperFromLowerT(L, solveLower(L, ei));
      KinvDiag[i] = Math.max(col[i], 1e-6);
    }

    let sumPhysSq = 0;
    let sumLooSq = 0;
    let countAll = 0;
    const perProp = {};

    for (const prop of MatSim.PROPS) {
      const resVec = valid.map((e, idx) => {
        const meas = Number(e.measured[prop.id]);
        const phys = physicsPreds[idx][prop.id];
        return Number.isFinite(meas) ? meas - phys : 0;
      });
      const yTmp = solveLower(L, resVec);
      const alpha = solveUpperFromLowerT(L, yTmp);
      alphas[prop.id] = alpha;

      let pSq = 0;
      let lSq = 0;
      for (let i = 0; i < n; i++) {
        const r = resVec[i];
        // Analytic GP LOOCV residual = alpha_i / (K^-1)_ii
        const looErr = alpha[i] / KinvDiag[i];
        pSq += r * r;
        lSq += looErr * looErr;
      }
      const physRmse = Math.sqrt(pSq / n);
      const looRmse = Math.sqrt(lSq / n);
      perProp[prop.id] = {
        physRmse: +physRmse.toFixed(2),
        looRmse: +looRmse.toFixed(2)
      };
      sumPhysSq += pSq;
      sumLooSq += lSq;
      countAll += n;
    }

    const totalPhysRmse = Math.sqrt(sumPhysSq / countAll);
    const totalLooRmse = Math.sqrt(sumLooSq / countAll);
    const improvePct = totalPhysRmse > 0.01 ? ((totalPhysRmse - totalLooRmse) / totalPhysRmse) * 100 : 0;

    MatSim.mlModel.experiments = valid;
    MatSim.mlModel.featureIds = featureIds;
    MatSim.mlModel.X = X;
    MatSim.mlModel.L = L;
    MatSim.mlModel.alphas = alphas;
    MatSim.mlModel.trained = true;
    MatSim.mlModel.metrics = {
      sampleCount: n,
      physRmse: +totalPhysRmse.toFixed(2),
      looRmse: +totalLooRmse.toFixed(2),
      improvePct: +improvePct.toFixed(1),
      perProp
    };

    return { ok: true, metrics: MatSim.mlModel.metrics };
  }

  function predictMLResidual(items, physicsProps) {
    const model = MatSim.mlModel;
    if (!model.trained || !model.L || model.X.length === 0) return null;

    const xStar = encodeComposition(items, model.featureIds);
    const n = model.X.length;
    const kStar = new Array(n);
    for (let i = 0; i < n; i++) {
      kStar[i] = rbfKernel(xStar, model.X[i], model.lengthScale, model.signalVar);
    }

    // Posterior variance: v = L^-1 k*, var = k(x*,x*) - v^T v + noiseVar
    const v = solveLower(model.L, kStar);
    let vTv = 0;
    for (let i = 0; i < n; i++) vTv += v[i] * v[i];
    const postVar = Math.max(0.25, model.signalVar - vTv + model.noiseVar);
    const ci95 = +(1.96 * Math.sqrt(postVar)).toFixed(1);

    const calibratedProps = {};
    const uncertainty = {};
    for (const prop of MatSim.PROPS) {
      const alpha = model.alphas[prop.id];
      let delta = 0;
      for (let i = 0; i < n; i++) delta += kStar[i] * alpha[i];
      // Clamp residual shift to physical guardrails
      delta = MatSim.clamp(delta, -25, 25);
      calibratedProps[prop.id] = +MatSim.clamp(physicsProps[prop.id] + delta, 0, 100).toFixed(1);
      uncertainty[prop.id] = prop.id === 'lightweight' ? +(ci95 * 0.25).toFixed(1) : ci95;
    }

    return { calibratedProps, uncertainty, std: Math.sqrt(postVar) };
  }

  // =========================================================================
  // 2. MONTE CARLO TOLERANCE & TORNADO SENSITIVITY ENGINE
  // =========================================================================
  function randn() {
    let u = 0, v = 0;
    while (u === 0) u = Math.random();
    while (v === 0) v = Math.random();
    return Math.sqrt(-2.0 * Math.log(u)) * Math.cos(2.0 * Math.PI * v);
  }

  function runMonteCarloAnalysis(mixItems, targetPropId, opts) {
    const trials = opts.trials || 1000;
    const ratioTolPct = opts.ratioTolPct || 2.0; // ±% dosing error (2-sigma)
    const tempTolC = opts.tempTolC || 10;        // ±°C process/ambient variation
    const lsl = Number(opts.lsl);
    const usl = Number(opts.usl);
    const proc = { ...MatSim.DEFAULT_PROCESS, ...(opts.processCond || {}) };

    const baseSim = MatSim.simulateBlend(mixItems, proc, false, true);
    const baseVal = baseSim.props[targetPropId];
    const normItems = baseSim.items.map((it) => ({ id: it.id, weight: it.weight * 100 }));

    const values = new Array(trials);
    let passCount = 0;
    let sum = 0;

    for (let t = 0; t < trials; t++) {
      const perturbed = normItems.map((it) => ({
        id: it.id,
        weight: Math.max(0.2, it.weight + randn() * (ratioTolPct / 2))
      }));
      const pTemp = proc.ambientTemp + randn() * (tempTolC / 2);
      const sim = MatSim.simulateBlend(perturbed, { ...proc, ambientTemp: pTemp }, false, true);
      const val = sim.props[targetPropId];
      values[t] = val;
      sum += val;
      if (val >= lsl && val <= usl) passCount++;
    }

    const mean = sum / trials;
    let varSum = 0;
    let minVal = Infinity;
    let maxVal = -Infinity;
    for (let t = 0; t < trials; t++) {
      const d = values[t] - mean;
      varSum += d * d;
      if (values[t] < minVal) minVal = values[t];
      if (values[t] > maxVal) maxVal = values[t];
    }
    const std = Math.sqrt(varSum / Math.max(1, trials - 1));
    const yieldPct = +(passCount / trials * 100).toFixed(1);
    const defectPpm = Math.round(((trials - passCount) / trials) * 1000000);
    const safeStd = Math.max(std, 0.05);
    const cp = +((usl - lsl) / (6 * safeStd)).toFixed(2);
    const cpk = +(Math.min((usl - mean) / (3 * safeStd), (mean - lsl) / (3 * safeStd))).toFixed(2);

    // 16-bin histogram
    const binCount = 16;
    const spanLo = Math.min(minVal, lsl) - 1;
    const spanHi = Math.max(maxVal, usl) + 1;
    const binW = Math.max(0.2, (spanHi - spanLo) / binCount);
    const bins = Array.from({ length: binCount }, (_, i) => ({
      lo: spanLo + i * binW,
      hi: spanLo + (i + 1) * binW,
      count: 0
    }));
    for (const v of values) {
      const idx = Math.min(binCount - 1, Math.max(0, Math.floor((v - spanLo) / binW)));
      bins[idx].count++;
    }

    // One-At-A-Time Tornado Sensitivity
    const tornado = [];
    for (let i = 0; i < normItems.length; i++) {
      const mat = MatSim.getMaterialById(normItems[i].id);
      const minusItems = normItems.map((it, idx) => ({
        id: it.id,
        weight: idx === i ? Math.max(0.5, it.weight - ratioTolPct) : it.weight
      }));
      const plusItems = normItems.map((it, idx) => ({
        id: it.id,
        weight: idx === i ? it.weight + ratioTolPct : it.weight
      }));
      const vLow = MatSim.simulateBlend(minusItems, proc, false, true).props[targetPropId];
      const vHigh = MatSim.simulateBlend(plusItems, proc, false, true).props[targetPropId];
      const mName = mat ? (MatSim.matShort ? MatSim.matShort(mat) : mat.short) : normItems[i].id;
      tornado.push({
        label: MatSim.tr ? MatSim.tr(`${mName} 비율 (±${ratioTolPct}%)`, `${mName} Ratio (±${ratioTolPct}%)`) : `${mName} 비율 (±${ratioTolPct}%)`,
        lowDelta: +(vLow - baseVal).toFixed(2),
        highDelta: +(vHigh - baseVal).toFixed(2),
        swing: +Math.abs(vHigh - vLow).toFixed(2)
      });
    }

    // Ambient temperature sensitivity
    const tLow = MatSim.simulateBlend(normItems, { ...proc, ambientTemp: proc.ambientTemp - tempTolC }, false, true).props[targetPropId];
    const tHigh = MatSim.simulateBlend(normItems, { ...proc, ambientTemp: proc.ambientTemp + tempTolC }, false, true).props[targetPropId];
    tornado.push({
      label: MatSim.tr ? MatSim.tr(`사용 온도 (±${tempTolC}°C)`, `Use Temp (±${tempTolC}°C)`) : `사용 온도 (±${tempTolC}°C)`,
      lowDelta: +(tLow - baseVal).toFixed(2),
      highDelta: +(tHigh - baseVal).toFixed(2),
      swing: +Math.abs(tHigh - tLow).toFixed(2)
    });

    tornado.sort((a, b) => b.swing - a.swing);

    return {
      trials,
      targetPropId,
      baseVal: +baseVal.toFixed(2),
      mean: +mean.toFixed(2),
      std: +std.toFixed(2),
      minVal: +minVal.toFixed(1),
      maxVal: +maxVal.toFixed(1),
      lsl,
      usl,
      yieldPct,
      defectPpm,
      cp,
      cpk,
      bins,
      spanLo,
      spanHi,
      tornado
    };
  }

  // =========================================================================
  // 3. MIXTURE DOE & BAYESIAN ACTIVE LEARNING (NEXT EXPERIMENTS RECOMMENDER)
  // =========================================================================
  function recommendNextExperiments(target, weights, opts) {
    const beta = opts.explorationBeta !== undefined ? opts.explorationBeta : 0.45; // 0=pure exploit, 1=high explore
    const count = opts.count || 5;
    const proc = opts.processCond || MatSim.DEFAULT_PROCESS;
    const allowed = MatSim.MATERIALS.filter((m) => (opts.allowedCats || ['matrix', 'elastomer', 'fiber', 'additive']).includes(m.category));
    const existingExps = MatSim.mlModel.experiments || [];
    const featureIds = MatSim.MATERIALS.map((m) => m.id);
    const existingVecs = existingExps.map((e) => encodeComposition(e.items, featureIds));

    // Build diverse simplex candidate pool (from optimizer top + stratified random Dirichlet blends)
    const candidates = [];
    const optOut = MatSim.recommendFormulations(target, weights, {
      maxMaterials: 3,
      maxCost: opts.maxCost || 0,
      maxCo2: opts.maxCo2 || 0,
      requiredCompliance: opts.requiredCompliance || [],
      strictFeasible: true,
      costPriority: false,
      allowedCats: opts.allowedCats || ['matrix', 'elastomer', 'fiber', 'additive'],
      processCond: proc
    });

    // Seed with optimizer's Pareto & refined pool
    for (const c of optOut.allRefined || optOut.results || []) {
      candidates.push(c.sim.items.map((it) => ({ id: it.id, weight: Math.round(it.weight * 100) })));
    }

    // Add stratified random feasible 2- and 3-material simplex points (binders + reinforcements/additives)
    const binders = allowed.filter((m) => m.category === 'matrix' || m.category === 'elastomer');
    const others = allowed;
    const seedPool = binders.length > 0 ? binders : allowed;

    // Deterministic LCG PRNG so recommendations are repeatable for the same inputs
    let seed = 42197;
    const nextRand = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };

    for (let k = 0; k < 220; k++) {
      const m1 = seedPool[Math.floor(nextRand() * seedPool.length)];
      const m2 = others[Math.floor(nextRand() * others.length)];
      if (!m1 || !m2 || m1.id === m2.id) continue;
      if (k % 3 === 0) {
        const w1 = 35 + Math.round(nextRand() * 55);
        candidates.push([{ id: m1.id, weight: w1 }, { id: m2.id, weight: 100 - w1 }]);
      } else {
        const m3 = others[Math.floor(nextRand() * others.length)];
        if (!m3 || m3.id === m1.id || m3.id === m2.id) continue;
        const w1 = 35 + Math.round(nextRand() * 45);
        const rem = 100 - w1;
        const w2 = Math.max(5, Math.round(rem * (0.3 + nextRand() * 0.55)));
        const w3 = rem - w2;
        if (w3 >= 2) {
          candidates.push([{ id: m1.id, weight: w1 }, { id: m2.id, weight: w2 }, { id: m3.id, weight: w3 }]);
        }
      }
    }

    const scored = [];
    for (const items of candidates) {
      const sim = MatSim.simulateBlend(items, proc);
      if (!sim.feasible) continue;

      let wSum = 0;
      let sqErr = 0;
      for (const p of MatSim.PROPS) {
        const w = weights[p.id] || 0;
        if (w <= 0) continue;
        const d = sim.props[p.id] - target[p.id];
        sqErr += w * d * d;
        wSum += w;
      }
      const rmse = wSum > 0 ? Math.sqrt(sqErr / wSum) : 0;
      const exploitScore = MatSim.clamp(100 - rmse * 1.8, 0, 100);

      // Novelty / Uncertainty score
      const vec = encodeComposition(items, featureIds);
      let minDist = 1.0;
      for (const ev of existingVecs) {
        const dist = Math.sqrt(sqDist(vec, ev));
        if (dist < minDist) minDist = dist;
      }
      const unc = sim.uncertainty
        ? (sim.uncertainty.stiffness + sim.uncertainty.hardness + sim.uncertainty.flexibility) / 3
        : 6.5;
      const exploreScore = MatSim.clamp(minDist * 75 + unc * 2.8, 0, 100);
      const acq = (1 - beta) * exploitScore + beta * exploreScore;

      const tr = (ko, en) => (MatSim.tr ? MatSim.tr(ko, en) : ko);
      const reason =
        beta >= 0.5 && exploreScore >= exploitScore
          ? tr('미탐색 영역·고불확실성 구간 정보 획득 (Exploration)', 'High-uncertainty region discovery (Exploration)')
          : (minDist > 0.35
            ? tr('목표 근접 신규 조합 검증 (Balanced UCB)', 'Novel blend near target properties (Balanced UCB)')
            : tr('목표 물성 최적점 정밀 확인 (Exploitation)', 'Precision validation near optimum (Exploitation)'));

      scored.push({
        items,
        vec,
        sim,
        rmse: +rmse.toFixed(1),
        exploitScore: +exploitScore.toFixed(1),
        exploreScore: +exploreScore.toFixed(1),
        acq: +acq.toFixed(1),
        minDist: +minDist.toFixed(2),
        reason
      });
    }

    scored.sort((a, b) => b.acq - a.acq);

    // Greedy batch diversity (Kriging Believer / space-filling distance >= 0.28)
    const batch = [];
    for (const cand of scored) {
      if (batch.length >= count) break;
      const tooClose = batch.some((b) => Math.sqrt(sqDist(b.vec, cand.vec)) < 0.28);
      if (!tooClose) batch.push(cand);
    }
    return batch;
  }

  MatSim.trainMLCalibration = trainMLCalibration;
  MatSim.predictMLResidual = predictMLResidual;
  MatSim.runMonteCarloAnalysis = runMonteCarloAnalysis;
  MatSim.recommendNextExperiments = recommendNextExperiments;
})(window);
