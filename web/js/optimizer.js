(function (global) {
  const MatSim = (global.MatSim = global.MatSim || {});

  function evaluateCandidate(items, target, weights, opts) {
    const sim = MatSim.simulateBlend(items, opts.processCond);
    let wSum = 0;
    let sqErr = 0;
    for (const p of MatSim.PROPS) {
      const w = weights[p.id] || 0;
      if (w <= 0) continue;
      const diff = sim.props[p.id] - target[p.id];
      sqErr += w * diff * diff;
      wSum += w;
    }
    const rmse = wSum > 0 ? Math.sqrt(sqErr / wSum) : 0;

    let penalty = 0;
    if (opts.strictFeasible && sim.warnings.length > 0) {
      penalty += sim.warnings.length * 16;
    }
    if (opts.maxCost > 0 && sim.cost > opts.maxCost) {
      penalty += 14 + ((sim.cost - opts.maxCost) / opts.maxCost) * 28;
    }
    if (opts.maxCo2 > 0 && sim.co2 > opts.maxCo2) {
      penalty += 14 + ((sim.co2 - opts.maxCo2) / opts.maxCo2) * 26;
    }
    if (opts.requiredCompliance && opts.requiredCompliance.length > 0) {
      for (const tag of opts.requiredCompliance) {
        if (!sim.compliance[tag]) penalty += 26;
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
    const normalizeArr = (arr) => {
      const s = arr.reduce((a, b) => a + b, 0);
      return arr.map((v) => v / s);
    };
    curW = normalizeArr(curW);
    let best = evaluateCandidate(ids.map((id, i) => ({ id, weight: curW[i] })), target, weights, opts);

    const steps = [0.08, 0.04, 0.02, 0.01];
    for (const step of steps) {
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
            const cand = evaluateCandidate(ids.map((id, idx) => ({ id, weight: nextW[idx] })), target, weights, opts);
            if (cand.loss + 1e-6 < best.loss) {
              curW = nextW;
              best = cand;
              improved = true;
            }
          }
        }
      }
    }

    let pairs = ids
      .map((id, i) => ({ id, pct: Math.round(curW[i] * 100) }))
      .filter((x) => x.pct >= 2)
      .sort((a, b) => b.pct - a.pct);

    if (pairs.length === 0) pairs = [{ id: ids[0], pct: 100 }];
    const total = pairs.reduce((a, b) => a + b.pct, 0);
    pairs[0].pct += 100 - total;

    const finalEval = evaluateCandidate(
      pairs.map((p) => ({ id: p.id, weight: p.pct })),
      target,
      weights,
      opts
    );
    const key = pairs.map((p) => p.id).slice().sort().join('+');
    return {
      key,
      ids: pairs.map((p) => p.id),
      pcts: pairs.map((p) => p.pct),
      ...finalEval
    };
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
    for (const m of allowed) {
      const res = evaluateCandidate([{ id: m.id, weight: 100 }], target, weights, opts);
      evalCount++;
      pool.push({ ids: [m.id], initW: [1], loss: res.loss });
    }

    // 2. All 2-material pairs
    const pairRatios = [0.05, 0.15, 0.25, 0.35, 0.50, 0.65, 0.75, 0.85, 0.95];
    const topPairs = [];
    if ((opts.maxMaterials || 3) >= 2) {
      for (let i = 0; i < allowed.length; i++) {
        for (let j = i + 1; j < allowed.length; j++) {
          let bestPair = null;
          for (const r of pairRatios) {
            const res = evaluateCandidate(
              [{ id: allowed[i].id, weight: r }, { id: allowed[j].id, weight: 1 - r }],
              target,
              weights,
              opts
            );
            evalCount++;
            if (!bestPair || res.loss < bestPair.loss) {
              bestPair = { ids: [allowed[i].id, allowed[j].id], initW: [r, 1 - r], loss: res.loss };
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
      const seedPairs = topPairs.slice(0, 24);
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
      for (const pair of seedPairs) {
        for (const m of allowed) {
          if (pair.ids.includes(m.id)) continue;
          const tIds = [pair.ids[0], pair.ids[1], m.id];
          const tKey = tIds.slice().sort().join('+');
          if (seenTri.has(tKey)) continue;
          seenTri.add(tKey);

          let bestTri = null;
          for (const tw of triWeights) {
            const res = evaluateCandidate(
              [{ id: tIds[0], weight: tw[0] }, { id: tIds[1], weight: tw[1] }, { id: tIds[2], weight: tw[2] }],
              target,
              weights,
              opts
            );
            evalCount++;
            if (!bestTri || res.loss < bestTri.loss) {
              bestTri = { ids: tIds, initW: tw, loss: res.loss };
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
      const seedTri = topTriplets.slice(0, 12);
      const quadAdd = [0.04, 0.12, 0.20];
      const seenQuad = new Set();
      for (const tri of seedTri) {
        for (const m of allowed) {
          if (tri.ids.includes(m.id)) continue;
          const qIds = [...tri.ids, m.id];
          const qKey = qIds.slice().sort().join('+');
          if (seenQuad.has(qKey)) continue;
          seenQuad.add(qKey);

          let bestQ = null;
          for (const a of quadAdd) {
            const scale = 1 - a;
            const qw = [tri.initW[0] * scale, tri.initW[1] * scale, tri.initW[2] * scale, a];
            const res = evaluateCandidate(
              qIds.map((id, idx) => ({ id, weight: qw[idx] })),
              target,
              weights,
              opts
            );
            evalCount++;
            if (!bestQ || res.loss < bestQ.loss) {
              bestQ = { ids: qIds, initW: qw, loss: res.loss };
            }
          }
          if (bestQ) pool.push(bestQ);
        }
      }
    }

    // Refine top 28 distinct candidates (rich pool for Pareto Frontier!)
    pool.sort((a, b) => a.loss - b.loss);
    const refined = [];
    const seenKey = new Set();

    for (const cand of pool.slice(0, 85)) {
      const ref = refineWeights(cand.ids, cand.initW, target, weights, opts);
      evalCount += 28;
      if (seenKey.has(ref.key)) continue;
      seenKey.add(ref.key);
      refined.push(ref);
      if (refined.length >= 28) break;
    }

    refined.sort((a, b) => a.loss - b.loss);

    const tr = (ko, en) => (MatSim.tr ? MatSim.tr(ko, en) : ko);
    const selected = [];
    for (const cand of refined) {
      if (selected.length === 0) {
        selected.push({ ...cand, tag: tr('최적 물성 매칭', 'Best Match') });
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
          item.tag = tr('가성비 우수 대안', 'Best Value');
        } else if (idx === minCo2Idx && item.sim.co2 < selected[0].sim.co2 * 0.85) {
          item.tag = tr('저탄소 ESG 대안', 'Low-Carbon ESG');
        } else if (idx === lightestIdx && item.sim.density < selected[0].sim.density - 0.04) {
          item.tag = tr('초경량 대안', 'Ultralight');
        } else if (item.ids.length <= 2) {
          item.tag = tr('단순 공정 대안', 'Simple 2-Part');
        } else {
          item.tag = tr(`추천 대안 #${idx + 1}`, `Alternative #${idx + 1}`);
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
      label: '목표 적합도 vs 원가(₩/kg)',
      labelEn: 'Match Score vs Cost (₩/kg)',
      xLabel: '원재료 단가 (천원/kg, 낮을수록 우수)',
      xLabelEn: 'Material Cost (₩k/kg, lower is better)',
      yLabel: '목표 적합도 (%, 높을수록 우수)',
      yLabelEn: 'Target Match (%, higher is better)',
      getX: (c) => +(c.sim.cost / 1000).toFixed(1),
      getY: (c) => c.matchScore,
      minX: true,
      maxY: true
    },
    stiffness_flexibility: {
      label: '강성 vs 유연성',
      labelEn: 'Stiffness vs Flexibility',
      xLabel: '강성 지수 (높을수록 우수)',
      xLabelEn: 'Stiffness Index (higher is better)',
      yLabel: '유연성 지수 (높을수록 우수)',
      yLabelEn: 'Flexibility Index (higher is better)',
      getX: (c) => c.sim.props.stiffness,
      getY: (c) => c.sim.props.flexibility,
      minX: false,
      maxY: true
    },
    lightweight_co2: {
      label: '경량성 vs 탄소발자국(CO₂)',
      labelEn: 'Lightweight vs CO₂ Footprint',
      xLabel: '탄소발자국 (kgCO₂e/kg, 낮을수록 우수)',
      xLabelEn: 'Carbon Footprint (kgCO₂e/kg, lower is better)',
      yLabel: '경량성 지수 (높을수록 우수)',
      yLabelEn: 'Lightweight Index (higher is better)',
      getX: (c) => c.sim.co2,
      getY: (c) => c.sim.props.lightweight,
      minX: true,
      maxY: true
    },
    thermal_cost: {
      label: '내열성 vs 원가(₩/kg)',
      labelEn: 'Thermal Resistance vs Cost',
      xLabel: '원재료 단가 (천원/kg, 낮을수록 우수)',
      xLabelEn: 'Material Cost (₩k/kg, lower is better)',
      yLabel: '내열성 지수 (높을수록 우수)',
      yLabelEn: 'Thermal Index (higher is better)',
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
  MatSim.recommendFormulations = recommendFormulations;
  MatSim.PARETO_MODES = PARETO_MODES;
  MatSim.computeParetoFront = computeParetoFront;
})(window);
