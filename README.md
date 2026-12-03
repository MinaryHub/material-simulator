# MatLab Sim — 소재 배합 및 물리적 특성 시뮬레이터

여러 소재를 조합했을 때 나타나는 물리적 특성(경도, 강성, 유연성, 인장강도, 내열성, 경량성)을 시뮬레이션하고, 원하는 목표 물성에 맞는 최적 소재 조합과 배합 비율(%)을 역설계해 추천하는 **크로스 플랫폼 오프라인 애플리케이션**입니다.

## 다운로드 (GitHub Releases)

[Releases 페이지](https://github.com/knoxxr/material-simulator/releases)에서 OS에 맞는 빌드 파일을 바로 내려받을 수 있습니다.

| 플랫폼 | 파일 형식 | 비고 |
| --- | --- | --- |
| **Windows (x64)** | `.exe` (설치형 / 무설치 포터블) | Windows 10/11 |
| **macOS** | `.dmg` / `.zip` (Apple Silicon `arm64`, Intel `x64`) | 미서명 빌드 (최초 실행 시 우클릭 → 열기) |
| **Linux (x64)** | `.AppImage`, `.deb` | Ubuntu/Debian 등 |
| **Android** | `.apk` | Android 7.0 (API 24) 이상, 완전 오프라인 |

## 주요 기능

1. **목표 물성 → 배합 추천 (역설계 최적화)**
   - 6대 물성(경도·강성·유연성·인장강도·내열성·경량성)의 목표치(0~100)와 항목별 중요도(무관/보통/중요/핵심) 설정
   - 최대 조합 소재 수(2~4종), 원가 예산 상한(₩/kg), 허용 소재군, 공정 적합성 및 가성비 가중치 필터링
   - 5종 개발 시나리오 프리셋(스마트폰 보호 케이스, 초경량 드론 프레임, 고내열 웨어러블 스트랩, 자동차 엔진룸 하우징, 유연 방호 기어)
   - 심플렉스 탐색 + 좌표 하강(Coordinate Descent) 정밀 최적화로 상위 4종의 다양한 대안 배합 추천

2. **소재 배합 → 물성 예측 (복합재 시뮬레이터)**
   - 최대 6종 소재 동시 배합 및 질량 비율(%) 실시간 조절
   - Halpin-Tsai / Voigt-Reuss 기반 비선형 강성 모델 및 질량분율 조화평균 밀도 계산
   - 섬유-매트릭스 보강 시너지, 그래핀·나노실리카 최적 분산 시너지, 강인화(Toughening) 효과 및 바인더 부족/응집/상분리 공정 경고 진단
   - 기준 배합 저장(Baseline) 및 레이더 차트 전후 비교, 배합 결과 JSON 복사

3. **소재 데이터베이스 & 커스텀 소재 등록**
   - 고분자 수지(Epoxy, PC, PP, PA66, PEEK, PLA), 탄성체(TPU, Silicone, EPDM), 강화 섬유(Carbon, Glass, Aramid), 기능성 첨가제(Nano-Silica, Graphene, Plasticizer) 등 15종 기본 소재 내장
   - 사용자 정의 커스텀 소재 등록 지원 (`localStorage` 자동 저장, 추천 엔진 및 시뮬레이터 즉시 반영)

## 로컬 개발 및 빌드

```bash
npm install

# 데스크톱 개발 실행 (Electron)
npm start

# 플랫폼별 패키징
npm run dist:linux
npm run dist:win
npm run dist:mac

# Android APK 빌드
npm run build:css && npm run sync:android
cd android && gradle assembleRelease
```
