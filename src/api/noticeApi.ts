import { apiRequest, queryString } from "./client";

export type NoticeScope = "ALL" | "BOARD" | "ACTIVITY" | "TARGET";

export interface NoticeCreateRequest {
  scope: NoticeScope;
  boardId?: number;
  activityId?: number;
  generationIds?: number[];
  majors?: string[];
  // 서버 필수값: 디스코드 웹훅 체크 여부를 항상 true/false로 보낸다 (생략·null이면 요청 거절)
  discordEnabled: boolean;
  title: string;
  content: string;
}

export interface NoticeItem {
  id: number;
  title: string;
  content?: string;
  scope: NoticeScope;
  authorId: number;
  authorName?: string;
  createdAt: string;
  read?: boolean;
}

export interface NoticeListResponse {
  items: NoticeItem[];
  nextCursor?: number;
}

export function getNotices(activityId?: number, size = 50) {
  return apiRequest<NoticeListResponse>(
    `/notices${queryString({ activityId, size })}`,
  );
}

export function getNotice(noticeId: number) {
  return apiRequest<NoticeItem>(`/notices/${noticeId}`);
}

export function createNotice(body: NoticeCreateRequest) {
  return apiRequest<NoticeItem>("/notices", {
    method: "POST",
    body,
  });
}
export interface NoticeUpdateRequest {
  title: string;
  content: string;
}

export function updateNotice(noticeId: number, body: NoticeUpdateRequest) {
  return apiRequest<NoticeItem>(`/notices/${noticeId}`, {
    method: "PATCH",
    body,
  });
}
