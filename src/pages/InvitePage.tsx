import React, { useCallback, useEffect, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import logoWhite from "../assets/images/logo-white.png";
import linkIcon from "../assets/icons/link.svg";
import alertIcon from "../assets/icons/alert.svg";

import {
  GENERATION_OPTIONS,
  DEPARTMENT_OPTIONS,
  FEATURE_LIST,
} from "../constants/invite";
import {
  getInvite,
  createJoinRequest,
  reEntryLink,
  type InviteInfo,
} from "../api/authApi";
// ☆ 서버 에러에서 상태 번호(410 등)를 꺼내려고
import { ApiError } from "../api/client";
import { SelectionChip } from "../components/invite/SelectionChip";
// 브라우저 alert 대신 쓸 토스트
import Toast from "../components/common/Toast";
import type { CalendarEvent } from "../types/calendar";

export interface InvitePageProps {
  events?: CalendarEvent[];
  activeMenu?: string;
  onNavigate?: (menu: string) => void;
  onOpenAddModal?: () => void;
  onAddEvent?: (newEvent: CalendarEvent) => void;
}

// 토스트 하나의 모양 (id가 바뀌면 같은 문구여도 새로 뜬다)
type ToastState = { id: number; message: string; type: "success" | "info" };

// ☆ 다 쓴 초대 링크일 때 보여줄 문구 (서버가 410을 보낸다)
const EXHAUSTED_MESSAGE =
  "사용 횟수가 모두 소진된 초대 링크입니다. 부장에게 새 초대 링크를 요청해 주세요.";

// ☆ 초대 링크 관련 에러 → 안내 문구 (410이면 소진 안내, 아니면 서버 문구)
const toInviteErrorMessage = (error: unknown, fallback: string) => {
  if (error instanceof ApiError && error.status === 410) return EXHAUSTED_MESSAGE;
  return error instanceof Error ? error.message : fallback;
};

const InvitePage: React.FC<InvitePageProps> = () => {
  const { code } = useParams<{ code: string }>();

  const [inviteInfo, setInviteInfo] = useState<InviteInfo | null>(null);
  // 초대 정보를 불러오지 못했을 때의 안내 문구 (없으면 "")
  const [inviteError, setInviteError] = useState("");
  const [isSubmitting, setIsSubmitting] = useState(false);
  // 입장(또는 승인 요청)을 마친 뒤 버튼에 보여줄 문구 (아직이면 "")
  const [doneLabel, setDoneLabel] = useState("");

  const [isReEntryOpen, setIsReEntryOpen] = useState(false);
  const [reEntryCode, setReEntryCode] = useState("");
  const [reEntryError, setReEntryError] = useState("");
  const [isReEntering, setIsReEntering] = useState(false);
  // ☆ 재입장 후 새로 발급된 코드 (있으면 안내 창을 띄운다)
  const [newReEntryCode, setNewReEntryCode] = useState("");
  const [newCodeCopied, setNewCodeCopied] = useState(false);

  const [name, setName] = useState("");
  const [generation, setGeneration] = useState("");
  const [departments, setDepartments] = useState<string[]>([]);

  const [errors, setErrors] = useState({
    name: false,
    generation: false,
    departments: false,
  });

  // 지금 떠 있는 토스트 (null이면 안 보임)
  const [toast, setToast] = useState<ToastState | null>(null);

  // 토스트 띄우기: 이전 번호 + 1로 새 토스트를 만든다
  const showToast = (message: string, type: "success" | "info" = "info") => {
    setToast((prev) => ({ id: (prev?.id ?? 0) + 1, message, type }));
  };
  // 토스트 닫기 (Toast가 2.5초 뒤 부른다)
  const closeToast = useCallback(() => setToast(null), []);

  // 입장 후 안내 토스트를 잠깐 보여주고 오늘 할 일 화면으로 이동한다
  const redirectTimerRef = useRef<number | null>(null);
  const goToToday = () => {
    redirectTimerRef.current = window.setTimeout(
      // navigate 대신 페이지를 새로 열며 이동한다
      // (입장 화면에서는 토큰이 없어 일정·할 일·내 정보를 못 불러온 상태라, 새 토큰으로 처음부터 다시 불러오게)
      () => window.location.replace("/today"),
      1000,
    );
  };
  useEffect(() => {
    return () => {
      if (redirectTimerRef.current !== null) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!code) return;

    let cancelled = false;

    getInvite(code)
      .then((info) => {
        if (cancelled) return;
        setInviteInfo(info);
        setInviteError("");
      })
      .catch((error: unknown) => {
        console.error("초대 정보 조회 실패:", error);

        if (!cancelled) {
          // ☆ 다 쓴 링크(410)면 소진 안내
          setInviteError(toInviteErrorMessage(error, "초대 정보를 불러오지 못했습니다."));
        }
      });

    return () => {
      cancelled = true;
    };
  }, [code]);

  // 초대 링크 없이 들어왔거나, 링크 정보를 불러오지 못했을 때 폼 위에 보여줄 안내
  const inviteNotice = !code
    ? "유효한 초대 링크로 접속해 주세요. 초대 링크를 받은 분만 입장할 수 있습니다."
    : inviteError;

  const generationOptions =
    inviteInfo?.generations?.map((item) => `${item.number}기`) ??
    GENERATION_OPTIONS;

  const departmentOptions =
    inviteInfo?.majors?.map(
      (major) =>
        ({
          FRONTEND: "Front-end",
          BACKEND: "Back-end",
          DEVOPS: "DevOps",
          DESIGN: "Design",
        })[major],
    ) ?? DEPARTMENT_OPTIONS;

  const toggleGeneration = (item: string) => {
    setGeneration((prev) => (prev === item ? "" : item));
    setErrors((prev) => ({ ...prev, generation: false }));
  };

  const toggleDepartment = (department: string) => {
    setDepartments((prev) =>
      prev.includes(department)
        ? prev.filter((item) => item !== department)
        : [...prev, department],
    );

    setErrors((prev) => ({ ...prev, departments: false }));
  };

  const handleSubmit = async () => {
    const nameError = name.trim() === "";
    const generationError = generation === "";
    const departmentsError = departments.length === 0;

    setErrors({
      name: nameError,
      generation: generationError,
      departments: departmentsError,
    });

    if (nameError || generationError || departmentsError) return;

    if (!code || !inviteInfo) {
      showToast("유효한 초대 링크로 접속해 주세요.");
      return;
    }

    const selectedGeneration = inviteInfo.generations.find(
      (item) => `${item.number}기` === generation,
    );

    if (!selectedGeneration) {
      showToast("초대 링크에서 제공한 기수를 선택해 주세요.");
      return;
    }

    const majorMap: Record<
      string,
      "FRONTEND" | "BACKEND" | "DEVOPS" | "DESIGN"
    > = {
      "Front-end": "FRONTEND",
      "Back-end": "BACKEND",
      DevOps: "DEVOPS",
      Design: "DESIGN",
    };

    setIsSubmitting(true);

    try {
      const result = await createJoinRequest(code, {
        name: name.trim(),
        generationId: selectedGeneration.id,
        majors: departments
          .map((department) => majorMap[department])
          .filter(
            (major): major is "FRONTEND" | "BACKEND" | "DEVOPS" | "DESIGN" =>
              Boolean(major),
          ),
      });

      localStorage.setItem("pvweb:memberId", String(result.memberId));

      if (result.accessToken) {
        localStorage.setItem("pvweb:accessToken", result.accessToken);
      }

      if (result.refreshToken) {
        localStorage.setItem("pvweb:refreshToken", result.refreshToken);
      }

      localStorage.setItem(
        "pvweb:invite-profile:v1",
        JSON.stringify({
          name: name.trim(),
          generation,
          departments,
          joinedAt: new Date().toISOString(),
        }),
      );

      if (result.status === "JOINED") {
        setDoneLabel("입장 완료");
        showToast("팀 입장이 완료되었습니다.", "success");
        goToToday();
      } else {
        // 승인 대기: 버튼을 "승인 대기 중"으로 바꿔서 중복 요청을 막는다
        setDoneLabel("승인 대기 중");
        showToast(
          "가입 요청을 보냈습니다. 팀 관리자의 승인을 기다려 주세요.",
          "success",
        );
      }
    } catch (error) {
      console.error("초대 가입 요청 실패:", error);

      // ☆ 페이지를 연 사이에 다른 사람이 링크를 다 써 버렸으면(410) 위 안내 상자에도 표시
      const message = toInviteErrorMessage(error, "가입 요청을 보내지 못했습니다.");
      if (error instanceof ApiError && error.status === 410) {
        setInviteError(message);
      }
      showToast(message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReEntry = async () => {
    const enteredCode = reEntryCode.trim();

    if (!enteredCode) {
      setReEntryError("재입장 코드를 입력해 주세요.");
      return;
    }

    setReEntryError("");
    setIsReEntering(true);

    try {
      const result = await reEntryLink(enteredCode);
      localStorage.setItem("pvweb:memberId", String(result.memberId));

      if (result.accessToken) {
        localStorage.setItem("pvweb:accessToken", result.accessToken);
      }

      if (result.refreshToken) {
        localStorage.setItem("pvweb:refreshToken", result.refreshToken);
      }

      setIsReEntryOpen(false);

      // ☆ 재입장 코드는 1회용이라 서버가 새 코드를 준다 (백엔드 반영 전에는 없을 수 있다)
      const newCode = (result as { reEntryCode?: string }).reEntryCode;

      if (result.status === "JOINED") {
        if (newCode) {
          // ☆ 새 코드가 있으면 바로 넘어가지 않고 안내 창부터
          setNewCodeCopied(false);
          setNewReEntryCode(newCode);
          return;
        }
        showToast("재입장이 완료되었습니다.", "success");
        goToToday();
      } else {
        showToast(
          "재입장 요청을 보냈습니다. 팀 관리자의 승인을 기다려 주세요.",
          "success",
        );
      }
    } catch (error) {
      console.error("재입장 실패:", error);

      // 모달 안에 오류 문구를 보여준다 (모달을 닫지 않고 다시 입력할 수 있게)
      setReEntryError(
        error instanceof Error
          ? error.message
          : "재입장에 실패했습니다. 코드를 확인해 주세요.",
      );
    } finally {
      setIsReEntering(false);
    }
  };

  // ☆ 새 코드 복사
  const copyNewCode = async () => {
    try {
      await navigator.clipboard.writeText(newReEntryCode);
      setNewCodeCopied(true);
    } catch {
      showToast("복사하지 못했습니다. 코드를 직접 적어 두세요.");
    }
  };

  return (
    <div className="min-h-dvh w-full bg-[#f7f7f7] font-pretendard">
      <div className="flex min-h-dvh w-full">
        {/* 왼쪽 검은 영역: 화면 높이만큼 채우고, 아래 상자는 mt-auto로 맨 아래에 붙인다 */}
        <section className="flex min-h-dvh w-[41%] min-w-[560px] flex-col bg-black px-[6.5%] py-[5.5%] text-white">
          <div className="mb-[5%]">
            <img
              src={logoWhite}
              alt="VOID"
              className="h-auto w-[145px] object-contain"
            />
          </div>

          <div>
            <h1 className="text-[42px] font-bold leading-[1.35] tracking-[-0.04em]">
              까먹지 않게,
              <br />
              먼저 알려주는 팀 운영 도구
            </h1>

            <p className="mt-5 text-[15px] leading-[1.7] text-[#777]">
              일정 · 스터디 · 과제 · 기록을 한 곳에 모으고,
              <br />
              해야 할 사람에게 해야 할 타이밍에 먼저 알립니다.
            </p>
          </div>

          <div className="mt-[7%] space-y-7">
            {FEATURE_LIST.map((feature, idx) => (
              <div key={idx} className="flex items-center gap-4">
                <div className="flex h-12 w-12 items-center justify-center rounded-[10px] bg-[#1d1d1d]">
                  <img src={feature.icon} alt="" className="h-6 w-6" />
                </div>

                <div>
                  <p className="text-[16px] font-bold">{feature.title}</p>
                  <p className="mt-1 text-[12px] text-[#777]">
                    {feature.description}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <div className="mt-auto rounded-[10px] bg-[#181818] px-5 py-4 pt-4">
            <div className="flex items-center gap-3 text-[13px] text-[#777]">
              <img src={linkIcon} alt="" className="h-5 w-5" />

              <span>
                {inviteInfo?.teamName ??
                  (code ? "초대 링크 확인 중" : "초대 링크 없음")}{" "}
                ·{" "}
                {inviteInfo
                  ? inviteInfo.approvalRequired
                    ? "관리자 승인 후 입장"
                    : "바로 입장 가능"
                  : !code
                    ? "초대 링크로 접속해 주세요"
                    : inviteError
                      ? "초대 링크를 확인해 주세요"
                      : "초대 정보를 불러오는 중입니다"}
              </span>
            </div>
          </div>
        </section>

        {/* 오른쪽: 화면 높이만큼 채우고, 카드가 길어도 위아래 여백을 둔다 */}
        <section className="flex min-h-dvh flex-1 items-center justify-center bg-[#f7f7f7] px-6 py-10">
          <div className="w-full max-w-[520px] rounded-[18px] bg-white p-[44px] shadow-[0_8px_30px_rgba(0,0,0,0.08)]">
            <h2 className="text-[23px] font-bold tracking-[-0.03em]">
              프로필을 입력하고 입장하세요
            </h2>

            <p className="mt-2 text-[11px] text-[#999]">
              별도 로그인이 없습니다. 입장하면 이 기기에 인증 토큰이 저장돼요.
            </p>

            {/* 초대 링크가 없거나 잘못됐을 때 안내 (alert 대신) */}
            {inviteNotice && (
              <div className="mt-5 flex gap-3 rounded-[8px] bg-[#fff1f0] px-4 py-3 text-[11px] leading-[1.5] text-[#c0392b]">
                <img src={alertIcon} alt="" className="mt-[1px] h-4 w-4" />
                <p>{inviteNotice}</p>
              </div>
            )}

            <div className="mt-8">
              <label className="text-[12px] font-medium">이름</label>

              <input
                value={name}
                onChange={(e) => {
                  setName(e.target.value);

                  if (e.target.value.trim() !== "") {
                    setErrors((prev) => ({ ...prev, name: false }));
                  }
                }}
                className={`mt-2 h-[42px] w-full rounded-[7px] border px-3 text-[13px] outline-none ${
                  errors.name
                    ? "border-red-500 focus:border-red-500"
                    : "border-[#999] focus:border-black"
                }`}
              />

              {errors.name ? (
                <p className="mt-2 text-[10px] text-red-500">
                  이름을 입력해주세요.
                </p>
              ) : (
                <p className="mt-2 text-[10px] text-[#aaa]">
                  팀원에게 보이는 이름입니다
                </p>
              )}
            </div>

            <div className="mt-7">
              <label className="text-[12px] font-medium">기수</label>

              <div className="mt-3 flex gap-2">
                {generationOptions.map((item) => (
                  <SelectionChip
                    key={item}
                    label={item}
                    selected={generation === item}
                    onClick={() => toggleGeneration(item)}
                  />
                ))}
              </div>

              {errors.generation ? (
                <p className="mt-2 text-[10px] text-red-500">
                  기수를 선택해주세요.
                </p>
              ) : (
                <p className="mt-2 text-[10px] text-[#aaa]">
                  기수 목록은 부장이 관리합니다
                </p>
              )}
            </div>

            <div className="mt-7">
              <div className="flex items-center justify-between">
                <label className="text-[12px] font-medium">전공</label>
                <span className="text-[10px] text-[#aaa]">복수 선택 가능</span>
              </div>

              <div className="mt-3 flex flex-wrap gap-2">
                {departmentOptions.map((department) => (
                  <SelectionChip
                    key={department}
                    label={department}
                    selected={departments.includes(department)}
                    onClick={() => toggleDepartment(department)}
                  />
                ))}
              </div>

              {errors.departments ? (
                <p className="mt-2 text-[10px] text-red-500">
                  전공을 하나 이상 선택해주세요.
                </p>
              ) : (
                <p className="mt-2 text-[10px] text-[#aaa]">
                  과제 · 스터디 추천과 아바타 색상에 사용됩니다
                </p>
              )}
            </div>

            <div className="mt-7 flex gap-3 rounded-[8px] bg-[#eaf3ff] px-4 py-4 text-[11px] leading-[1.5] text-[#4d78a8]">
              <img src={alertIcon} alt="" className="mt-[1px] h-4 w-4" />

              <p>
                입장하면 개인 초대장 코드가 발급됩니다. 기기를 바꿀 때 필요하니
                설정 화면에서 꼭 확인하세요.
              </p>
            </div>

            <button
              type="button"
              onClick={handleSubmit}
              disabled={isSubmitting || doneLabel !== "" || !inviteInfo}
              className="mt-6 flex h-[46px] w-full cursor-pointer items-center justify-center gap-2 rounded-[7px] bg-black text-[13px] font-medium text-white transition hover:bg-[#222] active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50"
            >
              {isSubmitting ? "입장 중..." : doneLabel || "입장하기"}
              {doneLabel === "" && <span className="text-[17px]">→</span>}
            </button>

            <div className="mt-5 text-center text-[10px] text-[#aaa]">
              <span>이미 입장한 적 있나요? </span>

              <button
                type="button"
                onClick={() => {
                  setReEntryCode("");
                  setReEntryError("");
                  setIsReEntryOpen(true);
                }}
                className="cursor-pointer font-medium text-[#555] underline underline-offset-2"
              >
                재입장 코드 입력
              </button>
            </div>
          </div>
        </section>
      </div>

      {isReEntryOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4"
          onClick={(e) => {
            if (e.target === e.currentTarget && !isReEntering) {
              setIsReEntryOpen(false);
            }
          }}
        >
          <div className="w-full max-w-[420px] rounded-2xl bg-white p-8 shadow-xl">
            <h2 className="text-xl font-bold">재입장 코드 입력</h2>

            <p className="mt-2 text-sm text-gray-500">
              {/* ☆ 1회용 안내 */}
              발급받은 재입장 코드를 입력해 주세요. 한 번 쓴 코드는 새 코드로 바뀝니다.
            </p>

            <input
              autoFocus
              value={reEntryCode}
              onChange={(e) => {
                setReEntryCode(e.target.value);
                if (reEntryError) setReEntryError("");
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !isReEntering) {
                  void handleReEntry();
                }
              }}
              placeholder="재입장 코드"
              className={`mt-6 h-11 w-full rounded-lg border px-3 text-sm outline-none ${
                reEntryError
                  ? "border-red-500 focus:border-red-500"
                  : "border-gray-300 focus:border-black"
              }`}
            />

            {reEntryError && (
              <p className="mt-2 text-xs text-red-500">{reEntryError}</p>
            )}

            <div className="mt-5 flex gap-3">
              <button
                type="button"
                onClick={() => setIsReEntryOpen(false)}
                disabled={isReEntering}
                className="h-11 flex-1 rounded-lg border border-gray-300 text-sm disabled:opacity-50"
              >
                취소
              </button>

              <button
                type="button"
                onClick={() => void handleReEntry()}
                disabled={isReEntering}
                className="h-11 flex-1 rounded-lg bg-black text-sm text-white disabled:opacity-50"
              >
                {isReEntering ? "재입장 중..." : "재입장"}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ☆ 재입장 후 새 코드 안내 창 (밖을 눌러도 안 닫힌다: 꼭 저장하게) */}
      {newReEntryCode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 px-4">
          <div className="w-full max-w-[420px] rounded-2xl bg-white p-8 text-center shadow-xl">
            <h2 className="text-xl font-bold">재입장 코드가 새로 발급됐어요</h2>
            <p className="mt-2 text-sm text-gray-500">
              방금 쓴 코드는 더 이상 쓸 수 없어요. 아래 새 코드를 꼭 저장해 주세요.
            </p>

            <div className="mt-5 break-all rounded-xl bg-black px-4 py-4 text-lg font-bold tracking-wide text-white">
              {newReEntryCode}
            </div>

            <button
              type="button"
              onClick={() => void copyNewCode()}
              className="mt-2 h-10 w-full rounded-lg border border-gray-300 text-sm"
            >
              {newCodeCopied ? "복사됨" : "코드 복사"}
            </button>

            <p className="mt-3 text-[11px] text-gray-400">
              설정 화면에서도 언제든 최신 코드를 다시 볼 수 있어요
            </p>

            <button
              type="button"
              onClick={() => window.location.replace("/today")}
              className="mt-5 h-11 w-full rounded-lg bg-black text-sm font-bold text-white"
            >
              저장했어요, 시작하기
            </button>
          </div>
        </div>
      )}

      {/* 입장·재입장 결과 토스트 */}
      {toast && (
        <Toast
          key={toast.id}
          message={toast.message}
          type={toast.type}
          onClose={closeToast}
        />
      )}
    </div>
  );
};

export default InvitePage;