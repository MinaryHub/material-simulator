# MatLab Sim Pro v2.6 — Dual-Mode (Easy & Pro) Material Blend Finder & CAE Simulator (EN/KO · Tauri v2 + Android)

![MatLab Sim Pro Feature Graphic](screenshots/en/feature-graphic-1024x500.png?v=2.6.0)

초보자·비전문가는 **3단계 일상 질문 가이드와 현실 제품 감촉 비교(폰케이스·레고·알루미늄 프레임 등)**로 즉시 소재를 찾고, 소재·사출 엔지니어는 **원료 고정(Pin) 역설계 · 부피분율(`vol%`) Halpin-Tsai 미세역학 · 섬유 길이(`L/d`) · 방향별 수축/휨(`MD/TD`) · 거동 곡선(Stress-Strain) · 1,000배치 양산 검증**까지 수행하는 **Rust/Tauri v2 초경량 크로스 플랫폼 오프라인 소재 시뮬레이터**입니다. (**English 기본 / 한국어 실시간 전환 지원**)

### 미리보기 ([English Gallery](screenshots/en/) · [한국어 갤러리](screenshots/))
| Desktop (Light · Easy 3-Step Finder & 3 Smart Picks) | Desktop (Dark · Pro Resin Pinning, LFT & Piece Cost) |
| :---: | :---: |
| ![Desktop Easy Light EN](screenshots/en/desktop-01-inverse-pareto-light.png?v=2.6.0) | ![Desktop Pro Pinning Dark EN](screenshots/en/desktop-05-pro-pinning-dark.png?v=2.6.0) |

| Desktop (Dark · Pro Mix Lab, vol% & Stress-Strain Curve) | Desktop (Light · 1,000-Batch Quality Cpk & Tornado) |
| :---: | :---: |
| ![Desktop Mix Lab Dark EN](screenshots/en/desktop-02-mixer-bom-dark.png?v=2.6.0) | ![Desktop Monte Carlo Light EN](screenshots/en/desktop-03-montecarlo-light.png?v=2.6.0) |

| Mobile · Easy 3-Step Finder (EN) | Mobile · 3 Smart Picks & ₩/ea (EN) | 모바일 · 프로 원료 고정 & 상충 코치 (KO) | 모바일 · CAE 거동 곡선 & 사출 진단 (KO) |
| :---: | :---: | :---: | :---: |
| ![Phone 1 EN](screenshots/en/phone-01-inverse-recommend.png?v=2.6.0) | ![Phone 2 EN](screenshots/en/phone-02-pareto-tradeoff.png?v=2.6.0) | ![Phone 7 KO](screenshots/phone-07-pro-pinning-conflict.png?v=2.6.0) | ![Phone 3 KO](screenshots/phone-03-mixer-bom.png?v=2.6.0) |

## 다운로드 / Downloads (GitHub Releases)

[Releases 페이지](https://github.com/MinaryHub/material-simulator/releases)에서 OS별 초경량 네이티브 설치 파일을 내려받을 수 있습니다. (Electron 대비 데스크톱 용량 **~90% 절감**)

| 플랫폼 | 파일 형식 | 비고 |
| --- | --- | --- |
| **Windows (x64)** | `.exe` (NSIS 설치형) / `.msi` | Windows 10/11 (WebView2 내장 활용) |
| **macOS** | `.dmg` (Apple Silicon `arm64`, Intel `x64`) | 최초 실행 시 우클릭 → 열기 |
| **Linux (x64)** | `.AppImage`, `.deb` | Ubuntu 22.04+/Debian/Fedora 등 |
| **Android** | `.apk` (직접 설치) / `.aab` (Play Store 번들) | Android 7.0 (API 24) 이상, 완전 오프라인, 기존 버전 덮어쓰기 업데이트 지원 |

## 주요 기능

1. **`Easy | Pro` 듀얼 모드 & 3단계 초보자 가이드 (v2.6.0)**: 전문 용어 없이 3가지 질문으로 목표를 자동 세팅하는 3단계 가이드, 3대 핵심 픽(*Best Match / Budget / Eco*), 물리적 상충 실시간 코치(원클릭 자동 보정) 지원
2. **전문가 역설계 제약 & 부품 1개 단가(`₩/개`) 계산 (v2.6.0)**: 필수 베이스 수지 고정(`Pin`), 섬유 함량 상한(`20/35/50%`), CAD 부품 체적(`cm³`) 기반 개당 중량(`g/ea`)·개당 원재료비(`₩/ea`)·배치당 생산 수량(`pcs`) 실시간 산출
3. **상용 CAE+ 미세역학 & 공학 거동 곡선 (v2.6.0)**: 섬유 길이(`Short / LFT / Continuous`), `wt%`+`vol%` 병기, 방향별 금형 수축률(`MD/TD`)·휨(Warpage) 위험도, 호퍼 사전 건조(`°C·h`), 응력-변형률(취성 vs 연성) 및 온도별 강성 유지율 곡선
4. **2단계 통합 기술 성적서 PDF (v2.6.0)**: 비전문가·구매용 요약(`TIER 1`)과 컴파운딩·사출 현장 작업지시서(`TIER 2`, 건조·실린더 온도·수축률·1,000배치 `Cpk` 포함) 통합 인쇄
5. **1,000회 가상 양산 검사 (Monte Carlo Cpk/PPM) & AI 실측 보정 · 실험 추천(DOE)**: 합격률·불량률(PPM)·Cpk·민감도 차트 산출, 실제 시편 데이터로 AI 오차 보정(±σ) 및 다음 실험 배합 5건 자동 추천
6. **English 기본 · 한영 전환 & 21종 상용 소재 사전(TDS)**: 원클릭 `한`/`EN` 전환, 쉬운 용어 설명 모달(`Guide ?`), 다중 버전 비교표, 인앱 최신 릴리즈 업데이트 확인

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
