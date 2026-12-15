import { useCallback, useState } from "react";
// ☆ 기기 수 불러오기 · 로그아웃 보내기
import { useMutation, useQuery } from "@tanstack/react-query";
import Toast from "../common/Toast";
// 공통 확인 창
import ConfirmModal from "../common/ConfirmModal";
// 서버 연동
import { useIssueReEntryCode, useMyReEntryCode } from "../../hooks/useReEntry";
import { useMyProfile } from "../../hooks/useMembers";
import { getErrorMessage } from "../../apis/client";
// ☆ 기기 수 · 로그아웃 API
import { getMyDeviceCount, logoutThisDevice } from "../../apis/auth";
// ☆ 이 기기에 저장된 로그인 정보(토큰)
import { tokenStorage } from "../../apis/tokenStorage";
// ☆ 토큰·회원 번호 등 이 기기에 저장된 로그인 정보를 한 번에 지우기
import { clearSession } from "../../api/session";
// 경고 아이콘 (이모지 대신)
import alertIcon from "../../assets/icons/alert.svg";

type ToastState = { id: number; message: string; type: "success" | "info" };

// 코드를 가릴 때는 길이와 상관없이 항상 이 모양으로 (코드가 몇 글자인지도 안 드러나게)
const MASKED_CODE = "●●●● ●●●● ●●●●";

