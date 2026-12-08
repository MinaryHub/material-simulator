# MatLab Sim Pro v2.5 — Smart Material Blend Finder & Feel Simulator (EN/KO · Tauri v2 + Android)

![MatLab Sim Pro Feature Graphic](screenshots/en/feature-graphic-1024x500.png)

여러 소재를 조합했을 때 나타나는 감촉과 물리적 특성을 **일상 제품 예시(레고, 폰케이스, 알루미늄 자전거 프레임 등)**로 직관적으로 비교하며, **부피 분율 Halpin-Tsai 미세역학 · 터보 다목적 솔버(44ms) · 1,000회 가상 양산 검증**까지 지원하는 **Rust/Tauri v2 초경량 크로스 플랫폼 오프라인 소재 시뮬레이터**입니다. (**English 기본 / 한국어 실시간 전환 지원**)

### 미리보기 ([English](screenshots/en/) · 한국어)
| Desktop (Light · Find Blend & Feel Guide) | Desktop (Dark · Mix Lab & Readiness KPIs) |
| :---: | :---: |
| ![Desktop Light EN](screenshots/en/desktop-01-inverse-pareto-light.png) | ![Desktop Dark EN](screenshots/en/desktop-02-mixer-bom-dark.png) |

| Mobile · Find Blend (EN) | Mobile · Pareto Trade-off (EN) | 모바일 · 배합 찾기 (KO) | 모바일 · 1,000회 양산 검증 (KO) |
| :---: | :---: | :---: | :---: |
| ![Phone 1 EN](screenshots/en/phone-01-inverse-recommend.png) | ![Phone 2 EN](screenshots/en/phone-02-pareto-tradeoff.png) | ![Phone 1 KO](screenshots/phone-01-inverse-recommend.png) | ![Phone 4 KO](screenshots/phone-04-montecarlo-cpk.png) |

## 다운로드 / Downloads (GitHub Releases)

[Releases 페이지](https://github.com/MinaryHub/material-simulator/releases)에서 OS별 초경량 네이티브 설치 파일을 내려받을 수 있습니다. (Electron 대비 데스크톱 용량 **~90% 절감**)

| 플랫폼 | 파일 형식 | 비고 |
| --- | --- | --- |
| **Windows (x64)** | `.exe` (NSIS 설치형) / `.msi` | Windows 10/11 (WebView2 내장 활용) |
| **macOS** | `.dmg` (Apple Silicon `arm64`, Intel `x64`) | 최초 실행 시 우클릭 → 열기 |
| **Linux (x64)** | `.AppImage`, `.deb` | Ubuntu 22.04+/Debian/Fedora 등 |
| **Android** | `.apk` (직접 설치) / `.aab` (Play Store 번들) | Android 7.0 (API 24) 이상, 완전 오프라인, 기존 버전 덮어쓰기 업데이트 지원 |

## 주요 기능

1. **심플 · 모바일 퍼스트 4탭 UI (v2.5.0)**: `Find` · `Mix` · `Lab` · `Library` 4대 워크스페이스, 원탭 중요도 배지, 모바일 플로팅 실시간 1위 배합 바(자동 숨김), 접이식 고급 필터/파레토 드로어
2. **상용 이상급 미세역학 & 터보 솔버 (v2.5.0)**: 밀도 기반 부피 분율($V_f$) Halpin-Tsai 모델, 양산 준비도(0~100)·흐름성·금형 수축률(%)·열전도도(W/m·K)·ESD/EMI 차폐 판정, 5,600+ 조합 44ms 탐색 및 상용화제 자동 치유
3. **English 기본 · 한영 실시간 전환 & 쉬운 용어 설명서**: 영어 기본 시작 + 헤더 `한`/`EN` 원클릭 전환, 원클릭 `Guide (?)` 용어 설명 모달
4. **현실 제품 수준 실시간 비교 (Real-World Feel Guide)**: 경도·강성·유연성·인장강도·내열성·경량성·충격 저항 수치를 일상 제품(실리콘 시계줄, 폰케이스, 레고, 알루미늄 프레임 등)으로 실시간 매핑
5. **1,000회 가상 양산 검사 (Monte Carlo Cpk/PPM) & AI 실측 보정 · 실험 추천(DOE)**: 17ms 만에 합격률·불량률(PPM)·Cpk·민감도 차트 산출, 실제 시편 데이터로 AI 오차 보정(±σ) 및 다음 실험 배합 5건 자동 추천
6. **저장본 비교 & 21종 상용 소재 사전(TDS)**: 다중 후보 비교표, 배치 BOM 원가표 CSV, 기술 성적서 PDF 인쇄, 인앱 GitHub 최신 릴리즈 업데이트 확인

## 로컬 개발 및 빌드

```bash
npm install

# Tauri v2 데스크톱 개발 실행 / 릴리즈 빌드
npm run dev
npm run tauri:build

# Android APK / AAB 빌드
npm run build:css && npm run sync:android
cd android && gradle assembleRelease bundleRelease
```
