#!/usr/bin/env python3
"""
Generate store-ready Korean (screenshots/) and English (screenshots/en/) screenshots
for Google Play, Microsoft Store, macOS, Linux, and GitHub.
Captures live rendered screens of MatLab Sim Pro v2.6.0 via Playwright Chromium.
"""
import base64
import shutil
import tempfile
from pathlib import Path
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parent.parent
WEB_INDEX = (ROOT / "web" / "index.html").as_uri()
OUT_ROOT = ROOT / "screenshots"
ICON_PATH = ROOT / "assets" / "icon.png"
APP_VERSION = "v2.6.0"


def img_to_data_uri(path: Path) -> str:
    data = base64.b64encode(path.read_bytes()).decode("ascii")
    return f"data:image/png;base64,{data}"


def compose_phone_promo(
    page,
    raw_img: Path,
    out_path: Path,
    badge: str,
    title: str,
    subtitle: str,
    dark_bg: bool,
    lang: str,
):
    bg_css = (
        "linear-gradient(155deg, #0b111a 0%, #102530 55%, #0f3b3c 100%)"
        if dark_bg
        else "linear-gradient(155deg, #ecfdf5 0%, #e6f4f1 50%, #dbeafe 100%)"
    )
    fg = "#f8fafc" if dark_bg else "#0f172a"
    sub_fg = "#cbd5e1" if dark_bg else "#334155"
    badge_bg = "rgba(20, 184, 166, 0.18)" if dark_bg else "rgba(15, 118, 110, 0.12)"
    badge_fg = "#5eead4" if dark_bg else "#0f766e"
    frame_border = "#1e293b" if dark_bg else "#0f172a"
    font_family = (
        '"Inter", "Noto Sans", "DejaVu Sans", sans-serif'
        if lang == "en"
        else '"Noto Sans CJK KR", "Noto Sans KR", sans-serif'
    )
    title_size = "48px" if lang == "en" else "52px"
    sub_size = "25px" if lang == "en" else "28px"
    data_uri = img_to_data_uri(raw_img)

    html = f"""<!DOCTYPE html>
<html lang="{lang}">
<head>
<meta charset="UTF-8">
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{
    width: 1080px;
    height: 1920px;
    background: {bg_css};
    font-family: {font_family};
    display: flex;
    flex-direction: column;
    align-items: center;
    padding: 58px 64px 40px 64px;
    overflow: hidden;
  }}
  .badge {{
    display: inline-flex;
    align-items: center;
    padding: 9px 22px;
    border-radius: 999px;
    background: {badge_bg};
    color: {badge_fg};
    font-size: 24px;
    font-weight: 700;
    letter-spacing: 0.02em;
    margin-bottom: 18px;
  }}
  h1 {{
    color: {fg};
    font-size: {title_size};
    font-weight: 800;
    line-height: 1.24;
    text-align: center;
    letter-spacing: -0.02em;
    margin-bottom: 14px;
    word-break: keep-all;
  }}
  p {{
    color: {sub_fg};
    font-size: {sub_size};
    font-weight: 500;
    line-height: 1.38;
    text-align: center;
    margin-bottom: 34px;
    word-break: keep-all;
  }}
  .phone {{
    width: 756px;
    height: 1440px;
    background: {frame_border};
    border-radius: 54px;
    padding: 18px;
    box-shadow: 0 32px 72px rgba(0, 0, 0, 0.35), 0 0 0 2px rgba(255,255,255,0.08) inset;
    display: flex;
    flex-direction: column;
    overflow: hidden;
    flex-shrink: 0;
  }}
  .screen {{
    width: 100%;
    height: 100%;
    border-radius: 38px;
    overflow: hidden;
    background: #0b111a;
  }}
  .screen img {{
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top center;
    display: block;
  }}
</style>
</head>
<body>
  <div class="badge">{badge}</div>
  <h1>{title}</h1>
  <p>{subtitle}</p>
  <div class="phone">
    <div class="screen"><img src="{data_uri}" alt="App Preview" /></div>
  </div>
</body>
</html>"""
    page.set_viewport_size({"width": 1080, "height": 1920})
    page.set_content(html, wait_until="load")
    page.screenshot(path=str(out_path))


