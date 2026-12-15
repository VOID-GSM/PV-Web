import { api } from "./client";

// 내 재입장 코드 (GET /auth/members/me/re-entry-link 응답)
export interface ReEntryCode {
  code: string;
}

// 재발급 결과 (POST /auth/members/{memberId}/re-entry-links 응답)
export interface ReEntryCodeIssued {
  memberId: number;
  code: string;
}

// ★ 접속 기기 수 (GET /auth/members/me/devices/count 응답)
export interface DeviceCount {
  count: number;
}

// 내 재입장 코드 불러오기 — GET /auth/members/me/re-entry-link
export const getMyReEntryCode = async () => {
  const { data } = await api.get<ReEntryCode>("/auth/members/me/re-entry-link");
  return data;
};

// 재입장 코드 재발급 — POST /auth/members/{memberId}/re-entry-links
// ⚠ 재발급하면 그 회원의 모든 기기가 로그아웃된다
export const issueReEntryCode = async (memberId: number) => {
  const { data } = await api.post<ReEntryCodeIssued>(`/auth/members/${memberId}/re-entry-links`);
  return data;
};

// ★ 내 계정에 연결된 기기 수 — GET /auth/members/me/devices/count
export const getMyDeviceCount = async () => {
  const { data } = await api.get<DeviceCount>("/auth/members/me/devices/count");
  return data;
};

// ★ 이 기기 로그아웃 — POST /auth/logout { refreshToken } (성공하면 204, 내용 없음)
// 마지막 기기면 서버가 409 "마지막 기기는 로그아웃할 수 없습니다."
export const logoutThisDevice = async (refreshToken: string) => {
  await api.post("/auth/logout", { refreshToken });
};