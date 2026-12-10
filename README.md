# PV(Project Void) - Web

![React](https://img.shields.io/badge/React-19-61DAFB?logo=react&logoColor=black)
![TypeScript](https://img.shields.io/badge/TypeScript-6.0-3178C6?logo=typescript&logoColor=white)
![Vite](https://img.shields.io/badge/Vite-8-646CFF?logo=vite&logoColor=white)
![Tailwind CSS](https://img.shields.io/badge/Tailwind_CSS-4-06B6D4?logo=tailwindcss&logoColor=white)
![TanStack Query](https://img.shields.io/badge/TanStack_Query-5-FF4154?logo=reactquery&logoColor=white)
![React Router](https://img.shields.io/badge/React_Router-7-CA4245?logo=reactrouter&logoColor=white)
![Axios](https://img.shields.io/badge/Axios-1-5A29E4?logo=axios&logoColor=white)
![AWS](https://img.shields.io/badge/AWS-S3_·_CloudFront-FF9900?logo=amazonwebservices&logoColor=white)
[![CI](https://img.shields.io/github/actions/workflow/status/VOID-GSM/PV-Web/ci.yml?branch=main&label=CI&logo=github)](https://github.com/VOID-GSM/PV-Web/actions/workflows/ci.yml)

동아리 VOID의 팀관리 서비스 **PV**의 웹 프론트엔드입니다!  
활동 모집부터 출석, 공지, 일정, 회고까지 동아리 운영에 필요한 화면을 제공합니다.

> 백엔드 서버는 [PV-Server](https://github.com/VOID-GSM/PV-Server)에서 확인할 수 있어요.

## 주요 기능

- **오늘 할 일** — 홈 대시보드, 오늘 일정 · 마감 · 공지 한눈에 보기
- **활동** — 스터디 · 프로젝트 개설과 모집, 반복 일정, 출석 · 불참 사유, 주제 투표, 활동 게시글
- **통합 캘린더** — 개인 · 보드 · 활동 일정을 한 캘린더에서 확인하고 담당자 지정
- **과제 · 역량맵** — 과제 출제와 제출, 제출물 리뷰, 리마인드, 기술 스택 역량맵
- **기록** — 정리글 아카이브(마크다운 에디터), 업무일지, KPT 회고, 주간 리포트
- **면접 질문 뱅크** — 질문 그룹 관리, 답변 작성, 모의 면접과 연습 기록
- **팀원 관리** — 초대 링크 발급, 가입 요청 승인, 기수 · 역할 관리 (관리자)
- **설정** — 프로필 이미지, 알림 · 디스코드 연동, 노션 가져오기, 재입장 코드
- **인증** — 초대 링크 가입, 토큰 자동 재발급, 재입장 코드로 다른 기기에서 다시 로그인

## 시작하기

Node.js 22 이상을 권장합니다.

```bash
npm install
npm run dev       # 개발 서버 (http://localhost:5173)
npm run build     # 타입 체크 + 프로덕션 빌드 (dist/)
npm run lint      # ESLint
npm run preview   # 빌드 결과 미리보기
```

### 환경 변수

| 이름 | 설명 | 기본값 |
| --- | --- | --- |
| `VITE_API_BASE_URL` | API 요청 기본 경로 | `/api` |

`.env.development`, `.env.production` 둘 다 `/api`를 사용합니다.  
개발 서버에서는 `vite.config.ts`의 프록시가 `/api` 요청을 배포된 서버(CloudFront)로 넘겨주기 때문에, 로컬에서 백엔드를 띄우지 않아도 바로 개발할 수 있어요.

## 배포

`main` · `develop` 브랜치에 push되면 GitHub Actions가 자동으로 배포합니다.

1. `npm ci && npm run build`
2. OIDC로 AWS 권한 획득
3. `dist/`를 S3에 업로드 (`assets/`는 1년 캐시, 나머지는 `no-cache`)
4. CloudFront 캐시 무효화
5. 결과를 디스코드로 알림

## 프로젝트 구조

```
PV-Web
├── .github
│   ├── workflows
│   │   ├── ci.yml                 # PR · push 시 lint/빌드 + 디스코드 알림
│   │   └── deploy.yml             # S3 업로드 → CloudFront 무효화
│   └── PULL_REQUEST_TEMPLATE.md
├── public                         # favicon 등 정적 파일
├── src
│   ├── main.tsx                   # 진입점 · React Query 설정
│   ├── App.tsx                    # 라우팅 · 로그인 상태 확인
│   ├── pages
│   │   ├── MainPage.tsx           # 오늘 할 일 (홈)
│   │   ├── CalendarPage.tsx       # 통합 캘린더
│   │   ├── ActivityDetailPage.tsx # 활동 상세 · 출석 · 주제 투표
│   │   ├── ArchivePage.tsx        # 정리글 아카이브
│   │   ├── ArticleEditorPage.tsx  # 정리글 작성
│   │   ├── AssignmentPage.tsx     # 과제 · 역량맵
│   │   ├── WorklogPage.tsx        # 업무일지
│   │   ├── RetrospectivePage.tsx  # 회고 (KPT)
│   │   ├── WeeklyReportPage.tsx   # 주간 리포트
│   │   ├── QuestionBankPage.tsx   # 면접 질문 뱅크
│   │   ├── AdminDashboardPage.tsx # 팀원 관리
│   │   ├── SettingsPage.tsx       # 내 프로필 · 설정
│   │   ├── InvitePage.tsx         # 초대 링크 가입
│   │   ├── ReEntryPage.tsx        # 재입장 코드 로그인
│   │   └── PendingPage.tsx        # 가입 승인 대기
│   ├── components
│   │   ├── layout                 # Header · Sidebar
│   │   ├── common                 # Avatar · Modal · Dropdown · Toast · Markdown 미리보기
│   │   ├── modals                 # 활동 · 공지 · 정리글 생성, 불참 사유 모달
│   │   ├── activity               # 활동 전환
│   │   ├── calendar               # 캘린더 그리드 · 일정 추가/상세
│   │   ├── assignment             # 과제 생성 · 제출 · 리뷰 · 역량맵
│   │   ├── worklog                # 업무일지 작성 · 필터 · 보드 진행률
│   │   ├── retrospective          # KPT 작성 · 종료된 보드 · 회고 아카이브
│   │   ├── questionBank           # 질문 목록 · 답변 · 모의 면접
│   │   ├── admin                  # 팀원 테이블 · 기수 · 초대 링크 · 가입 요청
│   │   ├── settings               # 프로필 · 알림 · 디스코드 · 노션 가져오기 · 재입장 코드
│   │   ├── invite                 # 가입 폼 선택 칩
│   │   └── icons
│   ├── api                        # 도메인별 API 함수 (활동 · 출석 · 공지 · 캘린더 등)
│   ├── apis                       # axios 인스턴스 · 토큰 저장 · 팀원/과제/면접 API
│   ├── hooks                      # React Query 커스텀 훅
│   ├── types                      # 공통 타입
│   ├── constants                  # 도메인별 상수
│   ├── utils                      # 활동 일정 계산 등 유틸
│   └── assets                     # 아이콘 · 이미지
├── .env.development
├── .env.production
├── vite.config.ts                 # React · Tailwind 플러그인, /api 프록시
└── package.json
```
