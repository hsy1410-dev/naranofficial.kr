# 나란 홈페이지 운영 안내

개발자 변경 시에는 [개발자 인수인계](./HANDOVER.md)의 코드 구조·전달 항목·인수 검증 순서도 함께 확인하세요.

## 실행과 관리자 접속

Node.js 24 이상을 사용합니다.

```powershell
npm install
npm run dev
```

- 홈페이지: http://127.0.0.1:5173/
- 관리자: http://127.0.0.1:5173/admin
- 첫 개발 접속에서 관리자 비밀번호를 직접 정합니다. 이후에는 비밀번호만 입력합니다.
- 로그인 후에는 홈 롤링 사례 관리가 열립니다. 관리자 메뉴는 홈 롤링 사례·사기업체 관리·파워링크 URL·콘텐츠 관리·사이트 설정입니다.
- 기본 비밀번호는 없습니다. 평문 비밀번호를 브라우저나 소스 코드에 보관하지 않습니다.
- 개발용 비밀번호·접수·콘텐츠는 `.local/naran.json`에 저장됩니다. 테스트는 별도의 파일을 사용합니다.
- Firebase 설정이 없는 개발 환경에서의 접수는 **개발용 접수**로 표시됩니다. 실제 상담이나 외부 전송을 의미하지 않습니다.

## 구현 범위

SVG의 색상·서체·여백·화면 구성을 기준으로 기본 공개 경로 38개와 관리자 화면을 구현했습니다. 등록한 업체마다 상세 주소가 추가되며, 광고용 암호화 주소도 생성할 수 있습니다. SVG의 이미지 자리에는 참고 프로젝트의 변호사 사진과 상담 이미지를 사용했습니다.

| 공개 화면                                  | 경로                           |
| ------------------------------------------ | ------------------------------ |
| 메인                                       | `/`                            |
| 나란 소개                                  | `/about`                       |
| 변호사 3명 소개 및 개별 상세               | `/lawyers`, `/lawyers/:id`     |
| 피해 유형 6종 및 상세                      | `/practice`, `/practice/:id`   |
| 가상 사례 15종, 검색·분류·페이지 이동·상세 | `/cases`, `/cases/:id`         |
| 상담 준비 가이드 3종 및 상세               | `/guides`, `/guides/:id`       |
| 상담 신청 → 내용 확인 → 접수번호           | `/consultation`                |
| FAQ, 검색·펼치기                           | `/faq`                         |
| 오시는 길, 전화·지도·카카오톡 연결         | `/contact`                     |
| 개인정보 처리 안내                         | `/privacy`                     |
| 업체 정보 검색·목록·상세·전화 안내         | `/companies`, `/companies/:id` |
| 키워드별 광고 랜딩                         | `/p/:token`                    |

관리자 기능:

- 홈 롤링 사례 등록·수정·삭제, 자동 순환, 일시정지, 이미지 확대
- 사기업체 등록·수정·이미지 교체·삭제, 전체 검색·새로고침·30개 단위 페이지 이동
- 사기업체 공개·전화연결·검색차단 설정과 공개 목록·상세페이지 반영
- 키워드 암호화 파워링크 생성·복사·열기·목록 삭제, 유입 키워드 저장
- 업무 분야·사례·가이드·FAQ·변호사 콘텐츠 작성·수정·삭제·공개 전환
- JPG/PNG/WebP 업로드, 이미지 재인코딩. 롤링·업체 이미지는 원본 최대 10MB를 브라우저에서 최적화해 업로드합니다. 서버 출력 최대 폭 2,000px·높이 12,000px입니다.
- 메인 문구·주소·대표전화·카카오톡·사무소 정보 수정
- 비밀번호 로그인, 8시간 세션, 로그아웃·비밀번호 교체 시 세션 무효화

## 운영용 비밀번호 설정

```powershell
npm run admin:password
```

화면에 표시되지 않는 입력창에서 비밀번호를 두 번 입력하면 `.env.local`에 `ADMIN_PASSWORD_HASH`가 기록됩니다. 서버를 다시 시작하세요. 비밀번호를 변경할 때도 같은 명령을 사용합니다. 기존 로그인은 다음 요청부터 무효화됩니다.

