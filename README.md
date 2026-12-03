# MatLab Sim Pro v2.0 — 소재 배합 · 역설계 · ML/DOE 시뮬레이터

여러 소재를 조합했을 때 나타나는 물리적 특성을 정밀 예측하고, 목표 물성·원가·탄소발자국(LCA)·규제 조건을 만족하는 최적 배합과 다음 시편 실험 계획(DOE)까지 도출하는 **상용 수준 크로스 플랫폼 오프라인 소재 개발 프로그램**입니다.

## 다운로드 (GitHub Releases)

[Releases 페이지](https://github.com/knoxxr/material-simulator/releases)에서 OS별 최신 설치/실행 파일을 받을 수 있습니다.

| 플랫폼 | 파일 형식 | 비고 |
| --- | --- | --- |
| **Windows (x64)** | `.exe` (설치형 / 무설치 포터블) | Windows 10/11 |
| **macOS** | `.dmg` / `.zip` (Apple Silicon `arm64`, Intel `x64`) | 최초 실행 시 우클릭 → 열기 |
| **Linux (x64)** | `.AppImage`, `.deb` | Ubuntu/Debian 등 |
| **Android** | `.apk` (직접 설치) / `.aab` (Play Store 번들) | Android 7.0 (API 24) 이상, 완전 오프라인 |

## 주요 기능 (v2.0.0)

1. **역설계 · 파레토 프론티어 최적화**
   - 6대 물성(경도·강성·유연성·인장강도·내열성·경량성)에 대해 **지수(0~100)** 및 **실측 공학 단위(Shore, GPa, %, MPa, °C, g/cm³)** 직접 입력 지원
   - 단가 상한(₩/kg), **탄소발자국 상한(kgCO₂e/kg)**, **규제 인증(RoHS, REACH, FDA, UL94 V-0, 친환경 ECO)** 동시 제약 최적화
   - 인터랙티브 2D **파레토 프론티어(Pareto Front)** 차트(적합도 vs 원가, 강성 vs 유연성, 경량성 vs CO₂, 내열성 vs 원가)

2. **배합 랩 · 공정/환경 모델 · 상용화제 자동 처방 · BOM**
   - Halpin-Tsai + **섬유 배향(3D 등방성 / 2D 평면 / 1D 단방향)** + **성형공정(사출·압출·압축·3D프린팅)** + **운용 온도(-40~200°C) · 습도(%RH)** 비선형 물리 모델
   - Izod 충격강도(kJ/m²), 가공 온도 창(°C), 상분리 감지 시 **상용화제(MAH-g / Silane) 원클릭 자동 처방**
   - 생산 배치 중량(kg) 기준 **BOM 원가·탄소 계산기** + CSV(Excel) 다운로드 + **공식 기술 성적서 PDF 인쇄**

3. **Monte Carlo 양산 공차 · 민감도 분석**
   - 500회 확률 시뮬레이션으로 원료 계량 오차(±%) 및 온도 편차(±°C)에 따른 **양산 합격률(%)**, **공정능력지수(Cp / Cpk)**, 분포 히스토그램, **민감도 토네이도 차트** 산출

4. **Physics-Informed GP 머신러닝 보정 & 베이지안 Mixture DOE**
   - 사내 실측 시험 데이터(CSV 업로드 또는 샘플 R&D 8건)로 물리 모델 잔차를 **Gaussian Process (RBF + Cholesky)**로 학습해 LOOCV RMSE 개선율 및 **95% 신뢰구간(±σ)** 제공
   - 베이지안 UCB 획득 함수 기반 **다음 시편 실험 배합 5건 자동 추천** 및 실험 계획표 CSV 출력

5. **프로젝트 버전 비교 & 21종 상용 그레이드 TDS DB**
   - 다중 배합 버전(A/B/C안) 저장·비교표·CSV 내보내기
   - 21종 상용 그레이드급 소재 DB(가공온도·탄소발자국·인증 포함) + 커스텀 등록 + TDS CSV 일괄 업로드/다운로드

## 로컬 개발 및 빌드

```bash
npm install
npm start                # Electron 데스크톱 개발 실행
npm run dist:linux       # Linux AppImage / deb
npm run dist:win         # Windows setup / portable exe
npm run dist:mac         # macOS arm64 / x64 dmg & zip
npm run build:css && npm run sync:android
cd android && gradle assembleRelease bundleRelease
```
