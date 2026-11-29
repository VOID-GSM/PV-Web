import { useEffect, useState } from "react";
// ☆ 가져오기가 끝나면 다른 화면(정리글·업무일지·면접) 목록을 새로 불러오려고
import { useQueryClient } from "@tanstack/react-query";
import Dropdown from "../common/Dropdown";
// 진짜 내 이름·기수·번호 (작성자)
import { useMyName } from "../../hooks/useMyName";
// ☆ 진짜 활동 목록
import { getActivities, type ActivitySummary } from "../../api/activityApi";
// ☆ 노션 가져오기 서버 API
import {
  confirmImport,
  uploadImport,
  waitForImportReady,
  type ImportConfirmItem,
  type ImportDocumentType,
} from "../../apis/imports";
import { getErrorMessage } from "../../apis/client";

// 고를 수 있는 유형 3가지 (☆ serverType: 서버에 보낼 값)
const IMPORT_TYPES: { value: string; label: string; description: string; serverType: ImportDocumentType }[] = [
  { value: "post", label: "정리글", description: "활동·회차와 연결됩니다", serverType: "POST" },
  { value: "interview", label: "면접 답변", description: "질문에 매칭됩니다", serverType: "INTERVIEW" },
  { value: "worklog", label: "업무일지", description: "공개/비공개를 고를 수 있습니다", serverType: "WORKLOG" },
];

// 위쪽 단계 표시 글자
const STEPS = ["파일 선택", "유형·작성자 지정", "미리보기 후 가져오기"];

const DATE_OPTIONS = ["파일의 날짜 사용", "오늘 날짜로"];

// 파일 하나의 모양
type ImportFile = {
  // ☆ 진짜 파일 (서버에 올릴 때 필요)
  file: File;
  name: string;
  size: string;
  // 파일이 마지막으로 수정된 시각 (밀리초)
  lastModified: number;
};

// 밀리초 숫자를 "2026-10-13" 모양으로 바꾸는 함수
const formatDate = (ms: number) => new Date(ms).toLocaleDateString("sv-SE");

type NotionImportModalProps = {
  onClose: () => void;
};