def compose_feature_graphic(page, raw_img_1: Path, raw_img_2: Path, out_path: Path, lang: str):
    icon_uri = img_to_data_uri(ICON_PATH)
    shot1_uri = img_to_data_uri(raw_img_1)
    shot2_uri = img_to_data_uri(raw_img_2)

    if lang == "en":
        font_family = '"Inter", "Noto Sans", "DejaVu Sans", sans-serif'
        heading = "Easy &amp; Pro Dual-Mode<br/>Material Blend &amp; CAE Lab"
        desc = "3-step guided feel finder + Pro resin pinning, piece cost (₩/ea),<br/>L/d micromechanics, Stress-Strain curves, Cpk &amp; 2-tier factory PDF"
        pills = ["Easy | Pro Dual-Mode", "3-Step Guided Finder", "CAE Curves &amp; vol%", "1,000-Batch Cpk"]
        h1_size = "36px"
        desc_size = "15.5px"
    else:
        font_family = '"Noto Sans CJK KR", "Noto Sans KR", sans-serif'
        heading = "초보·프로 듀얼모드<br/>소재 배합 · CAE 시뮬레이터"
        desc = "초보자용 3단계 감촉 가이드부터 전문가용 원료 고정(Pin)·거동 곡선·<br/>부품 1개당 원가(₩/개)·1,000배치 Cpk·2단계 공장 작업지시서까지"
        pills = ["초보 | 프로 듀얼모드", "3단계 쉬운 가이드", "거동 곡선 · vol%", "1,000회 양산 Cpk"]
        h1_size = "38px"
        desc_size = "16.5px"

    pills_html = "".join(f'<span class="pill">{p}</span>' for p in pills)

    html = f"""<!DOCTYPE html>
<html lang="{lang}">
<head>
<meta charset="UTF-8">
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{
    width: 1024px;
    height: 500px;
    background: linear-gradient(135deg, #0b1320 0%, #0f2c36 55%, #0f5c56 100%);
    font-family: {font_family};
    display: flex;
    align-items: center;
    justify-content: space-between;
    padding: 0 48px;
    overflow: hidden;
    position: relative;
  }}
  .left {{
    width: 536px;
    z-index: 2;
  }}
  .brand {{
    display: flex;
    align-items: center;
    gap: 14px;
    margin-bottom: 18px;
  }}
  .brand img {{
    width: 54px;
    height: 54px;
    border-radius: 13px;
    box-shadow: 0 8px 20px rgba(0,0,0,0.35);
  }}
  .brand-text {{
    color: #5eead4;
    font-size: 22px;
    font-weight: 700;
    letter-spacing: -0.01em;
  }}
  .ver {{
    display: inline-block;
    margin-left: 8px;
    padding: 3px 10px;
    border-radius: 8px;
    background: rgba(94, 234, 212, 0.16);
    border: 1px solid rgba(94, 234, 212, 0.35);
    color: #99f6e4;
    font-size: 14px;
    font-weight: 700;
  }}
  h1 {{
    color: #ffffff;
    font-size: {h1_size};
    font-weight: 800;
    line-height: 1.24;
    letter-spacing: -0.02em;
    margin-bottom: 14px;
    word-break: keep-all;
  }}
  .desc {{
    color: #cbd5e1;
    font-size: {desc_size};
    line-height: 1.48;
    margin-bottom: 22px;
    word-break: keep-all;
  }}
  .pills {{
    display: flex;
    flex-wrap: wrap;
    gap: 8px;
  }}
  .pill {{
    padding: 6px 13px;
    border-radius: 999px;
    background: rgba(255, 255, 255, 0.1);
    border: 1px solid rgba(255, 255, 255, 0.18);
    color: #f1f5f9;
    font-size: 13px;
    font-weight: 600;
  }}
  .right {{
    position: relative;
    width: 400px;
    height: 500px;
  }}
  .mock {{
    position: absolute;
    width: 235px;
    height: 440px;
    background: #0f172a;
    border-radius: 28px;
    padding: 7px;
    box-shadow: 0 24px 50px rgba(0, 0, 0, 0.45);
    border: 1px solid rgba(255,255,255,0.14);
    overflow: hidden;
  }}
  .mock img {{
    width: 100%;
    height: 100%;
    object-fit: cover;
    object-position: top center;
    border-radius: 21px;
    display: block;
  }}
  .mock-back {{
    right: -12px;
    top: 46px;
    transform: rotate(6deg);
    opacity: 0.92;
  }}
  .mock-front {{
    left: 0;
    top: 26px;
    transform: rotate(-3deg);
    z-index: 3;
  }}
</style>
</head>
<body>
  <div class="left">
    <div class="brand">
      <img src="{icon_uri}" alt="Icon" />
      <div class="brand-text">MatLab Sim Pro <span class="ver">{APP_VERSION}</span></div>
    </div>
    <h1>{heading}</h1>
    <div class="desc">{desc}</div>
    <div class="pills">{pills_html}</div>
  </div>
  <div class="right">
    <div class="mock mock-back"><img src="{shot2_uri}" alt="Dark preview" /></div>
    <div class="mock mock-front"><img src="{shot1_uri}" alt="Light preview" /></div>
  </div>
</body>
</html>"""
    page.set_viewport_size({"width": 1024, "height": 500})
    page.set_content(html, wait_until="load")
    page.screenshot(path=str(out_path))