export default function ReentryCodeCard() {
  // 서버에서 내 재입장 코드 불러오기
  const codeQuery = useMyReEntryCode();
  // 재발급에 필요한 내 회원 번호 (프로필 카드가 불러온 걸 창고에서 같이 쓴다)
  const profileQuery = useMyProfile();
  const issueMutation = useIssueReEntryCode();

  // ☆ 내 계정에 연결된 기기 수
  const deviceQuery = useQuery({
    queryKey: ["auth", "devices", "count"],
    queryFn: getMyDeviceCount,
  });

  // ☆ 이 기기 로그아웃
  const logoutMutation = useMutation({ mutationFn: logoutThisDevice });

  // 코드를 보여줄지 (기본은 가림)
  const [isVisible, setIsVisible] = useState(false);
  const [copied, setCopied] = useState(false);
  // 재발급 확인 창이 열려 있는지
  const [isConfirmOpen, setIsConfirmOpen] = useState(false);
  // ☆ 로그아웃 확인 창이 열려 있는지 / "코드 저장했어요"에 체크했는지
  const [isLogoutOpen, setIsLogoutOpen] = useState(false);
  const [savedCode, setSavedCode] = useState(false);
  const [toast, setToast] = useState<ToastState | null>(null);

  const showToast = (message: string, type: "success" | "info" = "success") => {
    setToast((prev) => ({ id: (prev?.id ?? 0) + 1, message, type }));
  };
  const closeToast = useCallback(() => setToast(null), []);
  // 확인 창 닫기 (ConfirmModal이 Esc 감지에 쓰니까 매번 새로 만들지 않게 기억해 둔다)
  const closeConfirm = useCallback(() => setIsConfirmOpen(false), []);

  const code = codeQuery.data?.code;
  const myId = profileQuery.data?.memberId;

  // ☆ 기기 수 (못 불러왔으면 null)
  const deviceCount = deviceQuery.data?.count ?? null;
  // ☆ 마지막 기기면 로그아웃 불가 (서버도 409로 막지만 버튼부터 잠근다)
  const isLastDevice = deviceCount !== null && deviceCount <= 1;

  // 복사 (가려져 있어도 진짜 코드가 복사된다)
  const handleCopy = async () => {
    if (!code) return;
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      showToast("복사하지 못했습니다. 코드를 직접 선택해서 복사해 주세요", "info");
    }
  };

  // 확인 창에서 "재발급"을 눌렀을 때 실제로 서버에 보낸다
  const handleConfirmReissue = () => {
    setIsConfirmOpen(false);
    if (myId === undefined) return;
    issueMutation.mutate(myId, {
      onSuccess: () => {
        // ☆ 모든 기기가 로그아웃되니 새 코드를 꼭 저장하라고 안내
        showToast("새 재입장 코드를 발급했습니다. 모든 기기가 로그아웃되니 새 코드를 꼭 저장해 주세요");
        setIsVisible(true);
      },
      // 부장이 아니면 403 → "권한이 없습니다"
      onError: (error) => showToast(getErrorMessage(error), "info"),
    });
  };

  // ☆ 로그아웃 창 열기 (열 때마다 체크는 비운다)
  const openLogout = () => {
    setSavedCode(false);
    setIsLogoutOpen(true);
  };

  // ☆ 진짜 로그아웃: 서버에서 이 기기를 지우고 → 브라우저 토큰도 지우고 → 첫 화면으로
  const handleLogout = () => {
    const refreshToken = tokenStorage.getRefresh();
    if (!refreshToken) {
      // 이미 토큰이 없으면 서버에 보낼 게 없으니 브라우저만 정리
      clearSession();
      window.location.replace("/invite");
      return;
    }
    logoutMutation.mutate(refreshToken, {
      onSuccess: () => {
        clearSession();
        window.location.replace("/invite");
      },
      // 마지막 기기면 409 "마지막 기기는 로그아웃할 수 없습니다." → 그대로 안내
      onError: (error) => {
        setIsLogoutOpen(false);
        showToast(getErrorMessage(error), "info");
      },
    });
  };

  // 코드 상자 안에 들어갈 글자
  const codeText = codeQuery.isPending
    ? "불러오는 중..."
    : codeQuery.isError
      ? "코드를 불러오지 못했습니다"
      : code
        ? isVisible
          ? code
          : MASKED_CODE
        : "발급된 코드가 없습니다";

  // ☆ 기기 수 문구
  const deviceText = deviceQuery.isPending
    ? "기기 수를 불러오는 중..."
    : deviceQuery.isError
      ? "기기 수를 불러오지 못했습니다"
      : `${deviceCount}개의 기기가 연결되어 있습니다`;

  return (
    <section id="device" className="rounded-lg bg-white p-6">
      <h2 className="font-bold">기기 · 재입장 코드</h2>
      <p className="mt-1 text-xs text-neutral-400">로그인이 없으므로 기기를 바꾸면 이 코드로 본인임을 증명합니다</p>

      {/* 경고 박스 */}
      <div className="mt-4 flex gap-2 rounded border-l-4 border-amber-400 bg-amber-50 px-4 py-3">
        <img src={alertIcon} alt="" className="mt-0.5 h-4 w-4 shrink-0" />
        <div>
          <p className="text-sm font-semibold text-amber-700">이 코드를 잃어버리면 부장에게 재발급을 요청해야 합니다</p>
          <p className="mt-1 text-xs text-neutral-600">
            코드가 없으면 같은 사람이 계정을 중복으로 만들게 됩니다. 메모장이나 비밀번호 관리자에 저장해두세요.
            {/* ☆ 1회용 안내 */} 재입장 코드는 한 번 쓰면 새 코드로 바뀝니다.
          </p>
        </div>
      </div>

      {/* 검은 코드 상자 */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg bg-black px-6 py-5">
        <span className="min-w-0 break-all text-2xl font-bold tracking-wide text-white">{codeText}</span>
        <div className="flex shrink-0 gap-2">
          <button
            onClick={() => setIsVisible(!isVisible)}
            disabled={!code}
            className="rounded bg-neutral-800 px-3 py-1.5 text-xs text-white disabled:opacity-40"
          >
            {isVisible ? "가리기" : "보기"}
          </button>
          <button
            onClick={handleCopy}
            disabled={!code}
            className="rounded bg-neutral-800 px-3 py-1.5 text-xs text-white disabled:opacity-40"
          >
            {copied ? "복사됨" : "복사"}
          </button>
          <button
            // 바로 보내지 않고 확인 창만 연다
            onClick={() => setIsConfirmOpen(true)}
            disabled={myId === undefined || issueMutation.isPending}
            className="rounded bg-neutral-800 px-3 py-1.5 text-xs text-white disabled:opacity-40"
          >
            {issueMutation.isPending ? "발급 중..." : "재발급"}
          </button>
        </div>
      </div>

      {/* ☆ 접속 기기 수 + 이 기기 로그아웃 (기기 목록은 서버가 주지 않아서 개수만) */}
      <p className="mt-6 text-xs text-neutral-500">이 코드로 접속 중인 기기</p>
      <div className="mt-2 flex flex-wrap items-center justify-between gap-3 rounded bg-neutral-50 px-4 py-3">
        <div>
          <p className="text-sm font-medium">{deviceText}</p>
          {isLastDevice && (
            <p className="mt-0.5 text-[11px] text-neutral-400">마지막 기기는 로그아웃할 수 없어요</p>
          )}
        </div>
        <button
          type="button"
          onClick={openLogout}
          // 기기 수를 모르거나 마지막 기기면 잠근다
          disabled={deviceCount === null || isLastDevice || logoutMutation.isPending}
          className="shrink-0 rounded border px-3 py-1.5 text-xs disabled:opacity-40"
        >
          {logoutMutation.isPending ? "로그아웃 중..." : "이 기기 로그아웃"}
        </button>
      </div>

      {/* 재발급 확인 창 (☆ 모든 기기 로그아웃 경고) */}
      {isConfirmOpen && (
        <ConfirmModal
          title="재입장 코드를 재발급할까요?"
          message="재발급하면 본인도 모든 기기에서 로그아웃됩니다. 새 코드를 꼭 저장해 주세요."
          confirmLabel="재발급"
          danger
          onConfirm={handleConfirmReissue}
          onCancel={closeConfirm}
        />
      )}

      {/* ☆ 로그아웃 확인 창: 재입장 코드를 보여주고 저장했는지 확인 */}
      {isLogoutOpen && (
        <div
          onClick={() => setIsLogoutOpen(false)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
        >
          <div onClick={(e) => e.stopPropagation()} className="w-full max-w-[420px] rounded-xl bg-white p-6">
            <h3 className="text-lg font-bold">이 기기에서 로그아웃할까요?</h3>
            <p className="mt-1 text-xs text-neutral-500">
              다시 들어오려면 아래 재입장 코드가 필요합니다. 꼭 저장해 두세요.
            </p>

            {/* 진짜 코드를 그대로 보여준다 */}
            <div className="mt-4 rounded-lg bg-black px-4 py-3 text-center text-lg font-bold tracking-wide text-white break-all">
              {code ?? "코드를 불러오지 못했습니다"}
            </div>
            <button
              type="button"
              onClick={handleCopy}
              disabled={!code}
              className="mt-2 w-full rounded border py-2 text-xs disabled:opacity-40"
            >
              {copied ? "복사됨" : "코드 복사"}
            </button>

            {/* 저장했다고 체크해야 로그아웃 버튼이 켜진다 */}
            <label className="mt-4 flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={savedCode}
                onChange={() => setSavedCode(!savedCode)}
                className="h-4 w-4 accent-black"
              />
              재입장 코드를 저장했어요
            </label>

            <div className="mt-5 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsLogoutOpen(false)}
                className="rounded border px-4 py-2 text-sm"
              >
                취소
              </button>
              <button
                type="button"
                onClick={handleLogout}
                disabled={!savedCode || logoutMutation.isPending}
                className="rounded bg-red-600 px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
              >
                {logoutMutation.isPending ? "로그아웃 중..." : "로그아웃"}
              </button>
            </div>
          </div>
        </div>
      )}

      {toast && <Toast key={toast.id} message={toast.message} type={toast.type} onClose={closeToast} />}
    </section>
  );
}