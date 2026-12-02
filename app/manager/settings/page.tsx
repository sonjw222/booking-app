"use client";

/*
  매니저 - 센터 운영 설정 (17항목)
  - 예약/취소 시간, 폐강, 대기, 표시 여부, 기능 on/off
  - 오너 또는 운영정보 설정 권한(facility.operation) 필요
*/

import { errMsg } from "../../components/errorMessage";
import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import SegmentedTabs from "../../components/SegmentedTabs";
import Loading from "../../components/Loading";
import { fetchMyCenters, type ManagedCenter } from "../../../lib/manager";
import { fetchSettings, saveSettings, type CenterSettings } from "../../../lib/settings";
import { toggleLimit, isValidLimit, MAX_LIMIT, type LimitKey } from "../../../lib/limitSettings";
import { canSeeManagerMenu } from "../../../lib/roles";
import { useUnsavedChanges, confirmDiscardChanges } from "../../../lib/useUnsavedChanges";
import { useMyEffectivePerms } from "../../components/useMyEffectivePerms";
import { useLatestRequest } from "../../components/useLatestRequest";
import { useResetOnChange } from "../../components/useResetOnChange";

const SLOT_UNITS: { value: string; label: string }[] = [
  { value: "hour", label: "정시" },
  { value: "30min", label: "30분" },
  { value: "20min", label: "20분" },
  { value: "15min", label: "15분" },
  { value: "10min", label: "10분" },
  { value: "5min", label: "5분" },
];