PROMO_SPECS = {
    "ko": [
        ("phone-01-inverse-recommend.png", "초보 · 프로 듀얼 모드", "질문 3개만 고르면\n최적 소재·개당 원가 즉시 추천", "3단계 쉬운 가이드 · 일상 제품 10종 · ASTM 단위 지원", False),
        ("phone-02-pareto-tradeoff.png", "3대 핵심 픽 & 현실 감촉", "최적 균형 · 가성비 · 친환경\n3가지 추천안을 한눈에 비교", "부품 1개당 중량(g)·원가(₩/개) 및 일상 제품 감촉 매핑", True),
        ("phone-03-mixer-bom.png", "CAE 거동 곡선 · 사출 진단", "wt%/vol% · 사전 건조 ·\nMD/TD 수축률 & 거동 곡선", "응력-변형률(취성/연성) · 온도별 강성 · 2단계 PDF", False),
        ("phone-04-montecarlo-cpk.png", "Monte Carlo 양산 안정성", "1,000회 가상 양산으로\n합격률 · PPM · Cpk 검증", "분포 히스토그램과 원료 민감도 토네이도 차트", True),
        ("phone-05-ml-doe.png", "AI 실측 보정 · 실험 추천", "실측 데이터로 AI 보정하고\n다음 시편 실험까지 설계", "95% 신뢰구간(±σ) 표시 · 베이지안 Mixture DOE", False),
        ("phone-06-material-db.png", "21종 상용 그레이드 사전", "모바일 카드 뷰로 한눈에 보는\n소재 DB · 건조 조건 · 인증", "RoHS·FDA·UL94 V-0·친환경 필터 & 오프라인 동작", True),
        ("phone-07-pro-pinning-conflict.png", "프로 역설계 · 상충 코치", "베이스 수지 고정(Pin) · 섬유 상한\n물리적 상충 원클릭 자동 보정", "PA66/PP 고정 역산 · LFT 장섬유 · 상충 코칭 버튼", False),
    ],
    "en": [
        ("phone-01-inverse-recommend.png", "Easy & Pro Dual-Mode", "Answer 3 Everyday Questions,\nGet Optimal Blends Instantly", "3-Step Guided Finder, 10 Product Presets & Piece Cost", False),
        ("phone-02-pareto-tradeoff.png", "3 Smart Picks & Piece Cost", "Compare Best Match, Value\n& Low-CO₂ Picks Side by Side", "Live per-part cost (₩/ea), weight (g) & feel benchmarks", True),
        ("phone-03-mixer-bom.png", "CAE Curves & Molding Specs", "wt%/vol%, Hopper Drying,\nMD/TD Warpage & Curves", "Stress-Strain & Heat-Stiffness curves + 2-Tier PDF", False),
        ("phone-04-montecarlo-cpk.png", "1,000-Batch Quality Check", "Verify Pass Rate, PPM &\nCpk Before Factory Runs", "Distribution histogram & Tornado sensitivity ranking", True),
        ("phone-05-ml-doe.png", "AI Lab Calibration & DOE", "Train on Lab Data &\nPlan Next 5 Specimens", "Physics-informed GP (95% CI ±σ) & Bayesian Mixture DOE", False),
        ("phone-06-material-db.png", "21 Commercial TDS Grades", "Offline Material Library\nwith Cost & Drying Specs", "RoHS, REACH, FDA, UL94 V-0 & Eco-Bio filters built in", True),
        ("phone-07-pro-pinning-conflict.png", "Pro Pinning & Smart Coach", "Lock Base Resin, Cap Fiber %\n& Auto-Fix Target Conflicts", "PA66/PP Pinning, LFT L/d≈80 & 1-click Conflict Coach", False),
    ],
}


