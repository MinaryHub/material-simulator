# MatLab Sim Pro v2.4 — Material Blend Finder & Real-World Feel Simulator (EN/KO · Tauri v2 + Android)

![MatLab Sim Pro Feature Graphic](screenshots/en/feature-graphic-1024x500.png)

여러 소재를 조합했을 때 나타나는 감촉과 물리적 특성을 **일상 제품 예시(레고, 폰케이스, 알루미늄 자전거 프레임 등)**로 직관적으로 비교하며, 목표 성능·원가·탄소발자국(CO₂)·안전 인증 조건을 만족하는 최적 배합과 다음 시편 실험 계획(DOE)까지 도출하는 **Rust/Tauri v2 초경량 크로스 플랫폼 오프라인 소재 시뮬레이터**입니다. (**English 기본 / 한국어 실시간 전환 지원**)

### 미리보기 ([English](screenshots/en/) · 한국어)
| Desktop (Light · Find Blend & Feel Guide) | Desktop (Dark · Mix Lab & Cost Sheet) |
| :---: | :---: |
| ![Desktop Light EN](screenshots/en/desktop-01-inverse-pareto-light.png) | ![Desktop Dark EN](screenshots/en/desktop-02-mixer-bom-dark.png) |

| Mobile · Find Blend (EN) | Mobile · Trade-off (EN) | 모바일 · 배합 추천 (KO) | 모바일 · 양산 안정성 (KO) |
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

1. **English 기본 · 한영 실시간 전환 & 쉬운 용어 설명서 (v2.4.0)**: 영어 기본 시작 + 헤더 `한`/`EN` 원클릭 전환, 어려운 공학 용어를 일상 표현으로 풀고 원클릭 `Term Guide (?)` 모달 제공
2. **현실 제품 수준 실시간 비교 (Real-World Feel Guide, v2.4.0)**: 경도·강성·유연성·인장강도·내열성·경량성·충격 저항 수치를 슬라이더 조작과 동시에 일상 제품(실리콘 시계줄, 폰케이스, 레고, 알루미늄 프레임 등)으로 즉시 매핑 표시
3. **맞춤 배합 추천 · 파레토 균형점 차트**: 6대 물성 점수(0~100) 및 ASTM/ISO 실험 단위 입력, 원가·탄소(CO₂)·안전 인증(RoHS/REACH/FDA/UL94 V-0/친환경) 제약 최적화, 인터랙티브 2D 파레토 트레이드오프 차트
4. **직접 배합실 · 층분리 방지제 자동 추천 · 원가표(BOM)**: 복합재 물리 모델(Halpin-Tsai) + 섬유 방향 + 성형 공정 + 온도/습도 반영, 상용화제 원클릭 처방, 배치 원가표 CSV 및 기술 성적서 PDF 인쇄
5. **양산 안정성 검사 (Monte Carlo Cpk) & AI 실측 보정 · 실험 추천(DOE)**: 500회 가상 배치 합격률·Cpk 판정·민감도 차트, 실제 시편 데이터로 AI 오차 보정(±σ) 및 다음 실험 배합 5건 자동 추천
6. **저장본 비교 & 21종 상용 소재 사전(TDS)**: 다중 후보 비교표, CSV 임포트/엑스포트, 인앱 GitHub 최신 릴리즈 업데이트 확인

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
