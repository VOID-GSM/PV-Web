import { api } from "./client";

// ─────────────────────────────────────────────
// 노션 가져오기 (import-controller)
// 흐름: ① 파일 올리기 → ② 서버가 글로 쪼갤 때까지 기다리기 → ③ 글마다 유형을 정해서 저장
// ─────────────────────────────────────────────

// 가져오기 상태: 쪼개는 중 / 다 쪼갬 / 저장 완료 / 실패
export type ImportStatus = "PROCESSING" | "READY" | "CONFIRMED" | "FAILED";

// 저장할 유형: 정리글 / 업무일지 / 면접 답변
// ⚠ 면접 답변 값 이름은 Swagger의 ImportConfirmRequest Schema와 같아야 한다
export type ImportDocumentType = "POST" | "WORKLOG" | "INTERVIEW";

// 서버가 쪼갠 글 하나 (미리보기)
export interface ImportDocumentPreview {
  documentId: number;
  // zip 안의 파일 경로
  sourcePath: string;
  title: string;
  // 앞부분 내용
  preview: string;
  // 글자 수
  contentLength: number;
}

// ② 가져오기 상태 조회 결과
export interface ImportStatusResponse {
  importId: number;
  status: ImportStatus;
  fileName: string;
  // 실패했을 때 이유 (아니면 null)
  failReason: string | null;
  createdAt: string;
  documents: ImportDocumentPreview[];
}

// ③ 저장할 때 글 하나마다 보낼 것
export interface ImportConfirmItem {
  documentId: number;
  type: ImportDocumentType;
  // 작성자 회원 번호
  authorId: number;
  // 정리글일 때 연결할 활동 번호
  activityId?: number;
  // 글 날짜 (세계 시각 모양 "2026-11-26T12:16:30.638Z")
  createdAt?: string;
  // 공개 범위 (업무일지에서 의미가 있다)
  visibility?: "PUBLIC" | "PRIVATE";
}

// ③ 저장 결과 (유형별로 몇 개 저장됐는지)
export interface ImportConfirmResult {
  importId: number;
  postCount: number;
  worklogCount: number;
  interviewCount: number;
  // 저장하지 않고 건너뛴 글
  skippedCount: number;
  // 면접 답변인데 맞는 질문을 못 찾은 글
  unmatchedCount: number;
}

// ① 파일 올리기 — POST /import (multipart: file)
export const uploadImport = async (file: File) => {
  // FormData: 파일을 서버로 보낼 때 쓰는 상자
  const form = new FormData();
  form.append("file", file);
  const { data } = await api.post<{ importId: number; status: ImportStatus }>("/import", form, {
    // 파일을 보내는 형식이라고 알려준다 (경계 문자열은 axios가 알아서 붙인다)
    headers: { "Content-Type": "multipart/form-data" },
  });
  return data;
};

// ② 상태 조회 — GET /import/{importId}
export const getImport = async (importId: number) => {
  const { data } = await api.get<ImportStatusResponse>(`/import/${importId}`);
  return data;
};

// ③ 저장 — POST /import/{importId}/confirm { documents: [...] }
export const confirmImport = async (importId: number, documents: ImportConfirmItem[]) => {
  const { data } = await api.post<ImportConfirmResult>(`/import/${importId}/confirm`, { documents });
  return data;
};

// ms만큼 기다리기 (서버가 다 쪼갤 때까지 잠깐씩 쉬면서 다시 물어볼 때 쓴다)
const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

// ② 를 "다 쪼개질 때까지" 반복 — 1초마다 최대 60번(약 1분) 물어본다
export const waitForImportReady = async (importId: number) => {
  for (let tries = 0; tries < 60; tries++) {
    const status = await getImport(importId);
    if (status.status === "READY") return status;
    if (status.status === "FAILED") {
      throw new Error(status.failReason || `${status.fileName} 파일을 읽지 못했습니다`);
    }
    await wait(1000);
  }
  throw new Error("파일 처리 시간이 너무 오래 걸립니다. 잠시 후 다시 시도해 주세요");
};