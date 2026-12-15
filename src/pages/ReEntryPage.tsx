// useRef: 값을 기억해 두는 상자 (바뀌어도 화면을 다시 그리지 않는다)
import { useEffect, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { api, getErrorMessage } from "../apis/client";
// 토큰 저장은 키 이름을 직접 쓰지 않고 tokenStorage로
import { tokenStorage } from "../apis/tokenStorage";

// 재입장 응답 모양 (POST /auth/re-entry/{code})
interface ReEntryResponse {
  memberId: number;
  // 가입 완료 / 부장 승인 대기
  status: "JOINED" | "PENDING";
  accessToken: string;
  refreshToken: string;
  // ☆ 재입장 코드는 1회용이라 쓰자마자 새 코드가 발급된다 (백엔드 반영 전에는 없을 수 있다)
  reEntryCode?: string;
}

const MEMBER_ID_KEY = "pvweb:memberId";
// 입장할 때 기기에 저장해 둔 프로필 (사이드바가 서버 정보 전에 잠깐 보여준다)
const INVITE_PROFILE_KEY = "pvweb:invite-profile:v1";

// 화면 상태: 처리 중 / 승인 대기 / ☆ 새 코드 안내 / 실패
type ReEntryState =
  | { kind: "loading" }
  | { kind: "pending" }
  | { kind: "newCode"; newCode: string }
  | { kind: "error"; message: string };

export default function ReEntryPage() {
  // 주소의 :code 부분 (예: /re-entry/2d6252... → "2d6252...")
  const { code } = useParams();
  const navigate = useNavigate();

  // 처음 상태: 코드가 없으면 바로 "실패", 있으면 "처리 중"
  // (useEffect 안에서 바로 setState하면 ESLint 경고가 나서, 처음부터 정해 둔다)
  const [state, setState] = useState<ReEntryState>(() =>
    code
      ? { kind: "loading" }
      : { kind: "error", message: "재입장 코드가 없습니다." },
  );
  // ☆ 새 코드를 복사했는지 (버튼 글자 바꾸기용)
  const [copied, setCopied] = useState(false);

  // 개발 모드(StrictMode)에서 화면이 두 번 그려져도 요청은 한 번만 보내려고 기억해 둔다
  // (코드가 한 번만 쓰이는 방식이라 두 번째 요청은 실패한다)
  const requestedRef = useRef(false);

  useEffect(() => {
    // 코드가 없거나 이미 보냈으면 아무것도 안 한다
    if (!code || requestedRef.current) return;
    requestedRef.current = true;

    const reEnter = async () => {
      try {
        // encodeURIComponent: 코드에 특수문자가 있어도 주소가 깨지지 않게
        const { data } = await api.post<ReEntryResponse>(
          `/auth/re-entry/${encodeURIComponent(code)}`,
        );

        // 성공했을 때만 이 기기의 계정 정보를 새 계정으로 덮어쓴다
        // (실패하면 지금 쓰던 계정은 그대로 남는다)
        tokenStorage.set(data.accessToken, data.refreshToken);
        localStorage.setItem(MEMBER_ID_KEY, String(data.memberId));
        // 예전 계정의 저장 프로필을 지운다 (사이드바에 다른 사람 이름이 보이지 않게)
        localStorage.removeItem(INVITE_PROFILE_KEY);

        if (data.status === "PENDING") {
          // 아직 부장 승인 전이면 안내만 보여준다 (await 뒤라 경고 없음)
          setState({ kind: "pending" });
          return;
        }

        // ☆ 새 코드가 왔으면, 바로 넘어가지 않고 새 코드를 먼저 보여준다
        if (data.reEntryCode) {
          setState({ kind: "newCode", newCode: data.reEntryCode });
          return;
        }

        // 새 코드가 없으면(백엔드 반영 전) 예전처럼 바로 시작
        // window.location.replace: 페이지를 새로 열어서, 새 토큰으로 모든 정보를 처음부터 불러오게 한다
        window.location.replace("/today");
      } catch (error) {
        setState({ kind: "error", message: getErrorMessage(error) });
      }
    };

    void reEnter();
  }, [code]);

  // ☆ 새 코드 복사
  const handleCopy = async (newCode: string) => {
    try {
      await navigator.clipboard.writeText(newCode);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      // 복사가 막힌 브라우저면 화면의 코드를 직접 적으면 된다
      setCopied(false);
    }
  };

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#f7f7f8] p-6 font-pretendard">
      <div className="w-full max-w-sm rounded-2xl bg-white p-8 text-center shadow-sm">
        <p className="text-xl font-black tracking-wider">VOID</p>

        {state.kind === "loading" && (
          <>
            <p className="mt-6 text-sm font-semibold text-gray-800">
              재입장하는 중입니다...
            </p>
            <p className="mt-1 text-xs text-gray-400">잠시만 기다려 주세요</p>
          </>
        )}

        {state.kind === "pending" && (
          <>
            <p className="mt-6 text-sm font-semibold text-gray-800">
              부장 승인을 기다리고 있어요
            </p>
            <p className="mt-1 text-xs text-gray-400">
              승인되면 다시 이 링크로 들어와 주세요
            </p>
          </>
        )}

        {/* ☆ 새 재입장 코드 안내 */}
        {state.kind === "newCode" && (
          <>
            <p className="mt-6 text-sm font-semibold text-gray-800">
              재입장 코드가 새로 발급됐어요
            </p>
            <p className="mt-1 text-xs text-gray-500">
              방금 쓴 코드는 더 이상 쓸 수 없어요. 아래 새 코드를 꼭 저장해 주세요.
            </p>

            {/* 새 코드 */}
            <div className="mt-5 break-all rounded-xl bg-black px-4 py-4 text-lg font-bold tracking-wide text-white">
              {state.newCode}
            </div>

            <button
              type="button"
              onClick={() => void handleCopy(state.newCode)}
              className="mt-2 w-full rounded-xl border py-2.5 text-sm font-semibold text-gray-700 hover:bg-gray-50"
            >
              {copied ? "복사됨" : "코드 복사"}
            </button>

            <p className="mt-3 text-[11px] text-gray-400">
              설정 화면에서도 언제든 최신 코드를 다시 볼 수 있어요
            </p>

            <button
              type="button"
              // 새 토큰으로 모든 정보를 처음부터 불러오게 페이지를 새로 연다
              onClick={() => window.location.replace("/today")}
              className="mt-5 w-full rounded-xl bg-black py-3 text-sm font-bold text-white hover:bg-gray-800"
            >
              저장했어요, 시작하기
            </button>
          </>
        )}

        {state.kind === "error" && (
          <>
            <p className="mt-6 text-sm font-semibold text-red-500">
              재입장하지 못했습니다
            </p>
            <p className="mt-1 text-xs text-gray-500">{state.message}</p>
            <p className="mt-1 text-xs text-gray-400">
              {/* ☆ 1회용이라 예전 코드면 실패한다는 안내 */}
              이미 한 번 쓴 코드는 다시 쓸 수 없어요. 설정 화면의 최신 코드를 쓰거나 부장에게 새 링크를 요청해 주세요
            </p>
            <button
              type="button"
              onClick={() => navigate("/invite", { replace: true })}
              className="mt-6 w-full rounded-xl bg-black py-3 text-sm font-bold text-white hover:bg-gray-800"
            >
              입장 화면으로
            </button>
          </>
        )}
      </div>
    </div>
  );
}