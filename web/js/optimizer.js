(function (global) {
  const MatSim = (global.MatSim = global.MatSim || {});

  function evaluateCandidate(items, target, weights, opts, fastMode) {
    const sim = MatSim.simulateBlend(items, opts.processCond, false, fastMode);
    let wSum = 0;
    let sqErr = 0;
    const PROPS = MatSim.PROPS;
    for (let i = 0; i < PROPS.length; i++) {
      const id = PROPS[i].id;
      const w = weights[id] || 0;
      if (w <= 0) continue;
      const diff = sim.props[id] - target[id];
      sqErr += w * diff * diff;
      wSum += w;
    }
    const rmse = wSum > 0 ? Math.sqrt(sqErr / wSum) : 0;

    let penalty = 0;
    const wCount = sim.warnCount !== undefined ? sim.warnCount : sim.warnings.length;
    if (opts.strictFeasible && wCount > 0) {
      penalty += wCount * 16;
    }
    if (opts.maxCost > 0 && sim.cost > opts.maxCost) {
      penalty += 14 + ((sim.cost - opts.maxCost) / opts.maxCost) * 28;
    }
    if (opts.maxCo2 > 0 && sim.co2 > opts.maxCo2) {
      penalty += 14 + ((sim.co2 - opts.maxCo2) / opts.maxCo2) * 26;
    }
    if (opts.requiredCompliance && opts.requiredCompliance.length > 0) {
      for (let i = 0; i < opts.requiredCompliance.length; i++) {
        if (!sim.compliance[opts.requiredCompliance[i]]) penalty += 26;
      }
    }
    if (opts.costPriority) {
      penalty += Math.min(10, (sim.cost / 45000) * 6);
    }
    if (opts.co2Priority) {
      penalty += Math.min(9, (sim.co2 / 12) * 5);
    }

    const loss = rmse + penalty;
    const matchScore = MatSim.clamp(Math.round((1 - rmse / 55) * 1000) / 10, 0, 100);
    return { sim, rmse, loss, matchScore };
  }

  function refineWeights(ids, initW, target, weights, opts) {
    let curW = initW.slice();
    let s = 0;
    for (let i = 0; i < curW.length; i++) s += curW[i];
    for (let i = 0; i < curW.length; i++) curW[i] /= s;

    const toItems = (arr) => ids.map((id, i) => ({ id, weight: arr[i] }));
    let best = evaluateCandidate(toItems(curW), target, weights, opts, true);

    const steps = [0.08, 0.04, 0.02, 0.01, 0.005];
    for (let si = 0; si < steps.length; si++) {
      const step = steps[si];
      let improved = true;
      let iter = 0;
      while (improved && iter < 12) {
        improved = false;
        iter++;
        for (let i = 0; i < ids.length; i++) {
          for (let j = 0; j < ids.length; j++) {
            if (i === j) continue;
            if (curW[j] - step < 0.02) continue;
            const nextW = curW.slice();
            nextW[i] += step;
            nextW[j] -= step;
            const cand = evaluateCandidate(toItems(nextW), target, weights, opts, true);
            if (cand.loss + 1e-6 < best.loss) {
              curW = nextW;
              best = cand;
              improved = true;
            }
          }
        }
      }
    }

    // Auto-healing compatibilizer injection if phase separation is detected
    const allowAdditive = !opts.allowedCats || opts.allowedCats.includes('additive');
    if (
      best.sim.compatAdvice &&
      allowAdditive &&
      !ids.includes('compatibilizer') &&
      ids.length < (opts.maxMaterials || 3)
    ) {
      const healedIds = [...ids, 'compatibilizer'];
      const healedW = curW.map((w) => w * 0.96).concat([0.04]);
      const healedEval = evaluateCandidate(
        healedIds.map((id, i) => ({ id, weight: healedW[i] })),
        target,
        weights,
        opts,
        true
      );
      if (healedEval.loss + 0.1 < best.loss) {
        ids = healedIds;
        curW = healedW;
      }
    }

    let pairs = ids
      .map((id, i) => ({ id, pct: Math.round(curW[i] * 100) }))
      .filter((x) => x.pct >= 2)
      .sort((a, b) => b.pct - a.pct);

    if (pairs.length === 0) pairs = [{ id: ids[0], pct: 100 }];
    const total = pairs.reduce((a, b) => a + b.pct, 0);
    pairs[0].pct += 100 - total;

    // Final full-detail evaluation (with localized synergies, warnings, and diagnostics)
    const finalEval = evaluateCandidate(
      pairs.map((p) => ({ id: p.id, weight: p.pct })),
      target,
      weights,
      opts,
      false
    );
    const key = pairs.map((p) => p.id).slice().sort().join('+');
    return {
      key,
      ids: pairs.map((p) => p.id),
      pcts: pairs.map((p) => p.pct),
      ...finalEval
    };
  }

  function explainBlend(sim, matchScore) {
    const tr = (ko, en) => (MatSim.tr ? MatSim.tr(ko, en) : ko);
    if (!sim || !sim.items || sim.items.length === 0) return '';
    const roleText = (cat) => {
      if (cat === 'matrix') return tr('기본 뼈대', 'core structure');
      if (cat === 'elastomer') return tr('부드러운 탄성·충격흡수', 'flex & drop protection');
      if (cat === 'fiber') return tr('강성·강도 보강', 'rigidity & strength');
      return tr('기능성 개질', 'targeted tuning');
    };
    const parts = sim.items.slice(0, 3).map((it) => {
      const nm = MatSim.matShort ? MatSim.matShort(it.mat) : it.mat.short;
      return `${nm} (${Math.round(it.weight * 100)}%, ${roleText(it.mat.category)})`;
    });
    const readiness = sim.readinessScore >= 85
      ? tr('양산 성형 준비 완료', 'factory-ready')
      : sim.readinessScore >= 65
        ? tr('표준 성형 가능', 'moldable')
        : tr('공정 주의 필요', 'needs process care');
    return tr(
      `${parts.join(' + ')} 조합으로 목표 ${matchScore.toFixed(1)}% 일치 · ${readiness} (${sim.readinessScore}/100)`,
      `${parts.join(' + ')} achieves ${matchScore.toFixed(1)}% match · ${readiness} (${sim.readinessScore}/100)`
    );
  }

  function recommendFormulations(target, weights, opts) {
    const t0 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    let evalCount = 0;
    const allowedCats = opts.allowedCats || ['matrix', 'elastomer', 'fiber', 'additive'];
    const allowed = MatSim.MATERIALS.filter((m) => allowedCats.includes(m.category));
    if (allowed.length === 0) {
      return { results: [], allRefined: [], evalCount: 0, elapsedMs: 0 };
    }

    const pool = [];

    // 1. Single materials
    for (let i = 0; i < allowed.length; i++) {
      const m = allowed[i];
      const res = evaluateCandidate([{ id: m.id, weight: 100 }], target, weights, opts, true);
      evalCount++;
      pool.push({ ids: [m.id], initW: [1], loss: res.loss, cost: res.sim.cost, co2: res.sim.co2, density: res.sim.density, rmse: res.rmse });
    }

    // 2. All 2-material pairs
    const pairRatios = [0.05, 0.15, 0.25, 0.35, 0.50, 0.65, 0.75, 0.85, 0.95];
    const topPairs = [];
    if ((opts.maxMaterials || 3) >= 2) {
      for (let i = 0; i < allowed.length; i++) {
        for (let j = i + 1; j < allowed.length; j++) {
          let bestPair = null;
          for (let ri = 0; ri < pairRatios.length; ri++) {
            const r = pairRatios[ri];
            const res = evaluateCandidate(
              [{ id: allowed[i].id, weight: r }, { id: allowed[j].id, weight: 1 - r }],
              target,
              weights,
              opts,
              true
            );
            evalCount++;
            if (!bestPair || res.loss < bestPair.loss) {
              bestPair = {
                ids: [allowed[i].id, allowed[j].id],
                initW: [r, 1 - r],
                loss: res.loss,
                cost: res.sim.cost,
                co2: res.sim.co2,
                density: res.sim.density,
                rmse: res.rmse
              };
            }
          }
          if (bestPair) {
            pool.push(bestPair);
            topPairs.push(bestPair);
          }
        }
      }
    }

    topPairs.sort((a, b) => a.loss - b.loss);

    // 3. Smart 3-material triplets
    const topTriplets = [];
    if ((opts.maxMaterials || 3) >= 3 && allowed.length >= 3) {
      const seedPairs = topPairs.slice(0, 26);
      const triWeights = [
        [0.65, 0.25, 0.10],
        [0.50, 0.35, 0.15],
        [0.45, 0.30, 0.25],
        [0.75, 0.20, 0.05],
        [0.60, 0.35, 0.05],
        [0.35, 0.50, 0.15],
        [0.35, 0.35, 0.30],
        [0.25, 0.60, 0.15]
      ];
      const seenTri = new Set();
      for (let pi = 0; pi < seedPairs.length; pi++) {
        const pair = seedPairs[pi];
        for (let mi = 0; mi < allowed.length; mi++) {
          const m = allowed[mi];
          if (pair.ids.includes(m.id)) continue;
          const tIds = [pair.ids[0], pair.ids[1], m.id];
          const tKey = tIds.slice().sort().join('+');
          if (seenTri.has(tKey)) continue;
          seenTri.add(tKey);

          let bestTri = null;
          for (let ti = 0; ti < triWeights.length; ti++) {
            const tw = triWeights[ti];
            const res = evaluateCandidate(
              [{ id: tIds[0], weight: tw[0] }, { id: tIds[1], weight: tw[1] }, { id: tIds[2], weight: tw[2] }],
              target,
              weights,
              opts,
              true
            );
            evalCount++;
            if (!bestTri || res.loss < bestTri.loss) {
              bestTri = {
                ids: tIds,
                initW: tw,
                loss: res.loss,
                cost: res.sim.cost,
                co2: res.sim.co2,
                density: res.sim.density,
                rmse: res.rmse
              };
            }
          }
          if (bestTri) {
            pool.push(bestTri);
            topTriplets.push(bestTri);
          }
        }
      }
    }

    topTriplets.sort((a, b) => a.loss - b.loss);

    // 4. Smart 4-material blends
    if ((opts.maxMaterials || 3) >= 4 && allowed.length >= 4) {
      const seedTri = topTriplets.slice(0, 14);
      const quadAdd = [0.04, 0.12, 0.20];
      const seenQuad = new Set();
      for (let ti = 0; ti < seedTri.length; ti++) {
        const tri = seedTri[ti];
        for (let mi = 0; mi < allowed.length; mi++) {
          const m = allowed[mi];
          if (tri.ids.includes(m.id)) continue;
          const qIds = [...tri.ids, m.id];
          const qKey = qIds.slice().sort().join('+');
          if (seenQuad.has(qKey)) continue;
          seenQuad.add(qKey);

          let bestQ = null;
          for (let ai = 0; ai < quadAdd.length; ai++) {
            const a = quadAdd[ai];
            const scale = 1 - a;
            const qw = [tri.initW[0] * scale, tri.initW[1] * scale, tri.initW[2] * scale, a];
            const res = evaluateCandidate(
              qIds.map((id, idx) => ({ id, weight: qw[idx] })),
              target,
              weights,
              opts,
              true
            );
            evalCount++;
            if (!bestQ || res.loss < bestQ.loss) {
              bestQ = {
                ids: qIds,
                initW: qw,
                loss: res.loss,
                cost: res.sim.cost,
                co2: res.sim.co2,
                density: res.sim.density,
                rmse: res.rmse
              };
            }
          }
          if (bestQ) pool.push(bestQ);
        }
      }
    }

    // 5. Multi-Objective Diversity Seeding for Rich Pareto Frontier
    pool.sort((a, b) => a.loss - b.loss);
    const seedQueue = pool.slice(0, 60);
    const viable = pool.filter((c) => c.loss <= (pool[0] ? pool[0].loss + 14 : 99));
    const lowCostSeeds = viable.slice().sort((a, b) => a.cost - b.cost).slice(0, 12);
    const lowCo2Seeds = viable.slice().sort((a, b) => a.co2 - b.co2).slice(0, 10);
    const lightSeeds = viable.slice().sort((a, b) => a.density - b.density).slice(0, 8);
    seedQueue.push(...lowCostSeeds, ...lowCo2Seeds, ...lightSeeds);

    const refined = [];
    const seenKey = new Set();

    for (let i = 0; i < seedQueue.length; i++) {
      const cand = seedQueue[i];
      const ref = refineWeights(cand.ids, cand.initW, target, weights, opts);
      evalCount += 32;
      if (seenKey.has(ref.key)) continue;
      seenKey.add(ref.key);
      refined.push(ref);
      if (refined.length >= 32) break;
    }

    refined.sort((a, b) => a.loss - b.loss);

    const tr = (ko, en) => (MatSim.tr ? MatSim.tr(ko, en) : ko);
    const selected = [];
    for (const cand of refined) {
      if (selected.length === 0) {
        selected.push({ ...cand, tag: tr('최적 추천', 'Best Match') });
        continue;
      }
      const sig = cand.ids.slice(0, 2).sort().join('+');
      const dupSig = selected.some((s) => s.ids.slice(0, 2).sort().join('+') === sig);
      if (!dupSig || selected.length < 2) {
        selected.push(cand);
      }
      if (selected.length >= 5) break;
    }

    for (const cand of refined) {
      if (selected.length >= 5) break;
      if (!selected.some((s) => s.key === cand.key)) {
        selected.push(cand);
      }
    }

    if (selected.length > 1) {
      const minCostIdx = selected.reduce(
        (bi, cur, idx, arr) => (idx > 0 && cur.sim.cost < arr[bi].sim.cost ? idx : bi),
        1
      );
      const minCo2Idx = selected.reduce(
        (bi, cur, idx, arr) => (idx > 0 && cur.sim.co2 < arr[bi].sim.co2 ? idx : bi),
        1
      );
      const lightestIdx = selected.reduce(
        (bi, cur, idx, arr) => (idx > 0 && cur.sim.density < arr[bi].sim.density ? idx : bi),
        1
      );

      selected.forEach((item, idx) => {
        if (idx === 0) return;
        if (idx === minCostIdx && item.sim.cost < selected[0].sim.cost * 0.92) {
          item.tag = tr('가성비 우수', 'Best Value');
        } else if (idx === minCo2Idx && item.sim.co2 < selected[0].sim.co2 * 0.85) {
          item.tag = tr('저탄소 친환경', 'Low Carbon');
        } else if (idx === lightestIdx && item.sim.density < selected[0].sim.density - 0.04) {
          item.tag = tr('초경량 대안', 'Ultralight');
        } else if (item.ids.length <= 2) {
          item.tag = tr('단순 2종 배합', 'Simple 2-Part');
        } else {
          item.tag = tr(`추천 대안 #${idx + 1}`, `Option #${idx + 1}`);
        }
      });
    }

    const t1 = typeof performance !== 'undefined' ? performance.now() : Date.now();
    return {
      results: selected,
      allRefined: refined,
      evalCount,
      elapsedMs: Math.round(t1 - t0)
    };
  }

  // Pareto Frontier Trade-off Modes
  const PARETO_MODES = {
    match_cost: {
      label: '목표 일치도 vs 원가(₩/kg)',
      labelEn: 'Match Score vs Cost (₩/kg)',
      xLabel: '원재료 단가 (천원/kg, 낮을수록 유리)',
      xLabelEn: 'Material Cost (₩k/kg, lower is better)',
      yLabel: '목표 일치도 (%, 높을수록 유리)',
      yLabelEn: 'Target Match (%, higher is better)',
      getX: (c) => +(c.sim.cost / 1000).toFixed(1),
      getY: (c) => c.matchScore,
      minX: true,
      maxY: true
    },
    stiffness_flexibility: {
      label: '강성(단단함) vs 유연성(휘어짐)',
      labelEn: 'Stiffness vs Flexibility',
      xLabel: '강성 점수 (높을수록 뻣뻣함)',
      xLabelEn: 'Stiffness Score (higher = stiffer)',
      yLabel: '유연성 점수 (높을수록 잘 휨)',
      yLabelEn: 'Flexibility Score (higher = bendier)',
      getX: (c) => c.sim.props.stiffness,
      getY: (c) => c.sim.props.flexibility,
      minX: false,
      maxY: true
    },
    lightweight_co2: {
      label: '가벼움 vs 탄소 배출(CO₂)',
      labelEn: 'Light Weight vs Carbon Footprint',
      xLabel: '탄소 배출 (kgCO₂e/kg, 낮을수록 친환경)',
      xLabelEn: 'Carbon Footprint (kgCO₂e/kg, lower is greener)',
      yLabel: '경량성 점수 (높을수록 가벼움)',
      yLabelEn: 'Lightness Score (higher = lighter)',
      getX: (c) => c.sim.co2,
      getY: (c) => c.sim.props.lightweight,
      minX: true,
      maxY: true
    },
    thermal_cost: {
      label: '내열성(열 견딤) vs 원가(₩/kg)',
      labelEn: 'Heat Resistance vs Cost',
      xLabel: '원재료 단가 (천원/kg, 낮을수록 유리)',
      xLabelEn: 'Material Cost (₩k/kg, lower is better)',
      yLabel: '내열성 점수 (높을수록 고열 견딤)',
      yLabelEn: 'Heat Resistance (higher = hotter)',
      getX: (c) => +(c.sim.cost / 1000).toFixed(1),
      getY: (c) => c.sim.props.thermal,
      minX: true,
      maxY: true
    }
  };

  function computeParetoFront(candidates, modeId) {
    const mode = PARETO_MODES[modeId] || PARETO_MODES.match_cost;
    const pts = candidates.map((cand, idx) => ({
      idx,
      cand,
      x: mode.getX(cand),
      y: mode.getY(cand),
      isPareto: true
    }));

    for (let i = 0; i < pts.length; i++) {
      for (let j = 0; j < pts.length; j++) {
        if (i === j) continue;
        const xBetterOrEq = mode.minX ? pts[j].x <= pts[i].x : pts[j].x >= pts[i].x;
        const yBetterOrEq = mode.maxY ? pts[j].y >= pts[i].y : pts[j].y <= pts[i].y;
        const strictlyBetter =
          (mode.minX ? pts[j].x < pts[i].x : pts[j].x > pts[i].x) ||
          (mode.maxY ? pts[j].y > pts[i].y : pts[j].y < pts[i].y);
        if (xBetterOrEq && yBetterOrEq && strictlyBetter) {
          pts[i].isPareto = false;
          break;
        }
      }
    }

    const front = pts.filter((p) => p.isPareto).sort((a, b) => a.x - b.x);
    return { mode, points: pts, front };
  }

  MatSim.evaluateCandidate = evaluateCandidate;
  MatSim.explainBlend = explainBlend;
  MatSim.recommendFormulations = recommendFormulations;
  MatSim.PARETO_MODES = PARETO_MODES;
  MatSim.computeParetoFront = computeParetoFront;
})(window);
