# FallbackImg 보완 및 브라우저 QA (2026-12-28)

목 Supabase + 목 Storage, Chromium 390×844, production build(`next start`). 실제 운영/Storage 접속 없음. 실기기 NOT_TESTED.

## 코드 검토에서 찾은 결함(수정함)
| # | 결함 | 수정 |
|---|---|---|
| 1 | React 는 `onError` 를 항상 최신 렌더의 클로저로 호출한다 → src A→B 직후 늦게 온 **A 의 오류가 B 를 실패로 기록**할 수 있음 | 오류 이벤트를 낸 `<img>` 의 `src` 속성을 현재 src 와 비교(`onImgError`), `<img key=src#nonce>` 로 src 변경 시 요소 교체 |
| 2 | src A→B→A 에서 `failedSrc===A` 가 남아 **재시도 없이 fallback** | src 에 묶인 상태(`syncState`) — src 가 바뀌면 이전 기록 폐기 |
| 3 | 네트워크 복구 후 복원 경로 없음 | `online` 이벤트 시 **src 당 1회만** 재시도, 재실패 시 fallback 유지(무한 재요청 없음) |
| 4 | `src=""` 도 `<img>` 를 렌더 | 빈 src 는 요청 없이 fallback |
| 5 | (브라우저 QA 에서 발견, 수정 중 만든 버그) 재시도 후 2번째 오류에서 `setState` 업데이터 안의 `e.currentTarget` 이 null → 앱 오류 화면 | 이벤트 시점에 src 를 먼저 읽음. 소스 계약 테스트로 고정 |

## 시나리오 결과 (`experiments/images_fallback_scenarios.perf.ts`, logs/images-fallback-scenarios.json)
| 시나리오 | category | search | 이미지 요청 수 |
|---|---|---|---|
| 정상 | img, lazy, alt 유지 | img, lazy, alt="" | 1 |
| 404 | placeholder, 깨진 img 0 | placeholder, 깨진 img 0 | 1 |
| 느린 응답(3 s) | 로딩 중·완료 후 img (placeholder 로 잘못 전환 없음) | 동일 | 1 |
| 일시적 네트워크 오류 → online | placeholder → **img 복구** | 동일 | 2 |
| 영구 실패 + online 3회 | placeholder 유지 | 동일 | **2 (재시도 1회 상한)** |

카드 박스 크기는 모든 시나리오에서 동일(category 350×180, search 350×103) → 레이아웃·비율 변화 없음. `alt`(category `"<센터명> 센터"`, search 장식 `""`) 유지.

## 단위 검증 (`tests/unit/fallbackImg.test.ts`, 순수 상태 전이)
정상 / 404 / src A→B / A→B→A / 지연된 이전 src 오류 / 오류 중복 / online 1회 재시도 / 재실패 후 재시도 없음 / 실패 아닌 상태의 online 무시.

## 범위·한계
- src 가 같은 컴포넌트에서 직접 바뀌는 화면은 현재 앱에 없다(src 는 불러온 데이터에서 파생) → **A→B, A→B→A, 지연 오류, 컴포넌트 재사용은 UI 구동이 아닌 상태 단위 테스트 + 소스 계약**으로 검증(브라우저 재현 NOT_MEASURED).
- 화면 밖 lazy 로딩 지연 시점의 실제 네트워크 요청 시점은 측정하지 않음(`loading="lazy"` 속성 유지만 확인).
- 이 PR 은 **placeholder/오류 처리**만 다룬다. **이미지 전송량(용량) 최적화는 미구현**이며 별도 후보(G-2)로 분리.