export default function NotionImportModal({ onClose }: NotionImportModalProps) {
  const queryClient = useQueryClient();

  // 작성자 선택지: "전민서 (10기)" 모양. 아직 못 불러왔으면 빈 목록
  // ☆ myId: 서버에 보낼 작성자 번호
  const { myName, myGeneration, myId } = useMyName();
  const authorOptions = myName ? [`${myName} (${myGeneration})`] : [];

  // ☆ 진짜 활동 목록 (처음 한 번 불러온다)
  const [activities, setActivities] = useState<ActivitySummary[]>([]);
  useEffect(() => {
    let cancelled = false;
    getActivities()
      .then((list) => {
        if (!cancelled) setActivities(list ?? []);
      })
      .catch((error: unknown) => console.error("활동 목록 조회 실패:", error));
    return () => {
      cancelled = true;
    };
  }, []);

  const [files, setFiles] = useState<ImportFile[]>([]);
  const [importType, setImportType] = useState("");
  const [author, setAuthor] = useState("");
  const [activity, setActivity] = useState("");
  const [dateOption, setDateOption] = useState("");
  // "오늘 날짜로"를 고른 순간의 날짜를 저장해 둔다
  const [todayDate, setTodayDate] = useState("");
  // ☆ 업무일지로 가져올 때 공개 여부
  const [isPublic, setIsPublic] = useState(false);
  // ☆ 가져오는 중인지 / 진행 안내 / 결과 안내
  const [isImporting, setIsImporting] = useState(false);
  const [progress, setProgress] = useState("");
  const [result, setResult] = useState<{ ok: boolean; message: string } | null>(null);

  const selectedType = IMPORT_TYPES.find((type) => type.value === importType);
  // ☆ 활동은 정리글일 때만 필요
  const needsActivity = importType === "post";
  const selectedActivity = activities.find((a) => a.name === activity);

  // 아직 안 고른 필수 항목들의 이름
  const missingFields = [
    files.length === 0 ? "파일" : "",
    importType === "" ? "유형" : "",
    author === "" ? "작성자" : "",
    needsActivity && activity === "" ? "활동" : "",
    dateOption === "" ? "날짜" : "",
  ].filter(Boolean);

  // 빠진 항목이 없어야 가져오기 가능 (☆ 가져오는 중이면 막기)
  const canImport = missingFields.length === 0 && !isImporting;

  // 단계: 파일 없음 → 0, 빠진 게 있음 → 1, 다 채움 → 2
  const currentStep = files.length === 0 ? 0 : missingFields.length === 0 ? 2 : 1;

  // 미리보기 줄: 실제로 고른 파일로 만든다
  const previewRows = files.map((file) => ({
    title: file.name.replace(/\.(md|zip)$/, ""),
    activity: needsActivity ? activity || "-" : "-",
    date:
      dateOption === "파일의 날짜 사용"
        ? formatDate(file.lastModified)
        : dateOption === "오늘 날짜로"
          ? todayDate
          : "-",
  }));

  // 날짜 드롭다운에서 골랐을 때 (이벤트 처리 함수라 Date.now()를 써도 괜찮다)
  const handleDateOptionChange = (value: string) => {
    setDateOption(value);
    if (value === "오늘 날짜로") {
      setTodayDate(formatDate(Date.now()));
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = Array.from(e.target.files ?? []);
    const newFiles = selected.map((file) => ({
      file,
      name: file.name,
      size: `${Math.round(file.size / 1024)}KB`,
      lastModified: file.lastModified,
    }));
    setFiles([...files, ...newFiles]);
    setResult(null);
    // 같은 파일을 다시 골라도 동작하도록 입력칸을 비운다
    e.target.value = "";
  };

  const removeFile = (index: number) => {
    setFiles(files.filter((_, i) => i !== index));
  };

  // ☆ 진짜 가져오기: 파일마다 ① 올리기 → ② 쪼개질 때까지 기다리기 → ③ 저장
  const handleImport = async () => {
    if (!selectedType || myId === null) return;
    if (needsActivity && !selectedActivity) return;

    setIsImporting(true);
    setResult(null);

    // 유형별로 몇 개 저장됐는지 모은다
    const total = { post: 0, worklog: 0, interview: 0, skipped: 0, unmatched: 0 };
    // 실패한 파일 이름과 이유
    const failed: string[] = [];

    for (let i = 0; i < files.length; i++) {
      const item = files[i];
      try {
        setProgress(`${i + 1}/${files.length} · ${item.name} 올리는 중...`);
        const uploaded = await uploadImport(item.file);

        setProgress(`${i + 1}/${files.length} · ${item.name} 읽는 중...`);
        const ready = await waitForImportReady(uploaded.importId);

        // 날짜: 파일 날짜 or 지금
        const createdAt =
          dateOption === "파일의 날짜 사용"
            ? new Date(item.lastModified).toISOString()
            : new Date().toISOString();

        // 서버가 쪼갠 글마다 유형·작성자·활동·날짜·공개 범위를 정한다
        const documents: ImportConfirmItem[] = ready.documents.map((doc) => ({
          documentId: doc.documentId,
          type: selectedType.serverType,
          authorId: myId,
          activityId: needsActivity ? selectedActivity?.id : undefined,
          createdAt,
          // 업무일지만 공개/비공개를 고른다 (나머지는 팀 전체 공개)
          visibility: importType === "worklog" ? (isPublic ? "PUBLIC" : "PRIVATE") : "PUBLIC",
        }));

        setProgress(`${i + 1}/${files.length} · ${item.name} 저장하는 중...`);
        const saved = await confirmImport(uploaded.importId, documents);
        total.post += saved.postCount;
        total.worklog += saved.worklogCount;
        total.interview += saved.interviewCount;
        total.skipped += saved.skippedCount;
        total.unmatched += saved.unmatchedCount;
      } catch (error) {
        console.error("노션 가져오기 실패:", item.name, error);
        failed.push(`${item.name} (${getErrorMessage(error)})`);
      }
    }

    // 결과 안내 만들기
    const savedParts = [
      total.post > 0 ? `정리글 ${total.post}개` : "",
      total.worklog > 0 ? `업무일지 ${total.worklog}개` : "",
      total.interview > 0 ? `면접 답변 ${total.interview}개` : "",
    ].filter(Boolean);
    const extraParts = [
      total.skipped > 0 ? `건너뜀 ${total.skipped}개` : "",
      total.unmatched > 0 ? `질문을 못 찾은 답변 ${total.unmatched}개` : "",
    ].filter(Boolean);

    const message = [
      savedParts.length > 0 ? `${savedParts.join(" · ")}를 가져왔습니다.` : "가져온 글이 없습니다.",
      extraParts.length > 0 ? `(${extraParts.join(", ")})` : "",
      failed.length > 0 ? `실패: ${failed.join(" / ")}` : "",
    ]
      .filter(Boolean)
      .join(" ");

    setResult({ ok: failed.length === 0 && savedParts.length > 0, message });
    setProgress("");
    setIsImporting(false);

    // 성공한 게 있으면 고른 파일을 비우고, 다른 화면 목록을 새로 불러오게 한다
    if (savedParts.length > 0) {
      setFiles([]);
      queryClient.invalidateQueries();
    }
  };

  return (
    <div
      onClick={isImporting ? undefined : onClose}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="scrollbar-hide max-h-[90vh] w-full max-w-[640px] overflow-y-auto rounded-xl bg-white"
      >
        {/* ===== 머리 ===== */}
        <div className="flex items-start justify-between border-b px-6 py-5">
          <div>
            <h2 className="text-lg font-bold">노션에서 가져오기</h2>
            <p className="mt-1 text-xs text-neutral-400">
              노션에서 내보낸 마크다운 파일을 정리글·면접 답변·업무일지로 옮깁니다
            </p>
          </div>
          <button type="button" onClick={onClose} disabled={isImporting} className="text-xl text-neutral-400 disabled:opacity-40">
            ×
          </button>
        </div>

        {/* ===== 몸통 ===== */}
        <div className="flex flex-col gap-5 px-6 py-5">
          {/* 1. 단계 표시 */}
          <div className="flex gap-2">
            {STEPS.map((step, index) => (
              <div
                key={step}
                className={`flex flex-1 items-center gap-2 rounded px-3 py-2 text-xs ${
                  index === currentStep ? "bg-neutral-100 font-semibold" : "text-neutral-400"
                }`}
              >
                <span
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[10px] ${
                    index <= currentStep ? "bg-black text-white" : "bg-neutral-200"
                  }`}
                >
                  {index + 1}
                </span>
                {step}
              </div>
            ))}
          </div>

          {/* 2. 파일 올리는 상자 */}
          <label className="flex cursor-pointer flex-col items-center gap-1 rounded-lg border-2 border-dashed border-neutral-200 py-8 hover:bg-neutral-50">
            <span className="text-sm">노션 내보내기(.md, .zip) 파일을 골라 주세요</span>
            <span className="text-xs text-neutral-400">
              Notion → 내보내기 → Markdown & CSV 로 받은 파일
            </span>
            <input
              type="file"
              multiple
              accept=".md,.zip"
              onChange={handleFileChange}
              disabled={isImporting}
              className="hidden"
            />
          </label>

          {/* 선택한 파일 목록 */}
          {files.length > 0 && (
            <div>
              <div className="flex items-center justify-between">
                <p className="text-xs font-medium">선택한 파일 {files.length}개</p>
                <button
                  type="button"
                  onClick={() => setFiles([])}
                  disabled={isImporting}
                  className="text-xs text-neutral-500 disabled:opacity-40"
                >
                  모두 지우기
                </button>
              </div>
              <ul className="mt-2 flex flex-col gap-1">
                {files.map((file, index) => (
                  <li
                    key={`${file.name}-${index}`}
                    className="flex items-center justify-between gap-3 rounded bg-neutral-50 px-3 py-2 text-sm"
                  >
                    <span className="min-w-0 truncate" title={file.name}>
                      {file.name}
                    </span>
                    <div className="flex shrink-0 items-center gap-3">
                      <span className="text-xs text-neutral-400">{file.size}</span>
                      <button
                        type="button"
                        onClick={() => removeFile(index)}
                        disabled={isImporting}
                        className="text-neutral-400 disabled:opacity-40"
                      >
                        ×
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* 3. 유형 선택 */}
          <div>
            <p className="text-xs font-medium">
              어떤 유형으로 가져올까요? <span className="text-red-500">*</span>
            </p>
            <div className="mt-2 grid grid-cols-1 gap-2 sm:grid-cols-3">
              {IMPORT_TYPES.map((type) => (
                <button
                  key={type.value}
                  type="button"
                  onClick={() => setImportType(type.value)}
                  className={`flex items-start gap-2 rounded-lg border px-3 py-3 text-left ${
                    importType === type.value ? "border-black" : "border-neutral-200"
                  }`}
                >
                  <span
                    className={`mt-0.5 h-4 w-4 shrink-0 rounded-full border-2 ${
                      importType === type.value ? "border-[5px] border-black" : "border-neutral-300"
                    }`}
                  />
                  <span>
                    <span className="block text-sm font-medium">{type.label}</span>
                    <span className="block text-[11px] text-neutral-400">{type.description}</span>
                  </span>
                </button>
              ))}
            </div>
          </div>

          {/* 4. 작성자 · 활동 · 날짜 */}
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
            <div>
              <p className="text-xs font-medium">
                작성자 <span className="text-red-500">*</span>
              </p>
              <div className="mt-1">
                <Dropdown options={authorOptions} value={author} onChange={setAuthor} />
              </div>
            </div>
            <div>
              <p className="text-xs font-medium">
                활동 {needsActivity && <span className="text-red-500">*</span>}
              </p>
              <div className="mt-1">
                {/* ☆ 정리글일 때만 고른다 (업무일지·면접 답변은 활동이 필요 없다) */}
                {needsActivity ? (
                  <Dropdown options={activities.map((a) => a.name)} value={activity} onChange={setActivity} />
                ) : (
                  <p className="rounded border border-dashed px-3 py-2 text-xs text-neutral-400">정리글만 필요해요</p>
                )}
              </div>
            </div>
            <div>
              <p className="text-xs font-medium">
                날짜 <span className="text-red-500">*</span>
              </p>
              <div className="mt-1">
                <Dropdown
                  options={DATE_OPTIONS}
                  value={dateOption}
                  onChange={handleDateOptionChange}
                />
              </div>
            </div>
          </div>

          {/* ☆ 업무일지면 공개 여부 */}
          {importType === "worklog" && (
            <div className="flex items-center justify-between gap-3 rounded bg-neutral-50 px-4 py-3">
              <div>
                <p className="text-sm font-medium">팀 전체에 공개</p>
                <p className="text-[11px] text-neutral-500">끄면 본인만 볼 수 있고 주간 리포트에서도 제외됩니다</p>
              </div>
              <button
                type="button"
                onClick={() => setIsPublic(!isPublic)}
                className={`relative h-6 w-11 shrink-0 rounded-full transition ${isPublic ? "bg-black" : "bg-neutral-200"}`}
              >
                <span
                  className={`absolute top-1 h-4 w-4 rounded-full bg-white transition-all ${isPublic ? "left-6" : "left-1"}`}
                />
              </button>
            </div>
          )}

          {/* 5. 미리보기 */}
          <div>
            <p className="text-xs font-medium">미리보기</p>
            {files.length === 0 ? (
              <p className="mt-2 rounded border border-dashed py-6 text-center text-xs text-neutral-400">
                파일을 선택하면 미리보기가 표시됩니다
              </p>
            ) : (
              <table className="mt-2 w-full table-fixed overflow-hidden rounded border text-sm">
                <thead className="bg-neutral-50 text-xs text-neutral-500">
                  <tr>
                    <th className="px-3 py-2 text-left font-normal">제목</th>
                    <th className="w-20 whitespace-nowrap px-3 py-2 text-left font-normal">유형</th>
                    <th className="w-36 whitespace-nowrap px-3 py-2 text-left font-normal">활동</th>
                    <th className="w-28 whitespace-nowrap px-3 py-2 text-left font-normal">날짜</th>
                  </tr>
                </thead>
                <tbody>
                  {previewRows.map((row, index) => (
                    <tr key={`${row.title}-${index}`} className="border-t">
                      <td className="truncate px-3 py-2" title={row.title}>
                        {row.title}
                      </td>
                      <td className="px-3 py-2">
                        <span className="whitespace-nowrap rounded bg-blue-50 px-2 py-0.5 text-xs text-blue-600">
                          {selectedType?.label ?? "-"}
                        </span>
                      </td>
                      <td className="truncate px-3 py-2 text-xs">{row.activity}</td>
                      <td className="whitespace-nowrap px-3 py-2 text-xs text-neutral-400">
                        {row.date}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
            {/* ☆ zip은 서버가 안의 글을 여러 개로 쪼개서 실제 개수가 더 많을 수 있다 */}
            {files.some((f) => f.name.endsWith(".zip")) && (
              <p className="mt-1 text-[11px] text-neutral-400">
                zip 파일은 안의 글이 여러 개로 나뉘어 저장될 수 있어요
              </p>
            )}
          </div>

          {/* 6. 안내 상자 */}
          <div className="rounded-lg border border-blue-100 bg-blue-50 px-4 py-3">
            {importType === "worklog" ? (
              <p className="text-sm font-semibold text-blue-700">
                업무일지는 위에서 공개/비공개를 고를 수 있습니다
              </p>
            ) : (
              <>
                <p className="text-sm font-semibold text-blue-700">
                  가져온 글도 팀 전체에 공개됩니다
                </p>
                <p className="mt-1 text-xs text-neutral-600">
                  정리글은 비공개 옵션이 없습니다. 업무일지로 가져오면 공개/비공개를 고를 수 있어요.
                </p>
              </>
            )}
          </div>

          {/* ☆ 진행 중 안내 */}
          {progress && (
            <p className="rounded-lg bg-neutral-100 px-4 py-3 text-sm text-neutral-700">{progress}</p>
          )}

          {/* ☆ 결과 안내 (성공: 초록 / 일부 실패: 주황) */}
          {result && (
            <p
              className={`rounded-lg px-4 py-3 text-sm font-semibold ${
                result.ok ? "bg-green-50 text-green-700" : "bg-amber-50 text-amber-700"
              }`}
            >
              {result.message}
            </p>
          )}
        </div>

        {/* ===== 바닥 ===== */}
        <div className="flex items-center justify-between gap-3 border-t px-6 py-4">
          {missingFields.length === 0 ? (
            <p className="text-xs text-neutral-400">
              가져온 뒤에도 각 글에서 활동·회차를 다시 바꿀 수 있습니다
            </p>
          ) : (
            <p className="text-xs text-red-500">{missingFields.join(", ")}을(를) 선택해 주세요</p>
          )}
          <div className="flex shrink-0 gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isImporting}
              className="rounded border px-4 py-2 text-sm disabled:opacity-40"
            >
              {result?.ok ? "닫기" : "취소"}
            </button>
            <button
              type="button"
              onClick={() => void handleImport()}
              disabled={!canImport}
              className="rounded bg-black px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
            >
              {isImporting ? "가져오는 중..." : `${files.length}개 파일 가져오기`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}