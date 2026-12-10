(function (global) {
  const MatSim = (global.MatSim = global.MatSim || {});
  const tr = (ko, en) => (MatSim.tr ? MatSim.tr(ko, en) : ko);

  function renderStackedBar(items) {
    return items
      .map((it, idx) => {
        const pct = Math.round(it.weight * 100);
        const color = MatSim.CHART_COLORS[idx % MatSim.CHART_COLORS.length];
        const name = MatSim.matName ? MatSim.matName(it.mat) : it.mat.name;
        return `<div style="width:${pct}%; background:${color};" title="${name}: ${pct}%" class="h-full transition-all duration-150"></div>`;
      })
      .join('');
  }

  function renderRadarSVG(primaryProps, overlayProps = null, uncertainty = null, primaryLabel = null) {
    const pLbl = primaryLabel || tr('예측치', 'Predicted');
    const size = 340;
    const cx = 170;
    const cy = 158;
    const rMax = 96;
    const PROPS = MatSim.PROPS;
    const n = PROPS.length;

    const pt = (idx, val) => {
      const angle = -Math.PI / 2 + (2 * Math.PI * idx) / n;
      const r = (MatSim.clamp(val, 0, 100) / 100) * rMax;
      return [cx + r * Math.cos(angle), cy + r * Math.sin(angle)];
    };

    const polyPoints = (propObj) =>
      PROPS.map((p, i) => pt(i, propObj[p.id] || 0).map((v) => v.toFixed(1)).join(',')).join(' ');

    const rings = [25, 50, 75, 100]
      .map((lvl) => {
        const pts = PROPS.map((_, i) => pt(i, lvl).map((v) => v.toFixed(1)).join(',')).join(' ');
        return `<polygon points="${pts}" fill="none" stroke="var(--border)" stroke-width="1" stroke-dasharray="${lvl === 100 ? 'none' : '3,3'}" />`;
      })
      .join('');

    const radarShortEn = {
      hardness: 'Hardness',
      stiffness: 'Stiffness',
      flexibility: 'Flexibility',
      tensile: 'Strength',
      thermal: 'Heat',
      lightweight: 'Lightness'
    };

    const axes = PROPS.map((p, i) => {
      const [x2, y2] = pt(i, 100);
      const angle = -Math.PI / 2 + (2 * Math.PI * i) / n;
      const lx = cx + (rMax + 24) * Math.cos(angle);
      const ly = cy + (rMax + 20) * Math.sin(angle);
      const anchor = Math.abs(Math.cos(angle)) < 0.2 ? 'middle' : Math.cos(angle) > 0 ? 'start' : 'end';
      const lbl = MatSim.isEn && MatSim.isEn()
        ? (radarShortEn[p.id] || p.en)
        : (p.label || '').split(' (')[0];
      return `
        <line x1="${cx}" y1="${cy}" x2="${x2.toFixed(1)}" y2="${y2.toFixed(1)}" stroke="var(--border)" stroke-width="1" />
        <text x="${lx.toFixed(1)}" y="${(ly + 4).toFixed(1)}" text-anchor="${anchor}" fill="var(--foreground)" font-size="12" font-weight="600">${lbl}</text>
      `;
    }).join('');

    let uncSvg = '';
    if (uncertainty) {
      const hiObj = {};
      const loObj = {};
      for (const p of PROPS) {
        const u = uncertainty[p.id] || 0;
        hiObj[p.id] = MatSim.clamp((primaryProps[p.id] || 0) + u, 0, 100);
        loObj[p.id] = MatSim.clamp((primaryProps[p.id] || 0) - u, 0, 100);
      }
      uncSvg = `
        <polygon points="${polyPoints(hiObj)}" fill="var(--chart-3)" fill-opacity="0.12" stroke="var(--chart-3)" stroke-width="1" stroke-dasharray="2,2" />
        <polygon points="${polyPoints(loObj)}" fill="none" stroke="var(--chart-3)" stroke-width="1" stroke-dasharray="2,2" />
      `;
    }

    const overlaySvg = overlayProps
      ? `<polygon class="radar-poly" points="${polyPoints(overlayProps)}" fill="var(--chart-2)" fill-opacity="0.14" stroke="var(--chart-2)" stroke-width="2" stroke-dasharray="5,4" />`
      : '';

    const primarySvg = `<polygon class="radar-poly" points="${polyPoints(primaryProps)}" fill="var(--chart-1)" fill-opacity="0.24" stroke="var(--chart-1)" stroke-width="2.5" />`;

    const dotsSvg = PROPS.map((p, i) => {
      const val = primaryProps[p.id] || 0;
      const [x, y] = pt(i, val);
      const uTxt = uncertainty && uncertainty[p.id] ? ` (±${uncertainty[p.id]})` : '';
      const lbl = MatSim.propLabel ? MatSim.propLabel(p) : p.label;
      return `
        <circle cx="${x.toFixed(1)}" cy="${y.toFixed(1)}" r="4" fill="var(--chart-1)" stroke="var(--card)" stroke-width="1.5">
          <title>${lbl} (${pLbl}): ${val}${uTxt}</title>
        </circle>
      `;
    }).join('');

    return `
      <svg viewBox="0 0 ${size} 316" class="w-full h-auto select-none" role="img" aria-label="${tr('물리적 특성 레이더 차트', 'Physical Properties Radar Chart')}">
        ${rings}
        ${axes}
        ${uncSvg}
        ${overlaySvg}
        ${primarySvg}
        ${dotsSvg}
        <text x="${cx + 4}" y="${cy - rMax * 0.5 + 4}" fill="var(--muted-foreground)" font-size="12">50</text>
        <text x="${cx + 4}" y="${cy - rMax + 12}" fill="var(--muted-foreground)" font-size="12">100</text>
      </svg>
    `;
  }

  function renderParetoSVG(pareto, selectedKey) {
    if (!pareto || !pareto.points || pareto.points.length === 0) {
      return `<div class="text-xs text-[var(--muted-foreground)] py-8 text-center">${tr('파레토 분석 데이터가 없습니다.', 'No Pareto frontier data available.')}</div>`;
    }
    const W = 520;
    const H = 260;
    const padL = 54;
    const padR = 20;
    const padT = 18;
    const padB = 42;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const xs = pareto.points.map((p) => p.x);
    const ys = pareto.points.map((p) => p.y);
    let minX = Math.min(...xs), maxX = Math.max(...xs);
    let minY = Math.min(...ys), maxY = Math.max(...ys);
    if (maxX - minX < 1e-4) { minX -= 1; maxX += 1; }
    if (maxY - minY < 1e-4) { minY -= 1; maxY += 1; }
    const xPad = (maxX - minX) * 0.08;
    const yPad = (maxY - minY) * 0.1;
    minX -= xPad; maxX += xPad;
    minY -= yPad; maxY += yPad;

    const sx = (v) => padL + ((v - minX) / (maxX - minX)) * plotW;
    const sy = (v) => padT + plotH - ((v - minY) / (maxY - minY)) * plotH;

    let grid = '';
    for (let i = 0; i <= 4; i++) {
      const gx = padL + (plotW * i) / 4;
      const gy = padT + (plotH * i) / 4;
      const vx = minX + ((maxX - minX) * i) / 4;
      const vy = maxY - ((maxY - minY) * i) / 4;
      grid += `<line x1="${gx.toFixed(1)}" y1="${padT}" x2="${gx.toFixed(1)}" y2="${padT + plotH}" stroke="var(--border)" stroke-width="1" stroke-dasharray="3,3" />`;
      grid += `<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${padL + plotW}" y2="${gy.toFixed(1)}" stroke="var(--border)" stroke-width="1" stroke-dasharray="3,3" />`;
      grid += `<text x="${gx.toFixed(1)}" y="${H - 22}" text-anchor="middle" fill="var(--muted-foreground)" font-size="12">${vx.toFixed(vx >= 10 ? 0 : 1)}</text>`;
      grid += `<text x="${padL - 8}" y="${(gy + 4).toFixed(1)}" text-anchor="end" fill="var(--muted-foreground)" font-size="12">${vy.toFixed(vy >= 10 ? 0 : 1)}</text>`;
    }

    const frontPath = pareto.front.map((p) => `${sx(p.x).toFixed(1)},${sy(p.y).toFixed(1)}`).join(' ');
    const frontLine =
      pareto.front.length >= 2
        ? `<polyline points="${frontPath}" fill="none" stroke="var(--chart-1)" stroke-width="2.2" stroke-dasharray="6,3" />`
        : '';

    const dots = pareto.points
      .map((p) => {
        const cx = sx(p.x).toFixed(1);
        const cy = sy(p.y).toFixed(1);
        const isSel = p.cand.key === selectedKey;
        const comp = p.cand.sim.items.map((it) => `${MatSim.matShort ? MatSim.matShort(it.mat) : it.mat.short} ${Math.round(it.weight * 100)}%`).join(' + ');
        const fill = isSel ? 'var(--chart-2)' : p.isPareto ? 'var(--chart-1)' : 'var(--muted-foreground)';
        const r = isSel ? 7.5 : p.isPareto ? 5.5 : 4;
        const opacity = isSel || p.isPareto ? '1' : '0.45';
        return `
          <g class="cursor-pointer" onclick="selectParetoPoint(${p.idx})">
            ${isSel ? `<circle cx="${cx}" cy="${cy}" r="11" fill="var(--chart-2)" fill-opacity="0.22" />` : ''}
            <circle cx="${cx}" cy="${cy}" r="${r}" fill="${fill}" fill-opacity="${opacity}" stroke="var(--card)" stroke-width="1.5">
              <title>${p.isPareto ? tr('[파레토 최적] ', '[Pareto Optimal] ') : ''}${comp} | X=${p.x}, Y=${p.y} | ${tr('일치', 'Match')} ${p.cand.matchScore}%</title>
            </circle>
          </g>
        `;
      })
      .join('');

    const xAxisLbl = tr(pareto.mode.xLabel, pareto.mode.xLabelEn || pareto.mode.xLabel);
    const yAxisLbl = tr(pareto.mode.yLabel, pareto.mode.yLabelEn || pareto.mode.yLabel);

    return `
      <svg viewBox="0 0 ${W} ${H}" class="w-full h-auto select-none" role="img" aria-label="${tr('파레토 프론티어 트레이드오프 차트', 'Pareto Frontier Trade-off Chart')}">
        <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="var(--background)" rx="6" />
        ${grid}
        ${frontLine}
        ${dots}
        <text x="${padL + plotW / 2}" y="${H - 4}" text-anchor="middle" fill="var(--foreground)" font-size="12" font-weight="600">${xAxisLbl}</text>
        <text x="14" y="${padT + plotH / 2}" text-anchor="middle" fill="var(--foreground)" font-size="12" font-weight="600" transform="rotate(-90 14 ${padT + plotH / 2})">${yAxisLbl}</text>
      </svg>
    `;
  }

  function renderHistogramSVG(mc) {
    const W = 520;
    const H = 220;
    const padL = 38;
    const padR = 16;
    const padT = 22;
    const padB = 34;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const maxC = Math.max(1, ...mc.bins.map((b) => b.count));
    const sx = (v) => padL + ((v - mc.spanLo) / Math.max(0.1, mc.spanHi - mc.spanLo)) * plotW;

    const bars = mc.bins
      .map((b) => {
        const x1 = sx(b.lo);
        const x2 = sx(b.hi);
        const bw = Math.max(2, x2 - x1 - 2);
        const bh = (b.count / maxC) * plotH;
        const y = padT + plotH - bh;
        const mid = (b.lo + b.hi) / 2;
        const inSpec = mid >= mc.lsl && mid <= mc.usl;
        const fill = inSpec ? 'var(--chart-1)' : 'var(--error)';
        return `
          <rect x="${(x1 + 1).toFixed(1)}" y="${y.toFixed(1)}" width="${bw.toFixed(1)}" height="${bh.toFixed(1)}" rx="2" fill="${fill}" fill-opacity="0.8">
            <title>${b.lo.toFixed(1)} ~ ${b.hi.toFixed(1)}: ${b.count}${tr('회', ' trials')}</title>
          </rect>
        `;
      })
      .join('');

    const lslX = MatSim.clamp(sx(mc.lsl), padL, padL + plotW).toFixed(1);
    const uslX = MatSim.clamp(sx(mc.usl), padL, padL + plotW).toFixed(1);
    const meanX = MatSim.clamp(sx(mc.mean), padL, padL + plotW).toFixed(1);

    return `
      <svg viewBox="0 0 ${W} ${H}" class="w-full h-auto select-none" role="img" aria-label="${tr('Monte Carlo 양산 분포 히스토그램', 'Monte Carlo Distribution Histogram')}">
        <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="var(--background)" rx="6" />
        ${bars}
        <line x1="${lslX}" y1="${padT}" x2="${lslX}" y2="${padT + plotH}" stroke="var(--warning)" stroke-width="2" stroke-dasharray="4,3" />
        <text x="${lslX}" y="${padT - 5}" text-anchor="middle" fill="var(--warning)" font-size="12" font-weight="700">${tr('최소', 'Min')} ${mc.lsl}</text>
        <line x1="${uslX}" y1="${padT}" x2="${uslX}" y2="${padT + plotH}" stroke="var(--warning)" stroke-width="2" stroke-dasharray="4,3" />
        <text x="${uslX}" y="${padT - 5}" text-anchor="middle" fill="var(--warning)" font-size="12" font-weight="700">${tr('최대', 'Max')} ${mc.usl}</text>
        <line x1="${meanX}" y1="${padT}" x2="${meanX}" y2="${padT + plotH}" stroke="var(--foreground)" stroke-width="1.5" />
        <text x="${padL}" y="${H - 10}" text-anchor="start" fill="var(--muted-foreground)" font-size="12">${mc.spanLo.toFixed(1)}</text>
        <text x="${padL + plotW / 2}" y="${H - 10}" text-anchor="middle" fill="var(--foreground)" font-size="12" font-weight="600">${tr('평균', 'Mean')} ${mc.mean} ± ${mc.std}</text>
        <text x="${padL + plotW}" y="${H - 10}" text-anchor="end" fill="var(--muted-foreground)" font-size="12">${mc.spanHi.toFixed(1)}</text>
      </svg>
    `;
  }

  function renderTornadoSVG(tornado) {
    if (!tornado || tornado.length === 0) return '';
    const W = 520;
    const rowH = 34;
    const padT = 14;
    const padB = 26;
    const H = padT + padB + tornado.length * rowH;
    const labelW = 168;
    const plotW = W - labelW - 24;
    const midX = labelW + plotW / 2;

    const maxAbs = Math.max(0.5, ...tornado.map((t) => Math.max(Math.abs(t.lowDelta), Math.abs(t.highDelta))));

    const rows = tornado
      .map((item, idx) => {
        const y = padT + idx * rowH;
        const barY = y + 6;
        const barH = 18;
        const drawBar = (delta, color) => {
          const w = (Math.abs(delta) / maxAbs) * (plotW / 2 - 22);
          const x = delta >= 0 ? midX : midX - w;
          return `<rect x="${x.toFixed(1)}" y="${barY}" width="${Math.max(1.5, w).toFixed(1)}" height="${barH}" rx="3" fill="${color}" fill-opacity="0.82" />`;
        };
        return `
          <text x="${labelW - 8}" y="${barY + 13}" text-anchor="end" fill="var(--foreground)" font-size="12" font-weight="500">${item.label}</text>
          ${drawBar(item.lowDelta, 'var(--chart-2)')}
          ${drawBar(item.highDelta, 'var(--chart-1)')}
          <text x="${W - 4}" y="${barY + 13}" text-anchor="end" fill="var(--muted-foreground)" font-size="12">Δ${item.swing.toFixed(1)}</text>
        `;
      })
      .join('');

    return `
      <svg viewBox="0 0 ${W} ${H}" class="w-full h-auto select-none" role="img" aria-label="${tr('민감도 토네이도 차트', 'Tornado Sensitivity Chart')}">
        <line x1="${midX.toFixed(1)}" y1="${padT}" x2="${midX.toFixed(1)}" y2="${H - padB}" stroke="var(--border)" stroke-width="1.5" />
        ${rows}
        <text x="${midX.toFixed(1)}" y="${H - 6}" text-anchor="middle" fill="var(--muted-foreground)" font-size="12">${tr('기준값(0) 대비 변동폭', 'Delta from Baseline')} (±${maxAbs.toFixed(1)})</text>
      </svg>
    `;
  }

  function renderStressStrainSVG(curves) {
    if (!curves || !curves.ssPoints || curves.ssPoints.length < 2) return '';
    const W = 468;
    const H = 206;
    const padL = 58;
    const padR = 18;
    const padT = 24;
    const padB = 36;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const pts = curves.ssPoints;
    const maxX = Math.max(1, pts[pts.length - 1].strain * 1.08);
    const maxY = Math.max(5, Math.max(...pts.map((p) => p.stress)) * 1.15);

    const sx = (v) => padL + (v / maxX) * plotW;
    const sy = (v) => padT + plotH - (v / maxY) * plotH;

    let grid = '';
    for (let i = 0; i <= 4; i++) {
      const gx = padL + (plotW * i) / 4;
      const gy = padT + (plotH * i) / 4;
      const vx = (maxX * i) / 4;
      const vy = maxY - (maxY * i) / 4;
      grid += `<line x1="${gx.toFixed(1)}" y1="${padT}" x2="${gx.toFixed(1)}" y2="${padT + plotH}" stroke="var(--border)" stroke-width="1" stroke-dasharray="3,3" />`;
      grid += `<line x1="${padL}" y1="${gy.toFixed(1)}" x2="${padL + plotW}" y2="${gy.toFixed(1)}" stroke="var(--border)" stroke-width="1" stroke-dasharray="3,3" />`;
      grid += `<text x="${gx.toFixed(1)}" y="${H - 20}" text-anchor="middle" fill="var(--muted-foreground)" font-size="11">${vx >= 20 ? Math.round(vx) : vx.toFixed(1)}%</text>`;
      grid += `<text x="${padL - 7}" y="${(gy + 3.5).toFixed(1)}" text-anchor="end" fill="var(--muted-foreground)" font-size="11">${Math.round(vy)}</text>`;
    }

    const linePts = pts.map((p) => `${sx(p.strain).toFixed(1)},${sy(p.stress).toFixed(1)}`).join(' ');
    const last = pts[pts.length - 1];
    const areaPts = `${padL.toFixed(1)},${(padT + plotH).toFixed(1)} ${linePts} ${sx(last.strain).toFixed(1)},${(padT + plotH).toFixed(1)}`;

    let yieldMarker = '';
    if (curves.mode === 'ductile' && curves.yieldStrain < last.strain * 0.85) {
      const yx = sx(curves.yieldStrain).toFixed(1);
      const yy = sy(curves.yieldStress).toFixed(1);
      yieldMarker = `
        <line x1="${yx}" y1="${yy}" x2="${yx}" y2="${padT + plotH}" stroke="var(--chart-3)" stroke-width="1.2" stroke-dasharray="3,3" />
        <circle cx="${yx}" cy="${yy}" r="3.5" fill="var(--chart-3)" stroke="var(--card)" stroke-width="1.2" />
        <text x="${yx}" y="${Math.max(padT + 11, Number(yy) - 6)}" text-anchor="middle" fill="var(--chart-3)" font-size="10.5" font-weight="700">${tr('항복', 'Yield')}</text>
      `;
    }

    const bx = sx(last.strain).toFixed(1);
    const by = sy(last.stress).toFixed(1);
    const modeLabel = curves.mode === 'brittle'
      ? tr('갑자기 부러짐 (취성)', 'Snaps Suddenly (Brittle)')
      : curves.mode === 'elastomer'
        ? tr('고무처럼 길게 늘어남 (탄성)', 'Stretches Far (Elastic)')
        : tr('휘어진 뒤 버팀 (연성)', 'Bends Safely (Ductile)');

    return `
      <svg viewBox="0 0 ${W} ${H}" class="w-full h-auto select-none" role="img" aria-label="${tr('응력-변형률 거동 곡선', 'Stress-Strain Behavior Curve')}">
        <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="var(--background)" rx="6" />
        ${grid}
        <polygon points="${areaPts}" fill="var(--chart-1)" fill-opacity="0.15" />
        <polyline points="${linePts}" fill="none" stroke="var(--chart-1)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
        ${yieldMarker}
        <circle cx="${bx}" cy="${by}" r="4.2" fill="var(--chart-2)" stroke="var(--card)" stroke-width="1.5">
          <title>${tr('파단점', 'Break')}: ${curves.breakPct}% / ${Math.round(last.stress)} MPa</title>
        </circle>
        <text x="${Math.min(padL + plotW - 18, Number(bx))}" y="${Math.max(padT + 12, Number(by) - 7)}" text-anchor="end" fill="var(--chart-2)" font-size="10.5" font-weight="700">${tr('파단', 'Break')} ${curves.breakPct}%</text>
        <text x="${padL + 6}" y="${padT - 7}" text-anchor="start" fill="var(--primary)" font-size="11" font-weight="700">${modeLabel}</text>
        <text x="${padL + plotW}" y="${padT - 7}" text-anchor="end" fill="var(--muted-foreground)" font-size="10.5">E=${curves.E_GPa} GPa · UTS=${curves.utsMPa} MPa</text>
        <text x="${padL + plotW / 2}" y="${H - 4}" text-anchor="middle" fill="var(--foreground)" font-size="11" font-weight="600">${tr('늘어남 · 변형률 (%)', 'Stretch / Strain (%)')}</text>
        <text x="13" y="${padT + plotH / 2}" text-anchor="middle" fill="var(--foreground)" font-size="11" font-weight="600" transform="rotate(-90 13 ${padT + plotH / 2})">${tr('응력 (MPa)', 'Stress (MPa)')}</text>
      </svg>
    `;
  }

  function renderTempModulusSVG(curves) {
    if (!curves || !curves.tempPoints || curves.tempPoints.length < 2) return '';
    const W = 468;
    const H = 206;
    const padL = 58;
    const padR = 18;
    const padT = 24;
    const padB = 36;
    const plotW = W - padL - padR;
    const plotH = H - padT - padB;

    const minT = -40;
    const maxT = 220;
    const maxY = 125;

    const sx = (t) => padL + ((t - minT) / (maxT - minT)) * plotW;
    const sy = (pct) => padT + plotH - (MatSim.clamp(pct, 0, maxY) / maxY) * plotH;

    const xTicks = [-40, 25, 100, 160, 220];
    const yTicks = [0, 50, 100];
    let grid = '';
    for (const xt of xTicks) {
      const gx = sx(xt).toFixed(1);
      grid += `<line x1="${gx}" y1="${padT}" x2="${gx}" y2="${padT + plotH}" stroke="var(--border)" stroke-width="1" stroke-dasharray="3,3" />`;
      grid += `<text x="${gx}" y="${H - 20}" text-anchor="middle" fill="var(--muted-foreground)" font-size="11">${xt}°C</text>`;
    }
    for (const yt of yTicks) {
      const gy = sy(yt).toFixed(1);
      grid += `<line x1="${padL}" y1="${gy}" x2="${padL + plotW}" y2="${gy}" stroke="var(--border)" stroke-width="1" stroke-dasharray="3,3" />`;
      grid += `<text x="${padL - 7}" y="${(Number(gy) + 3.5).toFixed(1)}" text-anchor="end" fill="var(--muted-foreground)" font-size="11">${yt}%</text>`;
    }

    const pts = curves.tempPoints;
    const linePts = pts.map((p) => `${sx(p.tempC).toFixed(1)},${sy(p.retentionPct).toFixed(1)}`).join(' ');
    const areaPts = `${sx(minT).toFixed(1)},${(padT + plotH).toFixed(1)} ${linePts} ${sx(maxT).toFixed(1)},${(padT + plotH).toFixed(1)}`;

    const amb = MatSim.clamp(curves.ambientTemp, minT, maxT);
    const ambX = sx(amb).toFixed(1);
    const ambMarker = `
      <line x1="${ambX}" y1="${padT}" x2="${ambX}" y2="${padT + plotH}" stroke="var(--chart-3)" stroke-width="1.5" stroke-dasharray="4,3" />
      <text x="${ambX}" y="${padT + 12}" text-anchor="${amb > 165 ? 'end' : 'start'}" dx="${amb > 165 ? -4 : 4}" fill="var(--chart-3)" font-size="10.5" font-weight="700">${tr('사용', 'Use')} ${curves.ambientTemp}°C</text>
    `;

    let hdtMarker = '';
    if (curves.hdtC <= maxT) {
      const hx = sx(curves.hdtC).toFixed(1);
      hdtMarker = `
        <line x1="${hx}" y1="${padT}" x2="${hx}" y2="${padT + plotH}" stroke="var(--warning)" stroke-width="1.8" stroke-dasharray="4,2" />
        <text x="${hx}" y="${padT + 26}" text-anchor="${curves.hdtC > 160 ? 'end' : 'start'}" dx="${curves.hdtC > 160 ? -4 : 4}" fill="var(--warning)" font-size="10.5" font-weight="700">HDT ${curves.hdtC}°C</text>
      `;
    }

    return `
      <svg viewBox="0 0 ${W} ${H}" class="w-full h-auto select-none" role="img" aria-label="${tr('온도별 강성 유지율 곡선', 'Temperature vs. Stiffness Retention Curve')}">
        <rect x="${padL}" y="${padT}" width="${plotW}" height="${plotH}" fill="var(--background)" rx="6" />
        ${grid}
        <polygon points="${areaPts}" fill="var(--chart-1)" fill-opacity="0.14" />
        <polyline points="${linePts}" fill="none" stroke="var(--chart-1)" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round" />
        ${ambMarker}
        ${hdtMarker}
        <text x="${padL + 6}" y="${padT - 7}" text-anchor="start" fill="var(--primary)" font-size="11" font-weight="700">${tr('안전 연속 사용', 'Safe Continuous')} ≤ ${curves.safeMaxC}°C</text>
        <text x="${padL + plotW}" y="${padT - 7}" text-anchor="end" fill="var(--muted-foreground)" font-size="10.5">${tr('열변형 HDT', 'Softening HDT')} ${curves.hdtC}°C</text>
        <text x="${padL + plotW / 2}" y="${H - 4}" text-anchor="middle" fill="var(--foreground)" font-size="11" font-weight="600">${tr('주변 · 사용 온도 (°C)', 'Operating Temperature (°C)')}</text>
        <text x="13" y="${padT + plotH / 2}" text-anchor="middle" fill="var(--foreground)" font-size="11" font-weight="600" transform="rotate(-90 13 ${padT + plotH / 2})">${tr('강성 유지율 (%)', 'Stiffness Kept (%)')}</text>
      </svg>
    `;
  }

  MatSim.renderStackedBar = renderStackedBar;
  MatSim.renderRadarSVG = renderRadarSVG;
  MatSim.renderParetoSVG = renderParetoSVG;
  MatSim.renderHistogramSVG = renderHistogramSVG;
  MatSim.renderTornadoSVG = renderTornadoSVG;
  MatSim.renderStressStrainSVG = renderStressStrainSVG;
  MatSim.renderTempModulusSVG = renderTempModulusSVG;
})(window);
