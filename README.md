# MatLab Sim Pro v2.2 — 초경량 소재 배합 · 역설계 · ML/DOE 시뮬레이터 (Tauri v2 + Android)

![MatLab Sim Pro Feature Graphic](screenshots/feature-graphic-1024x500.png)

여러 소재를 조합했을 때 나타나는 물리적 특성을 정밀 예측하고, 목표 물성·원가·탄소발자국(LCA)·규제 조건을 만족하는 최적 배합과 다음 시편 실험 계획(DOE)까지 도출하는 **Rust/Tauri v2 초경량 크로스 플랫폼 오프라인 소재 개발 프로그램**입니다.

### 미리보기
| 데스크톱 (라이트 · 역설계/파레토) | 데스크톱 (다크 · 배합 랩/BOM) |
| :---: | :---: |
| ![Desktop Light](screenshots/desktop-01-inverse-pareto-light.png) | ![Desktop Dark](screenshots/desktop-02-mixer-bom-dark.png) |

| 모바일 · 역설계 | 모바일 · 파레토 | 모바일 · 양산 공차 | 모바일 · 소재 DB |
| :---: | :---: | :---: | :---: |
| ![Phone 1](screenshots/phone-01-inverse-recommend.png) | ![Phone 2](screenshots/phone-02-pareto-tradeoff.png) | ![Phone 4](screenshots/phone-04-montecarlo-cpk.png) | ![Phone 6](screenshots/phone-06-material-db.png) |

## 다운로드 (GitHub Releases)

[Releases 페이지](https://github.com/knoxxr/material-simulator/releases)에서 OS별 초경량 네이티브 설치 파일을 내려받을 수 있습니다. (v2.1부터 Electron 대비 데스크톱 용량 **~90% 절감**)

| 플랫폼 | 파일 형식 | 비고 |
| --- | --- | --- |
| **Windows (x64)** | `.exe` (NSIS 설치형) / `.msi` | Windows 10/11 (WebView2 내장 활용) |
| **macOS** | `.dmg` (Apple Silicon `arm64`, Intel `x64`) | 최초 실행 시 우클릭 → 열기 |
| **Linux (x64)** | `.AppImage`, `.deb` | Ubuntu 22.04+/Debian/Fedora 등 |
| **Android** | `.apk` (직접 설치) / `.aab` (Play Store 번들) | Android 7.0 (API 24) 이상, 완전 오프라인 |

## 주요 기능

1. **역설계 · 파레토 프론티어 최적화**: 6대 물성 지수(0~100) 및 ASTM/ISO 실측 단위 입력, 원가·탄소발자국(LCA)·규제 인증(RoHS/REACH/FDA/UL94 V-0/친환경) 제약 최적화, 인터랙티브 2D 파레토 트레이드오프 차트
2. **배합 랩 · 공정/환경 모델 · 상용화제 자동 처방 · BOM**: Halpin-Tsai + 섬유 배향(3D/2D/1D) + 성형공정 + 운용 온도(-40~200°C)·습도(%RH) 모델, Izod 충격강도, 상용화제 원클릭 자동 처방, 배치 BOM CSV 및 공식 기술 성적서 PDF 인쇄
3. **Monte Carlo 양산 공차 · 민감도 분석**: 500회 확률 시뮬레이션으로 합격률(%), Cp/Cpk, 분포 히스토그램, 민감도 토네이도 차트 산출
4. **Physics-Informed GP ML 보정 & 베이지안 Mixture DOE**: 실측 CSV/샘플 데이터로 잔차 학습(LOOCV 개선율 + 95% 신뢰구간 ±σ) 및 다음 시편 실험 5건 자동 설계
5. **프로젝트 버전 비교 & 21종 상용 TDS DB**: 다중 버전 비교표, TDS CSV 일괄 임포트/엑스포트, 인앱 GitHub 최신 릴리즈 업데이트 확인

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