배포 서버에는 `.env.local`의 `ADMIN_PASSWORD_HASH` 값을 **서버 환경변수**로 등록합니다. 실제 비밀번호나 서비스 계정 키를 저장소에 올리지 마세요. 공개 환경에서는 초기 비밀번호 생성 API가 차단됩니다.

## Firebase 연결

1. 사용할 Firebase 프로젝트에서 Firestore 데이터베이스를 생성합니다.
2. 서비스 계정을 발급하여 `FIREBASE_SERVICE_ACCOUNT_JSON`에 JSON 문자열을 등록합니다. 관리자 SDK만 데이터에 접근합니다. [공식 Admin SDK 안내](https://firebase.google.com/docs/admin/setup)
3. 이미지 업로드를 사용할 경우 Storage 버킷을 만들고 `FIREBASE_STORAGE_BUCKET`에 버킷 이름을 입력합니다.
4. 프로젝트를 명시해 규칙을 배포합니다.

```powershell
npx firebase-tools deploy --only firestore:rules,storage --project YOUR_PROJECT_ID
```

Firestore와 Storage 규칙은 브라우저 직접 접근을 차단합니다. 업로드된 공개 이미지는 서버가 발급한 다운로드 URL로 제공됩니다. 서비스 계정은 해당 Firestore·Storage 작업에 필요한 권한을 가져야 합니다.

사용 컬렉션: `consultationRequests`, `siteContent`, `siteSettings`, `rollingCases`, `companyCases`, `powerlinkLinks`, `privateSettings`, `adminSessions`, `rateLimits`, `auditLogs`. 롤링·업체·파워링크는 참고 프로젝트와 같은 컬렉션 이름과 필드를 사용하며, Firestore 문서 ID와 Timestamp도 읽습니다. 같은 Firebase 프로젝트를 연결하면 기존 해당 컬렉션의 데이터가 표시되므로 별도 테스트 프로젝트에서 먼저 확인하세요. 개발용 로컬 데이터는 운영 데이터로 자동 이관하지 않습니다.

## 참고 사이트 관리자 기능

기능별 대조표는 [관리자 기능 대조표](./ADMIN_FEATURE_PARITY.md)에 정리했습니다.

관리자 왼쪽 메뉴에서 `홈 롤링 사례`, `사기업체 관리`, `파워링크 URL`을 사용합니다. 업체의 노출 설정은 참고 사이트와 동일합니다.

- **공개**: 홈페이지 목록·내부 검색에 표시하고 상세페이지를 제공합니다.
- **전화연결**: 내부 목록·검색에서 숨기며 상세 주소에는 전화 안내를 표시합니다.
- **검색차단**: 내부 목록·검색에서만 숨깁니다. 상세 주소로 접속하면 기존 상세페이지가 표시됩니다. 외부 검색 차단을 의미하지 않으며 사이트맵에도 포함됩니다.

삭제·이미지 교체 시 다른 콘텐츠가 쓰고 있지 않은 이 사이트의 업로드 이미지를 정리합니다. 참고 프로젝트의 같은 Storage 버킷에 있는 `rollingCases/`, `companyCases/` 이미지도 지원합니다. 외부 사이트 이미지는 삭제하지 않습니다.

## 파워링크 설정

로컬 개발에서는 암호화 키가 처음 URL 생성 시 자동 저장됩니다. 운영 서버에는 다음 환경변수를 등록합니다.

| 변수                    | 설정                                                  |
| ----------------------- | ----------------------------------------------------- |
| `POWERLINK_URL_SECRET`  | 최소 32자 이상의 무작위 비밀값. 운영에서는 필수       |
| `POWERLINK_BASE_URL`    | 선택 사항. 비워두면 `SITE_URL` 사용                   |
| `POWERLINK_PATH_PREFIX` | 기본 `/p/`. 다른 공개 경로와 겹치지 않는 한 단계 경로 |

키 생성 예:

```powershell
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

AES-256-GCM으로 키워드를 암호화합니다. 참고 사이트에서 발급한 URL도 **동일한 비밀값과 경로 접두사**를 사용하면 해석할 수 있습니다. 키를 바꾸면 이전 URL이 열리지 않으므로 보관해야 합니다. 관리 목록의 삭제는 목록만 지우며 이미 배포한 URL은 유지합니다.

생성한 URL에 접속하면 홈에 키워드와 관련 업체 최대 8개를 표시합니다. 광고 페이지는 중복 색인을 피하기 위해 `noindex`로 제공합니다. 상담으로 이동해도 최초 방문 경로와 키워드를 유지합니다. `n_keyword`, `n_query`, `utm_term`, `gclid` 등의 유입 정보도 접수 데이터·텔레그램·구글시트에 반영합니다. 방문 정보는 브라우저 세션에 최대 30분 유지한 후 갱신합니다.

## Telegram 연결

1. BotFather에서 봇을 생성합니다.
2. 알림을 받을 담당자 채팅/그룹에서 봇의 메시지 발송을 허용합니다.
3. `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`를 서버 환경변수에 등록합니다.

새 접수에 대해 Bot API `sendMessage`를 호출합니다. [공식 Bot API](https://core.telegram.org/bots/api#sendmessage)

메시지에는 접수번호·성함·연락처·분야·접수 사이트 주소·유입 경로·이전 사이트 주소·최초 방문 URL·광고/검색 키워드·연락 가능 시간·상담 내용(최대 1,800자)·관리자 링크가 포함됩니다. 접수 사이트 주소는 검증된 실제 요청 출처를 사용합니다. 브라우저에서 이전 사이트 주소를 제공하지 않으면 '확인되지 않음'으로 표시합니다. 긴 최초 방문 URL과 상담 내용은 텔레그램 메시지 길이 제한에 맞춰 일부 줄어들 수 있습니다. `SITE_URL`을 실제 운영 주소로 설정하세요.

## Google Sheets 연결

1. Google Cloud에서 Google Sheets API를 활성화합니다.
2. 시트를 만들고 **서비스 계정 이메일**을 편집자로 공유합니다.
3. `GOOGLE_SERVICE_ACCOUNT_JSON`, `GOOGLE_SHEET_ID`, `GOOGLE_SHEET_NAME`을 등록합니다. Google 서비스 계정을 따로 지정하지 않으면 Firebase 서비스 계정을 사용합니다.
4. 탭 이름의 기본값은 `상담접수`입니다. 실제로 같은 이름의 탭을 만들어 주세요.
5. 첫 행에 아래 헤더를 입력합니다.

| A        | B        | C    | D      | E    | F    | G              | H    | I      | J           | K        |
| -------- | -------- | ---- | ------ | ---- | ---- | -------------- | ---- | ------ | ----------- | -------- |
| 접수번호 | 접수일시 | 성함 | 연락처 | 분야 | 내용 | 연락 가능 시간 | 상태 | 담당자 | 접수 페이지 | 동의일시 |

추가 열:

| L         | M                | N                | O             | P           | Q              | R             |
| --------- | ---------------- | ---------------- | ------------- | ----------- | -------------- | ------------- |
| 유입 경로 | 광고/검색 키워드 | 최초 방문 페이지 | 검색 매개변수 | 이전 페이지 | 접수 사이트 주소 | 최초 방문 URL |

Q·R 열 헤더는 새 접수 전송 시 자동으로 추가됩니다. 기존 접수의 사이트 주소와 최초 방문 URL은 저장된 정보가 없는 경우 빈 칸으로 유지됩니다.

`RAW` 형식으로 기록하여 사용자 입력이 시트 수식으로 실행되지 않게 합니다. 기존 접수번호가 있으면 해당 행을 갱신합니다. 상담 상태·담당자 변경도 시트에 반영합니다. [공식 Sheets 쓰기 안내](https://developers.google.com/workspace/sheets/api/guides/values)

## 전송과 실패 처리

1. 서버에서 입력·동의·요청 출처를 검증합니다.
2. 동일 접수번호의 재시도는 기존 접수를 반환합니다. 내용을 바꾼 동일 접수번호는 거절합니다.
3. 접수를 먼저 영구 저장합니다.
4. Telegram과 Google Sheets를 독립적으로 실행하고 각각의 상태를 저장합니다.
5. 외부 전송 실패만으로 접수를 취소하지 않습니다. 전송 결과는 서버의 접수 데이터에 기록합니다.

환경변수 등록만으로 실제 연결 성공을 뜻하지 않습니다. 실제 접수를 생성한 후 Telegram 수신과 시트 행을 확인해야 합니다. 타임아웃 직전에 Telegram에 도착했을 수 있으므로 재전송 전에는 수신함을 확인하세요. Telegram은 정확히 한 번 전달을 보장하지 않습니다.

동일 접수의 동시 전송에는 서버 잠금을 사용합니다. Google Sheets의 ID 조회 후 갱신은 중복 방지를 돕지만 외부 장애·동시 수동 편집까지 포함한 원자적 트랜잭션은 아닙니다. 자동 백그라운드 재시도 스케줄러와 재시도 관리 화면은 제공하지 않습니다. 필요 시 서버의 관리자 인증 API로 재시도합니다.

## 빌드와 배포

```powershell
npm run build
npm start
```

`npm start` 기본 주소는 http://127.0.0.1:4173 입니다. `PORT`와 `HOST` 환경변수로 변경할 수 있습니다. 운영 배포는 HTTPS 리버스 프록시 뒤에서 실행하세요. 운영 세션 쿠키는 `Secure` 속성을 사용합니다.

Vercel용 `api/`와 `vercel.json`도 포함했습니다. 빌드 명령은 `npm run build`, 출력 폴더는 `dist`입니다. 서버 함수가 `dist-server`의 React 서버 렌더링을 사용합니다. 공개 상세페이지는 JavaScript 실행 전 HTML에 본문·제목·설명이 포함되며, 사이트맵·RSS 등 검색 관련 주소는 아래 [검색 노출(SEO)·AI 수집](#검색-노출seoai-수집)을 참고하세요. 관리자 경로는 검색 제외 처리합니다. [Vercel 파일 포함 설정](https://vercel.com/docs/project-configuration/vercel-json#functions)

운영 환경변수 `SITE_URL`은 `https://www.naranofficial.kr`로 설정합니다. Vercel 프로젝트의 Domains에서 `www.naranofficial.kr`과 `naranofficial.kr`을 연결하고 DNS·HTTPS 연결을 확인하세요. `vercel.json`은 `naranofficial.kr`의 각 경로를 `www.naranofficial.kr`의 같은 경로로 영구 이동합니다. 환경변수 변경은 새 배포부터 적용됩니다. 다른 출처의 쓰기 요청은 거절합니다. API가 필요한 사이트이므로 `dist`만 정적 호스팅에 업로드하면 상담·관리자 기능이 동작하지 않습니다.

## 검색 노출(SEO)·AI 수집

서버가 아래 주소를 저장된 데이터로 매번 만들어 제공합니다. 정식 주소는 `https://www.naranofficial.kr`이며, 모든 주소는 `SITE_URL` 기준 절대 주소입니다. 자료가 많아도 저장소를 매번 읽지 않도록 CDN에서 5분간 재사용합니다.

| 주소 | 내용 |
| --- | --- |
| `/robots.txt` | 구글·네이버(Yeti)·빙·다음과 OpenAI(OAI-SearchBot·GPTBot·ChatGPT-User)·Anthropic·Perplexity 등 AI 로봇 수집 허용, `/admin`·`/api/` 제외, 사이트맵 위치 |
| `/sitemap.xml` | 공개 페이지와 모든 업체 상세페이지. 최종 수정일(`lastmod`)과 대표 이미지 포함 |
| `/rss.xml` | 최근 등록·수정된 상세페이지 100건(업체·사례·가이드). 요약과 본문 포함. 전화연결 업체는 제외 |
| `/llms.txt` | AI 서비스용 사이트 안내와 업체 상세페이지 목록 |

상세페이지에는 업체별 제목(`업체명 - 유형 정보`)·설명·대표 이미지·정식 주소(canonical)·Open Graph와 구조화 데이터(Article·BreadcrumbList·LegalService)가 서버 HTML에 들어갑니다. 내부 검색 결과(`?q=`)·광고 주소·관리자·없는 페이지는 색인 제외(`noindex`)입니다. 업체의 `검색차단`은 내부 검색만 숨기며 외부 검색·사이트맵·RSS에는 남습니다.

### Google Search Console

1. `https://www.naranofficial.kr` URL 접두어 속성을 추가하고 소유권을 확인합니다. `public/google…html` 파일 확인 또는 `GOOGLE_SITE_VERIFICATION` 메타 태그 중 하나를 사용합니다.
2. Sitemaps 메뉴에서 `https://www.naranofficial.kr/sitemap.xml`을 제출합니다.
3. 중요한 업체 상세페이지는 URL 검사에서 색인 생성을 요청할 수 있습니다. 구글은 IndexNow를 사용하지 않으므로 사이트맵의 수정일로 변경을 확인합니다.

### 네이버 서치어드바이저

1. `https://www.naranofficial.kr`을 등록하고 소유확인을 합니다. `public/naver…html` 파일 또는 `NAVER_SITE_VERIFICATION` 메타 태그를 사용합니다.
2. 요청 → 사이트맵 제출에 `https://www.naranofficial.kr/sitemap.xml`, RSS 제출에 `https://www.naranofficial.kr/rss.xml`을 등록합니다.
3. 검증 → robots.txt에서 수집 허용을 확인합니다.
4. IndexNow는 별도 설정 없이 동작합니다. `SITE_URL`이 HTTPS 운영 주소이면 업체·콘텐츠를 등록·수정·삭제할 때 네이버와 IndexNow 공용 주소(빙 등에 공유)에 바로 알립니다. 키는 도메인에서 만든 고정값이며 `https://도메인/{키}.txt`로 제공됩니다. 직접 정한 키를 쓰려면 `INDEXNOW_KEY`(8~128자, 영문·숫자·`-`)를 설정합니다. 알림 실패는 서버 로그(`[indexnow]`)에만 남고 저장은 계속됩니다.

**Bing Webmaster Tools**(선택): ChatGPT 검색 노출에도 도움이 됩니다. Search Console 가져오기 또는 `BING_SITE_VERIFICATION`으로 등록하고 사이트맵을 제출합니다.

OpenAI는 robots.txt 변경을 반영하는 데 약 24시간이 걸릴 수 있다고 안내합니다. 학습 수집(GPTBot)을 막고 ChatGPT 검색 노출(OAI-SearchBot)만 원하면 `server/seo.mjs`의 `crawlers` 목록과 규칙을 조정하세요.

## 검증

```powershell
npm run lint
npm test
npm run test:e2e
npm run build
npm run test:render
```

브라우저 테스트 최초 실행 전 `npx playwright install chromium`이 필요합니다. 테스트는 전용 개발 서버(5174)와 별도 저장 파일을 사용하며 외부 연동 키를 제거해 실행합니다. `artifacts/`에 데스크톱·모바일 화면 검증 이미지를 저장합니다.

## 현재 남은 운영 설정

- 실제 Firebase·Telegram·Google Sheets 계정과 키는 아직 제공되지 않았습니다. 연동 코드는 구현했지만 외부 서비스의 실제 저장·수신은 검증하지 못했습니다.
- 공개 배포는 수행하지 않았습니다.
- 참고 프로젝트에서 가져온 변호사 소개·주소·연락처를 운영 담당자가 최종 확인해야 합니다.
- 개인정보 안내는 기본 문안입니다. 실제 처리 위탁·국외 이전·보관 및 삭제 정책에 맞게 확정한 후 운영해야 합니다. 접수 원본을 삭제해도 이미 전송된 Telegram·Google Sheets 기록은 해당 서비스에서 별도로 삭제해야 합니다.
- 공유 비밀번호 방식이므로 작업 이력은 개인별 계정 대신 “관리자”로 기록됩니다.

## 파일 구성

- `src/pages/`: 홈페이지·상세·상담·관리자 UI
- `src/styles.css`, `src/pages/admin.css`: 반응형 디자인
- `shared/content.json`: 최초 기본 콘텐츠 (관리자 저장값이 우선)
- `server/`: 비밀번호 인증·저장·검증·외부 연동·서버 렌더링
- `.env.example`: 필요한 환경변수 이름
- `firestore.rules`, `storage.rules`: 직접 접근 차단 규칙
- `tests/`: 서버·브라우저 검증