def generate_locale(browser, lang: str, out_dir: Path):
    out_dir.mkdir(parents=True, exist_ok=True)
    shutil.copy2(ICON_PATH, out_dir / "store-icon-512x512.png")
    url = f"{WEB_INDEX}?lang={lang}"

    set_theme_js = """([t, lang]) => {
      document.documentElement.setAttribute('data-theme', t);
      const btn = document.getElementById('theme-toggle');
      if (btn) btn.textContent = lang === 'en' ? (t === 'dark' ? 'Light' : 'Dark') : (t === 'dark' ? '라이트' : '다크');
      const toast = document.getElementById('toast');
      if (toast) toast.classList.add('hidden');
    }"""

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp = Path(tmpdir)

        # ------------------------------------------------------------------
        # 1. CAPTURE MOBILE RAW SCREENS (390x760 @ 3x -> crisp 1170x2280)
        # ------------------------------------------------------------------
        m_ctx = browser.new_context(
            viewport={"width": 390, "height": 760},
            device_scale_factor=3,
            has_touch=True,
            is_mobile=True,
        )
        mp = m_ctx.new_page()
        mp.goto(url, wait_until="networkidle")
        mp.wait_for_timeout(400)

        mp.evaluate("() => { document.documentElement.style.scrollBehavior = 'auto'; }")

        # Seed sample ML data + 2 saved versions + active 3-step guided wizard in Easy mode
        mp.evaluate("""() => {
          loadSampleLabData();
          quickSaveVersion();
          applyPreset('drone_frame');
          loadSelectedCandToMixer();
          quickSaveVersion();
          setUserMode('easy', true);
          selectWizardOption('useCase', 'drop');
          selectWizardOption('feel', 'flex_tough');
          selectWizardOption('priority', 'balanced');
          switchTab('recommend');
          window.scrollTo(0, 0);
          window.dispatchEvent(new Event('scroll'));
          const toast = document.getElementById('toast');
          if (toast) toast.classList.add('hidden');
        }""")
        mp.evaluate(set_theme_js, ["light", lang])
        mp.wait_for_timeout(300)

        # Shot 1: Easy Mode 3-Step Guided Wizard + Presets + Floating Piece-Cost Live Bar (Light)
        mp.evaluate("() => { window.scrollTo(0, 0); window.dispatchEvent(new Event('scroll')); }")
        mp.wait_for_timeout(150)
        raw_m1 = tmp / "m1.png"
        mp.screenshot(path=str(raw_m1))

        # Shot 2: Easy Mode 3 Smart Picks Trio (Best Match | Budget | Eco) + Selected Breakdown (Dark)
        mp.evaluate(set_theme_js, ["dark", lang])
        mp.evaluate("""() => {
          const el = document.getElementById('easy-trio-section');
          const y = el.getBoundingClientRect().top + window.scrollY - 12;
          window.scrollTo(0, y);
          window.dispatchEvent(new Event('scroll'));
          const bar = document.getElementById('mobile-live-bar');
          if (bar) bar.classList.add('hidden');
        }""")
        mp.wait_for_timeout(200)
        raw_m2 = tmp / "m2.png"
        mp.screenshot(path=str(raw_m2))

        # Shot 7: Pro Mode Base-Resin Pinning + Fiber Cap + LFT + Physical Conflict Coach (Light)
        mp.evaluate("""() => {
          setUserMode('pro', true);
          switchTab('recommend');
          const pin = document.getElementById('opt-pin-mat');
          const fib = document.getElementById('opt-max-fiber');
          const flen = document.getElementById('proc-fiber-len');
          if (pin) pin.value = 'pa66';
          if (fib) fib.value = '35';
          if (flen) flen.value = 'lft';
          updateProcessCond();
          updateProConstraints();
          setPartVolume(65);
          setTarget('stiffness', 86);
          setTarget('flexibility', 78);
          runOptimization();
          window.scrollTo(0, 0);
          const bar = document.getElementById('mobile-live-bar');
          if (bar) bar.style.display = 'none';
        }""")
        mp.evaluate(set_theme_js, ["light", lang])
        mp.wait_for_timeout(200)
        raw_m7 = tmp / "m7.png"
        mp.screenshot(path=str(raw_m7))

        # Shot 3: Pro Mode Mixer Lab KPIs + Full Stress-Strain Behavior Curve (Light)
        mp.evaluate("""() => {
          const bar = document.getElementById('mobile-live-bar');
          if (bar) bar.style.display = '';
          setUserMode('pro', true);
          switchTab('mixer');
          setBehaviorCurveTab('ss');
        }""")
        mp.evaluate(set_theme_js, ["light", lang])
        mp.evaluate("""() => {
          const el = document.getElementById('mix-kpi-grid');
          const y = el.getBoundingClientRect().top + window.scrollY - 12;
          window.scrollTo(0, y);
        }""")
        mp.wait_for_timeout(200)
        raw_m3 = tmp / "m3.png"
        mp.screenshot(path=str(raw_m3))

        # Shot 4: Monte Carlo Tolerance & Tornado (Dark)
        mp.evaluate("() => { switchTab('sensitivity'); }")
        mp.evaluate(set_theme_js, ["dark", lang])
        mp.evaluate("""() => {
          const el = document.getElementById('mc-kpi-row');
          const y = el.getBoundingClientRect().top + window.scrollY - 12;
          window.scrollTo(0, y);
        }""")
        mp.wait_for_timeout(200)
        raw_m4 = tmp / "m4.png"
        mp.screenshot(path=str(raw_m4))

        # Shot 5: GP ML Calibration & Metrics top (Light)
        mp.evaluate("() => { switchTab('mldoe'); window.scrollTo(0, 0); }")
        mp.evaluate(set_theme_js, ["light", lang])
        mp.wait_for_timeout(200)
        raw_m5 = tmp / "m5.png"
        mp.screenshot(path=str(raw_m5))

        # Shot 6: Commercial Material DB Mobile Cards with Drying Specs (Dark)
        mp.evaluate("() => { switchTab('library'); window.scrollTo(0, 0); }")
        mp.evaluate(set_theme_js, ["dark", lang])
        mp.wait_for_timeout(200)
        raw_m6 = tmp / "m6.png"
        mp.screenshot(path=str(raw_m6))

        m_ctx.close()

        # ------------------------------------------------------------------
        # 2. COMPOSE 7 GOOGLE PLAY PHONE PROMO SCREENSHOTS (1080x1920)
        # ------------------------------------------------------------------
        comp_ctx = browser.new_context(viewport={"width": 1080, "height": 1920}, device_scale_factor=1)
        cp = comp_ctx.new_page()

        raw_imgs = [raw_m1, raw_m2, raw_m3, raw_m4, raw_m5, raw_m6, raw_m7]
        for raw_p, (fname, badge, title, sub, dark_bg) in zip(raw_imgs, PROMO_SPECS[lang]):
            compose_phone_promo(
                cp,
                raw_p,
                out_dir / fname,
                badge,
                title.replace("\n", "<br/>"),
                sub,
                dark_bg,
                lang,
            )
            print(f"[{lang}] Created {fname} (1080x1920)")

        compose_feature_graphic(cp, raw_m1, raw_m2, out_dir / "feature-graphic-1024x500.png", lang)
        print(f"[{lang}] Created feature-graphic-1024x500.png (1024x500)")
        comp_ctx.close()

        # ------------------------------------------------------------------
        # 3. CAPTURE 5 DESKTOP / TABLET SCREENSHOTS (1600x900 @ 1.2x = 1920x1080)
        # ------------------------------------------------------------------
        d_ctx = browser.new_context(viewport={"width": 1600, "height": 900}, device_scale_factor=1.2)
        dp = d_ctx.new_page()
        dp.goto(url, wait_until="networkidle")
        dp.wait_for_timeout(400)
        dp.evaluate("() => { document.documentElement.style.scrollBehavior = 'auto'; }")

        # Desktop 01: Easy Mode 3-Step Guided Wizard + 3 Smart Picks Trio + Breakdown (Light)
        dp.evaluate("""() => {
          loadSampleLabData();
          setUserMode('easy', true);
          selectWizardOption('useCase', 'drop');
          selectWizardOption('feel', 'hard_tough');
          selectWizardOption('priority', 'balanced');
          switchTab('recommend');
          window.scrollTo(0, 0);
        }""")
        dp.evaluate(set_theme_js, ["light", lang])
        dp.wait_for_timeout(300)
        dp.screenshot(path=str(out_dir / "desktop-01-inverse-pareto-light.png"))
        print(f"[{lang}] Created desktop-01-inverse-pareto-light.png (1920x1080)")

        # Desktop 02: Pro Mode Mix Lab with Top Header + wt%/vol% + Piece Cost + Full Stress-Strain Curve (Dark)
        dp.evaluate("""() => {
          setUserMode('pro', true);
          switchTab('mixer');
          setBehaviorCurveTab('ss');
          window.scrollTo(0, 0);
        }""")
        dp.evaluate(set_theme_js, ["dark", lang])
        dp.wait_for_timeout(300)
        dp.screenshot(path=str(out_dir / "desktop-02-mixer-bom-dark.png"))
        print(f"[{lang}] Created desktop-02-mixer-bom-dark.png (1920x1080)")

        # Desktop 03: 1,000-Batch Monte Carlo Quality Check + Tornado Sensitivity (Light)
        dp.evaluate("() => { switchTab('sensitivity'); window.scrollTo(0, 0); }")
        dp.evaluate(set_theme_js, ["light", lang])
        dp.wait_for_timeout(300)
        dp.screenshot(path=str(out_dir / "desktop-03-montecarlo-light.png"))
        print(f"[{lang}] Created desktop-03-montecarlo-light.png (1920x1080)")

        # Desktop 04: GP ML Calibration & Smart Next-Test Planner DOE (Dark)
        dp.evaluate("() => { switchTab('mldoe'); window.scrollTo(0, 0); }")
        dp.evaluate(set_theme_js, ["dark", lang])
        dp.wait_for_timeout(300)
        dp.screenshot(path=str(out_dir / "desktop-04-mldoe-dark.png"))
        print(f"[{lang}] Created desktop-04-mldoe-dark.png (1920x1080)")

        # Desktop 05: Pro Mode Inverse-Design (PA66 Pin + Fiber Cap + LFT + Piece Cost + Behavior Curve) (Dark)
        dp.evaluate("""() => {
          setUserMode('pro', true);
          switchTab('recommend');
          applyPreset('drone_frame');
          const pin = document.getElementById('opt-pin-mat');
          const fib = document.getElementById('opt-max-fiber');
          const flen = document.getElementById('proc-fiber-len');
          if (pin) pin.value = 'pa66';
          if (fib) fib.value = '20';
          if (flen) flen.value = 'lft';
          updateProcessCond();
          updateProConstraints();
          setPartVolume(65);
          window.scrollTo(0, 0);
        }""")
        dp.evaluate(set_theme_js, ["dark", lang])
        dp.wait_for_timeout(300)
        dp.screenshot(path=str(out_dir / "desktop-05-pro-pinning-dark.png"))
        print(f"[{lang}] Created desktop-05-pro-pinning-dark.png (1920x1080)")

        d_ctx.close()


def main():
    with sync_playwright() as p:
        browser = p.chromium.launch()
        generate_locale(browser, "ko", OUT_ROOT)
        generate_locale(browser, "en", OUT_ROOT / "en")
        browser.close()

    print("\nAll KO & EN store screenshots generated successfully in:", OUT_ROOT)


if __name__ == "__main__":
    main()
