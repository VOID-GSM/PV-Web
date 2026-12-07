import type { ActivityDetail } from "../api/activityApi";

// 서버 요일 값 → 화면 글자
const DAY_OF_WEEK_LABEL: Record<string, string> = {
  MONDAY: "월요일",
  TUESDAY: "화요일",
  WEDNESDAY: "수요일",
  THURSDAY: "목요일",
  FRIDAY: "금요일",
  SATURDAY: "토요일",
  SUNDAY: "일요일",
};

// "매주 수요일 16:00" (요일과 시간이 없으면 "일정 미정")
export function formatActivitySchedule(
  detail: Pick<
    ActivityDetail,
    "repeatTime" | "repeatDayOfWeek" | "repeatType" | "repeatDaysOfWeek"
  >,
) {
  const days = detail.repeatDaysOfWeek?.length
    ? detail.repeatDaysOfWeek
    : detail.repeatDayOfWeek
      ? [detail.repeatDayOfWeek]
      : [];
  const dayLabels = days.map((day) => {
    const label = DAY_OF_WEEK_LABEL[day] ?? day;
    return label.replace("요일", "");
  });
  const time = detail.repeatTime ? detail.repeatTime.slice(0, 5) : "";
  const repeatLabel: Record<string, string> = {
    DAILY: "매일",
    WEEKLY: "매주",
    BIWEEKLY: "격주",
    MONTHLY: "매월",
  };
  const cadence = detail.repeatType
    ? repeatLabel[detail.repeatType]
    : days.length
      ? "매주"
      : "";
  const daysText = dayLabels.length ? ` ${dayLabels.join("·")}` : "";
  const text = `${cadence}${daysText}${time ? ` ${time}` : ""}`.trim();
  return text || "일정 미정";
}

// "2026-11-25 ~ 2027-01-06"
export function formatActivityPeriod(summary: {
  startDate?: string;
  endDate?: string;
}) {
  return `${summary.startDate ?? ""} ~ ${summary.endDate ?? ""}`;
}

// 주제를 정하는 방식과 시점
// - 투표형: 회차 N일 전에 투표가 열린다
// - 지정형: 회차 N일 전부터 스터디장에게 주제 입력 알림이 간다
export function formatTopicRule(
  detail: Pick<
    ActivityDetail,
    "topicMode" | "topicModeLabel" | "topicOpenDaysBefore"
  >,
) {
  const label =
    detail.topicModeLabel ||
    (detail.topicMode === "VOTE"
      ? "투표형"
      : detail.topicMode === "ASSIGNED"
        ? "지정형"
        : "");

  if (!label) return "규칙 미정";

  const days = detail.topicOpenDaysBefore;
  if (days === undefined || days === null) return label;

  return detail.topicMode === "ASSIGNED"
    ? `${label} · 회차 ${days}일 전 주제 입력 알림`
    : `${label} · 회차 ${days}일 전 투표 개설`;
}