export default function SettingsPage() {
  const [centers, setCenters] = useState<ManagedCenter[]>([]);
  const [centerId, setCenterId] = useState<string | null>(null);
  const [s, setS] = useState<CenterSettings | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [dirty, setDirty] = useState(false);
  useUnsavedChanges(dirty);   // 저장하지 않은 변경이 있으면 새로고침/링크 이동/센터 전환 전에 확인(2026-10-07)
  const [error, setError] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  function showToast(m: string) { setToast(m); setTimeout(() => setToast(null), 2400); }

  useEffect(() => {
    (async () => {
      try {
        const list = await fetchMyCenters();
        setCenters(list);
        if (list.length > 0) setCenterId(list[0].id);
        else setLoading(false);
      } catch (e) { setError(errMsg(e)); setLoading(false); }
    })();
  }, []);

  const activeCenter = centers.find((c) => c.id === centerId);

  const myPerms = useMyEffectivePerms(activeCenter, setError);

  const canSave = canSeeManagerMenu(activeCenter?.isOwner ?? false, myPerms, "facility.operation");
  // F20: 권한 확인이 끝나기 전에는 편집 불가로 취급한다(편집 가능했다가 잠기는 깜빡임 방지). 서버가 저장을 막는 것과 별개로 화면도 읽기 전용으로 일관되게 보인다.
  const permsLoading = !!activeCenter && !activeCenter.isOwner && myPerms === null;

  // Issue #274 Batch 4A — 센터가 바뀔 때의 "불러오는 중" 은 렌더 중에 켜고(이전 센터 값이 한 프레임도 보이지 않음), 조회 결과·오류·로딩 해제는 가장 최근 요청일 때만 반영한다(늦은 이전 센터 응답 무시).
  const latest = useLatestRequest();
  const fetchData = useCallback(() => {
    if (!centerId) return Promise.resolve();
    const current = latest.start();
    return fetchSettings(centerId)
      .then((settings) => { if (!current()) return; setS(settings); setDirty(false); })
      .catch((e) => { if (current()) setError(errMsg(e)); })
      .finally(() => { if (current()) setLoading(false); });
  }, [centerId, latest]);
  useResetOnChange([centerId], () => { if (centerId) { setLoading(true); setError(null); } });
  useEffect(() => { void fetchData(); return () => latest.cancel(); }, [fetchData, latest]);

  // 설정값 갱신 헬퍼
  function up<K extends keyof CenterSettings>(key: K, val: CenterSettings[K]) {
    if (!canSave) return;   // 읽기 전용: 입력이 비활성이어도 값 변경·미저장 경고가 생기지 않게 이중 방어
    setS((prev) => (prev ? { ...prev, [key]: val } : prev));
    setDirty(true);
  }

  // 일일 예약/프라이빗 동시 제한 토글: ON이면 유효한 숫자(기본 1)를 실제 상태에 넣는다 — 화면 표시값과 저장값이 같아야 한다(F06/F12).
  function upLimitToggle(key: LimitKey, on: boolean) {
    if (!canSave) return;
    setS((prev) => (prev ? toggleLimit(prev, key, on) : prev));
    setDirty(true);
  }

  async function handleSave() {
    if (!centerId || !s) return;
    setBusy(true);
    try {
      await saveSettings(centerId, s);
      showToast("설정을 저장했어요");
      setDirty(false);
    } catch (e) { setError(errMsg(e)); }
    finally { setBusy(false); }
  }

  if (centers.length === 0 && !loading) {
    return (
      <div className="app-shell">
        <div className="back-header">
          <Link className="side" href="/manager" prefetch={false}>‹</Link>
          <div className="title">운영 설정</div>
          <div className="side" />
        </div>
        <div className="daylist-empty" style={{ paddingTop: 80 }}>운영 중인 센터가 없어요</div>
      </div>
    );
  }

  // 숫자 입력 (음수 방지)
  // 실기기 QA(2026-10-01) — iPhone에서 이 input에 포커스하면 전체 viewport가 확대되고,
  // 숫자 전용 키패드 대신 일반(한글) 키보드가 뜨는 두 가지 버그가 확인됐다.
  //  1) viewport 확대: iOS는 focus되는 control의 computed font-size가 16px 미만이면 자동으로
  //     확대한다 — 이 input이 쓰는 .set-num 클래스가 13px이었다(app/globals.css). 최소
  //     16px로 올려 근본 원인을 없앴다(viewport 태그의 user-scalable=no 같은 우회책 아님 —
  //     사용자가 직접 핀치줌하는 기능은 그대로 살아있다).
  //  2) 키보드 종류: type="number"만으로는 iOS WKWebView(특히 한국어 시스템 키보드가 기본일
  //     때)가 가끔 숫자 키패드 대신 일반 키보드를 띄운다 — inputMode="numeric"을 같이
  //     지정하면 이 휴리스틱과 무관하게 숫자 키패드가 확정적으로 뜬다. pattern="[0-9]*"는
  //     이 조합을 신뢰성 있게 만드는 iOS 권장 보완 속성(type=number에서는 표준상 무시되지만
  //     해가 없다). value/onChange 파싱 로직은 그대로 — 검증 규칙을 바꾸지 않는다.
  // 제한 숫자 입력: 빈 값은 빈 값으로 두고(0으로 바꾸지 않음) 1~MAX 밖이면 오류로 표시한다. 저장 시에도 같은 규칙으로 막는다.
  const limitInput = (key: LimitKey, label: string) => {
    const val = s ? s[key] : null;
    const invalid = !isValidLimit(val);
    return (
      <>
        <input
          type="number" inputMode="numeric" min={1} max={MAX_LIMIT} step={1} className="set-num" style={{ width: 60 }}
          aria-label={label} aria-invalid={invalid} value={val ?? ""}
          onChange={(e) => up(key, e.target.value === "" ? null : parseInt(e.target.value, 10))}
        />
        {invalid && <span className="set-soon-note" role="alert" style={{ marginLeft: 8, color: "var(--danger)" }}>1~{MAX_LIMIT} 사이로 입력해 주세요</span>}
      </>
    );
  };

  const numInput = (val: number, onCh: (n: number) => void, w = 60, disabled = false) => (
    <input
      type="number" inputMode="numeric" pattern="[0-9]*" min={0} className="set-num" style={{ width: w }}
      value={val} disabled={disabled}
      onChange={(e) => onCh(Math.max(0, parseInt(e.target.value || "0", 10)))}
    />
  );

  // Track 4 운영설정 재감사: 스케줄러 인프라가 없어 저장만 되고 실제로 작동하지 않는 항목 —
  // 정상 기능처럼 보이지 않도록 "준비 중" 배지를 붙이고 입력을 비활성화한다(값 자체는 유지).

  // 토글 스위치
  // UX 감사(B-9) — numInput은 "준비 중" 필드에 disabled를 넘기는데 toggle은 그런 파라미터
  // 자체가 없어서, "수강권으로 볼 수 없는 수업도 표시"(showAllClasses, 준비 중 배지 붙어있음)
  // 토글만 계속 켜고 끌 수 있고 값도 실제로 저장됐다 — 매니저가 "껐는데 왜 계속 다 보이지"로
  // 혼란스러울 수 있었다.
  const toggle = (label: string, on: boolean, onCh: (b: boolean) => void, disabled = false) => (
    <button role="switch" aria-label={label} aria-checked={on} className={`switch ${on ? "on" : ""}`} disabled={disabled} onClick={() => onCh(!on)}>
      <span className="knob" />
    </button>
  );

  return (
    <div className="app-shell">
      {toast && <div className="toast">{toast}</div>}

      <div className="back-header">
        <Link className="side" href="/manager" prefetch={false}>‹</Link>
        <div className="title">운영 설정</div>
        <div className="side" />
      </div>

      {!loading && activeCenter && permsLoading && (
        <div className="perm-guide" role="status" style={{ margin: "8px 20px" }}>권한을 확인하는 중이에요…</div>
      )}
      {!loading && activeCenter && !permsLoading && !canSave && (
        <div className="perm-guide is-error" role="status" style={{ margin: "8px 20px" }}>운영 설정을 변경할 권한이 없어요. 현재 설정은 읽기 전용으로만 볼 수 있어요 — 변경은 오너에게 문의하세요.</div>
      )}

      {centers.length > 1 && (
        <div className="center-switcher">
          {centers.map((c) => (
            <button aria-pressed={c.id === centerId} key={c.id} className={`center-chip ${c.id === centerId ? "on" : ""}`} onClick={async () => { if (c.id !== centerId && await confirmDiscardChanges()) setCenterId(c.id); }}>
              {c.name}
            </button>
          ))}
        </div>
      )}

      {error && <div className="error-toast">{error}<button onClick={() => setError(null)}>×</button></div>}

      {loading || !s ? (
        <Loading />
      ) : (
        <div className="settings-wrap">
          <fieldset className="settings-fieldset" disabled={!canSave} aria-readonly={!canSave}>
          {/* 01. 예약·취소 가능 시간 */}
          <div className="set-section-title">예약·취소 가능 시간</div>
          <div className="set-row col">
            <div className="set-label">그룹 수업 예약</div>
            <div className="set-inline">수업 {numInput(s.groupBookDaysBefore, (n) => up("groupBookDaysBefore", n))}일 전
              <input type="time" className="set-time" value={s.groupBookTime} onChange={(e) => up("groupBookTime", e.target.value)} />까지</div>
          </div>
          <div className="set-row col">
            <div className="set-label">그룹 수업 취소</div>
            <div className="set-inline">수업 {numInput(s.groupCancelDaysBefore, (n) => up("groupCancelDaysBefore", n))}일 전
              <input type="time" className="set-time" value={s.groupCancelTime} onChange={(e) => up("groupCancelTime", e.target.value)} />까지</div>
          </div>
          <div className="set-row col">
            <div className="set-label">프라이빗 예약</div>
            <div className="set-inline">수업 {numInput(s.privateBookDaysBefore, (n) => up("privateBookDaysBefore", n))}일 전
              <input type="time" className="set-time" value={s.privateBookTime} onChange={(e) => up("privateBookTime", e.target.value)} />까지</div>
          </div>
          <div className="set-row col">
            <div className="set-label">프라이빗 취소</div>
            <div className="set-inline">수업 {numInput(s.privateCancelDaysBefore, (n) => up("privateCancelDaysBefore", n))}일 전
              <input type="time" className="set-time" value={s.privateCancelTime} onChange={(e) => up("privateCancelTime", e.target.value)} />까지</div>
          </div>

          {/* 02. 당일 예약 */}
          <div className="set-section-title">당일 예약</div>
          <div className="set-row">
            <div className="set-label">당일 예약 허용</div>
            <button role="switch" aria-checked={s.allowSameDayBooking} aria-label="당일 예약 허용" className={`switch ${s.allowSameDayBooking ? "on" : ""}`} onClick={() => up("allowSameDayBooking", !s.allowSameDayBooking)}>
              <span className="knob" />
            </button>
          </div>
          {s.allowSameDayBooking && (
            <div className="set-row col">
              <div className="set-label">당일 예약 변경 가능 시간 (그룹 수업, 시작 전까지)</div>
              {/* 실기기 QA(2026-10-01) — 이 두 input이 항상 disabled였다(disabled 인자로 true
                  고정). fix_same_day_cancel_and_waitlist_auto_deadline.sql 주석에 따르면 "정기
                  스케줄러가 필요해서 저장만 되고 실제로 안 읽힌다"는 판단은 틀렸고, 그 마이그레이션
                  에서 cancel_reservation()이 이미 same_day_change_hours/minutes를 실제로 읽어
                  당일 예약 취소 마감 계산에 쓰도록 고쳐졌다 — 즉 이 값은 지금 라이브 백엔드에서
                  정상 동작 중인데 UI만 영구히 잠겨 있었다(값 변경 자체가 불가능한 상태). 저장
                  방식/검증 로직(음수 방지)은 그대로 두고 입력만 다시 허용한다. */}
              <div className="set-inline">{numInput(s.sameDayChangeHours, (n) => up("sameDayChangeHours", n))}시간
                {numInput(s.sameDayChangeMinutes, (n) => up("sameDayChangeMinutes", n))}분 전</div>
            </div>
          )}

          {/* 03. 폐강 */}
          <div className="set-section-title">수업 폐강 시간</div>
          <div className="set-row">
            <div className="set-label">자동 폐강 사용</div>
            {toggle("자동 폐강 사용", s.autocancelEnabled, (b) => up("autocancelEnabled", b))}
          </div>
          {s.autocancelEnabled && (
            <div className="set-row col">
              <div className="set-label">최소 인원 미달 시, 시작 전 자동 폐강</div>
              <div className="set-inline">{numInput(s.autocancelHours, (n) => up("autocancelHours", n), 56)}시간
                {numInput(s.autocancelMinutes, (n) => up("autocancelMinutes", n), 56)}분 전</div>
              <div className="set-soon-note">폐강되면 확정·대기 예약이 모두 취소되고 수강권 횟수가
                복구돼요. 회원에게는 알림이 가요 — 기본값은 꺼짐이라, 켜기 전엔 지금처럼 수업 관리
                화면에서 수동으로 처리해주세요.</div>
              {(s.autocancelHours ?? 0) === 0 && (s.autocancelMinutes ?? 0) === 0 && (
                <div className="set-soon-note" style={{ color: "var(--warning)" }}>
                  시간·분이 모두 0이면 &quot;시작 전&quot;이라는 조건 자체가 성립하지 않아 자동 폐강이 실행되지
                  않아요 — 최소 몇 분 이상으로 설정해주세요.
                </div>
              )}
            </div>
          )}

          {/* 04. 대기 자동 예약 */}
          <div className="set-section-title">예약대기 자동 예약 시간</div>
          <div className="set-row col">
            <div className="set-label">공석 발생 시, 시작 전까지 자동 예약 (0이면 취소시간 적용)</div>
            {/* 실기기 QA(2026-10-01, root cause) — "0시간/0분을 눌러도 반응이 없다"는 리포트의
                원인: 이 두 input이 disabled=true로 하드코딩돼 있었다(아래 위와 동일한
                fix_same_day_cancel_and_waitlist_auto_deadline.sql 마이그레이션이 cancel_
                reservation()에서 waitlist_auto_hours/minutes를 실제로 읽어 대기 자동승격 마감을
                계산하도록 이미 고쳐놓은 상태 — "스케줄러가 없어 작동 안 함"이라는 예전 전제가
                틀렸었다). 0은 "취소시간 적용"이라는 유효한 값이라(주석 그대로) validation으로
                막지 않는다 — min=0만 유지, 상한 없음, 기존 그대로. */}
            <div className="set-inline">{numInput(s.waitlistAutoHours, (n) => up("waitlistAutoHours", n))}시간
              {numInput(s.waitlistAutoMinutes, (n) => up("waitlistAutoMinutes", n))}분 전</div>
          </div>

          {/* 05. 대기 횟수 */}
          <div className="set-section-title">예약 대기 가능 횟수</div>
          <div className="set-row">
            <div className="set-label">한 주 그룹수업 최대 대기 (0이면 대기 기능 끔)</div>
            <div className="set-inline">{numInput(s.waitlistWeeklyLimit, (n) => up("waitlistWeeklyLimit", n))}회</div>
          </div>

          {/* 06. 일일 예약 */}
          <div className="set-section-title">일일 예약 가능 횟수</div>
          <div className="set-row">
            <div className="set-label">일일 예약 횟수 제한</div>
            {toggle("일일 예약 횟수 제한", s.dailyBookLimitEnabled, (b) => upLimitToggle("dailyBookLimit", b))}
          </div>
          {s.dailyBookLimitEnabled && (
            <div className="set-row">
              <div className="set-label">하루 최대</div>
              <div className="set-inline">{limitInput("dailyBookLimit", "하루 최대 예약 횟수")}회</div>
            </div>
          )}

          {/* 07. 예약 오픈 기한 */}
          <div className="set-section-title">예약 가능 기한 (오픈 시점)</div>
          <div className="set-row col">
            <div className="set-label">그룹 수업</div>
            <div className="set-inline">수업 {numInput(s.groupOpenDaysBefore, (n) => up("groupOpenDaysBefore", n))}일 전
              <input type="time" className="set-time" value={s.groupOpenTime} onChange={(e) => up("groupOpenTime", e.target.value)} />부터</div>
          </div>
          <div className="set-row col">
            <div className="set-label">프라이빗</div>
            <div className="set-inline">수업 {numInput(s.privateOpenDaysBefore, (n) => up("privateOpenDaysBefore", n))}일 전
              <input type="time" className="set-time" value={s.privateOpenTime} onChange={(e) => up("privateOpenTime", e.target.value)} />부터</div>
          </div>

          {/* 08. 슬롯 단위 */}
          <div className="set-section-title">프라이빗 예약 시간 단위</div>
          <div className="mem-filters" style={{ padding: "0 20px 8px" }}>
            {SLOT_UNITS.map((u) => (
              <button aria-pressed={s.privateSlotUnit === u.value} key={u.value} className={`filter-chip ${s.privateSlotUnit === u.value ? "on" : ""}`} onClick={() => up("privateSlotUnit", u.value)}>{u.label}</button>
            ))}
          </div>
          {/* F04: 이 값은 현재 예약·수업 생성 어디에서도 시간을 제한하지 않는다(정책 미정 — 적용 범위는 별도 결정 대기). 동작을 오해하지 않도록 안내만 한다. */}
          <div className="perm-guide" style={{ margin: "0 20px 8px" }}>
            지금은 프라이빗 수업을 만들 때 참고하는 기본 단위예요. 이미 만든 수업의 시작 시각이나 회원 예약을 이 단위로 제한하지는 않아요.
          </div>

          {/* 09. 동시 최대 */}
          <div className="set-section-title">프라이빗 동시 수업 최대 개수</div>
          <div className="set-row">
            <div className="set-label">같은 시간대 최대 개수 제한</div>
            {toggle("프라이빗 동시 수업 제한", s.privateMaxConcurrentEnabled, (b) => upLimitToggle("privateMaxConcurrent", b))}
          </div>
          {s.privateMaxConcurrentEnabled && (
            <div className="set-row">
              <div className="set-label">최대</div>
              <div className="set-inline">{limitInput("privateMaxConcurrent", "같은 시간대 프라이빗 최대 개수")}개</div>
            </div>
          )}

          {/* 수업매출 캘린더: 정기권(기간제) 매출 배분 방식 */}
          <div className="set-section-title">수업매출 캘린더 — 정기권 매출 배분 방식</div>
          <div className="set-row col">
            <div className="set-label">무제한/기간제 수강권의 매출을 어떻게 표시할지</div>
            <SegmentedTabs label="정기권 매출 표시 방식" value={s.unlimitedPassRevenueMode}
              items={[{ value: "usage_split", label: "이용 횟수로 분배" }, { value: "purchase_date_full", label: "구매일에 전액 표시" }]}
              onChange={(value) => up("unlimitedPassRevenueMode", value)} />
            <div className="set-soon-note">
              &quot;기간 중 이용 횟수로 분배&quot;는 결제금액을 그 수강권으로 실제 이용한 수업 횟수로
              나눠 각 수업 날짜에 배분해요(기간이 끝나기 전에는 지금까지의 이용 횟수 기준
              추정치로 표시되고, 더 이용할수록 자동으로 다시 계산돼요). &quot;구매일에 전액 표시&quot;는
              수업별로 나누지 않고 결제한 날 하루에 전체 금액을 표시해요.
            </div>
          </div>

          {/* 10. 인원 표시 */}
          <div className="set-section-title">회원 앱 인원 표시</div>
          <div className="set-row">
            <div className="set-label">그룹 수업 예약 인원 표시</div>
            {toggle("그룹 수업 예약 인원 표시", s.showGroupReservedCount, (b) => up("showGroupReservedCount", b))}
          </div>
          <div className="set-row">
            <div className="set-label">그룹 수업 대기 인원 표시</div>
            {toggle("그룹 수업 대기 인원 표시", s.showGroupWaitlistCount, (b) => up("showGroupWaitlistCount", b))}
          </div>

          {/* 11~17. 기능 on/off */}
          <div className="set-section-title">기능 사용 여부</div>
          {/* E-6: 문의 게시판/락커/라운지 사용 토글 제거 — 어디서도 이 값을 읽는 코드가 없어
              (docs/TODO.md에 근거 기록) 관리자가 켜고 꺼도 실제 효과가 없는 항목이었다.
              DB 컬럼(use_inquiry_board/use_locker/use_lounge)은 이번에 지우지 않는다(향후
              기능 플래그로 재사용될 수 있어 별도 migration 이슈로 분리).
              show_point_history는 P1-1(포인트 원장 이원화 정리) 범위로 넘겨 여기서 뺐다. */}
          {([
            ["deductOnLateCancel", "취소 시간 이후 취소 시 횟수 차감"],
            ["autoUnpaidInput", "수강권 미수금 자동 입력"],
          ] as [keyof CenterSettings, string][]).map(([key, label]) => (
            <div className="set-row" key={key}>
              <div className="set-label">{label}</div>
              {toggle(label, s[key] as boolean, (b) => up(key, b))}
            </div>
          ))}
          {/* P1-9 완료(2026-09-09): is_membership_eligible_for_class() 공용 SQL 함수를
              reserve_class()/reserve_with_membership()와 fetchMonthData()가 그대로
              같이 써서 자격 판정 로직이 한 곳에만 있다(드리프트 방지, add_shared_class_
              eligibility_and_show_all_classes_filter.sql 참고). */}
          <div className="set-row">
            <div className="set-label">수강권으로 볼 수 없는 수업도 표시</div>
            {toggle("수강권으로 볼 수 없는 수업 표시", s.showAllClasses, (b) => up("showAllClasses", b), true)}
          </div>

          </fieldset>
          <div style={{ padding: "20px 20px 40px" }}>
            {!canSave ? <span className="save-status" role="status">읽기 전용</span> : !dirty && !busy ? <span className="save-status" role="status">저장됨</span> : <button
              className="primary-btn"
              disabled={busy || !dirty || !canSave}
              onClick={handleSave}
            >
              {busy ? "저장 중" : "변경사항 저장"}
            </button>}
          </div>
        </div>
      )}
    </div>
  );
}
