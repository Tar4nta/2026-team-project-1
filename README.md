# 익명 커뮤니티 기반 HTML/CSS 커스텀 미니홈피 (`homepy-community`)

> **별도의 개인정보(이메일·전화번호) 없이 랜덤 식별 코드로 활동하며, 나만의 HTML/CSS 코드로 미니홈피를 꾸미고 공유하는 레트로 웹 커뮤니티**

---

## 1. 프로젝트 개요 및 팀 역할

**프로젝트 형태:** 바이브코딩(Vibe Coding) 기반 풀스택 웹 서비스
**개발 인원 및 역할 분담:**
  * **이주한 (Frontend & UI):** 전체 UI/UX 설계, 게시판 및 미니홈피 화면 구현, 실시간 HTML/CSS 미리보기 에디터, API 연동
  * **김현진 (Backend & DB):** Node.js/Express REST API 서버 구축, 세션 기반 인증, HTML/CSS 보안 필터링(Sanitize), MariaDB 스키마 설계 및 AWS 인프라 배포

---

## 2. 핵심 기획 정책 (논리적 허점 보완 사항)

서비스 운영 시 발생할 수 있는 기획적 모순을 방지하기 위해 다음 규칙을 적용합니다.

1. **선택적 익명성 보장 (`attach_hompy`):** 모든 활동이 공개 ID로 연결되면 완전한 익명 글쓰기가 어려워지므로, 게시글 작성 시 **[내 홈피 링크 첨부]** 여부를 사용자가 직접 선택할 수 있습니다.
2. **식별 코드 유실 방지 안내:** 회원가입 절차가 없는 대신 최초 발급되는 `식별 코드`가 유일한 아이디 역할을 하므로, 발급 화면에서 유실 시 복구 불가 경고를 명시하고 원클릭 복사 기능을 제공합니다.
3. **CSS 전체 화면 침범 격리:** 사용자가 작성한 CSS가 미니홈피 영역 바깥(상단 헤더, 저장 버튼, 전체 배경 등)을 망가뜨리지 않도록 `position: fixed`, `@import` 등을 차단·치환합니다.
4. **악성 스크립트(XSS) 원천 차단:** 미니홈피에 `<script>`, `<iframe>`, 이벤트 핸들러 등을 삽입해 다른 방문자를 해킹하거나 외부 사이트로 납치하는 행위를 서버 단에서 자동 제거합니다.
5. **방명록 도배 및 스팸 방지:** 동일 미니홈피에 연속으로 방명록을 작성할 때 10초 시간 제한과 직전 동일 내용 등록 차단 규칙을 적용합니다.

---

## 3. 기능별 상세 명세 (PRD)

### 3.1 인증 및 익명 계정 시스템
* **식별 코드 및 공개 ID 발급 (`POST /api/auth/generate-code`):**
  * 비로그인 사용자가 `[홈피 생성]` 클릭 시 중복되지 않는 로그인용 비공개 **식별 코드(`code_xxxxxxxx`)**와 커뮤니티 노출용 **공개 ID(`anon_1000~9999`)**를 자동 생성합니다.
* **계정·미니홈피 동시 생성 (`POST /api/auth/register`):**
  * 발급된 코드와 4자 이상의 비밀번호를 입력하면 DB 트랜잭션을 통해 사용자 계정(`users`)과 기본 템플릿이 적용된 1:1 개인 미니홈피(`minihompies`)를 동시에 생성하고 즉시 로그인 세션을 유지합니다.
* **재로그인 및 세션 유지 (`POST /api/auth/login`, `GET /api/auth/me`):**
  * 재방문 시 `식별 코드 + 비밀번호`로 로그인하며, 쿠키(`retro_hompy_sid`, 7일 유효)와 DB 세션 스토어를 통해 새로고침 후에도 로그인 상태가 유지됩니다.

### 3.2 커뮤니티 게시판 시스템
* **태그별 분류 및 페이지네이션 (`GET /api/posts`):**
  * 게시판은 `자유`, `홈피`, `질문`, `토론` 4가지 태그로 구분되며, 최신순 정렬 및 페이지당 15개씩 조회됩니다.
* **권한 제어:**
  * **비로그인 사용자:** 게시글 목록 및 본문 상세 조회(`GET /api/posts/:id`)만 가능합니다.
  * **로그인 사용자:** 게시글 작성(`POST /api/posts`)이 가능하며, 수정(`PUT`) 및 삭제(`DELETE`)는 작성자 본인에게만 허용됩니다.
* **홈피 연동:**
  * 작성자가 홈피 링크 첨부를 허용한 글의 경우, 목록이나 본문에서 작성자의 `공개 ID`를 클릭하면 해당 유저의 미니홈피(`hompy.html?id=공개ID`)로 바로 이동합니다.

### 3.3 커스텀 미니홈피 & 실시간 코드 에디터
* **미니홈피 조회 (`GET /api/hompy/:publicId`):**
  * 주인장의 커스텀 HTML/CSS가 렌더링된 미니홈피와 방명록 목록을 불러옵니다.
* **꾸미기(코드 편집) 모드 (`PUT /api/hompy/me`):**
  * 홈피 주인장 본인에게만 `[꾸미기]` 버튼이 노출됩니다.
  * 에디터에서 **홈피 제목(1~100자)**, **HTML 코드(최대 50KB)**, **CSS 코드(최대 30KB)**를 수정하면서 **실시간 미리보기**로 결과를 즉시 확인할 수 있으며, `[저장]` 시 보안 필터링을 거쳐 DB에 반영됩니다.

### 3.4 디자인 공유 및 복제 시스템
* **공유 허용 설정 (ON/OFF):**
  * 홈피 주인장은 에디터에서 자신의 미니홈피 디자인 공유 여부를 `ON` 또는 `OFF`로 설정할 수 있습니다. (기본값 `OFF`)
* **타인 디자인 내 홈피에 적용 (`POST /api/hompy/:publicId/clone`):**
  * 공유가 `ON`으로 설정된 다른 사용자의 미니홈피에 방문하면 `[내 홈피에 적용]` 버튼이 활성화됩니다.
  * 클릭 시 **"기존 내 홈피 코드가 덮어씌워집니다"** 경고 확인 후, 해당 홈피의 HTML/CSS 코드가 내 미니홈피에 복제됩니다.

### 3.5 방명록 및 역방문 시스템
* **방명록 작성 (`POST /api/hompy/:publicId/guestbooks`):**
  * 로그인한 사용자는 타인(또는 본인)의 미니홈피에 공백 제외 1자 이상 300자 이내의 방명록을 남길 수 있습니다.
* **역방문 및 관리 (`PUT`, `DELETE /api/hompy/guestbooks/:guestbookId`):**
  * 방명록에는 작성자의 `공개 ID`와 내용이 표시되며, 홈피 주인이나 다른 방문자가 작성자의 `공개 ID`를 클릭해 해당 작성자의 미니홈피로 **역방문**할 수 있습니다.
  * 방명록 수정 및 삭제는 작성자 본인만 가능합니다.

---

## 4. 보안 및 데이터 무결성 정책

| 보안 위협 | 대응 방식 | 구현 위치 |
| :--- | :--- | :--- |
| **XSS (악성 스크립트 삽입)** | `DOMPurify` + `jsdom`으로 `<script>`, `<iframe>`, `<form>`, `on*` 속성 등 제거 (`<marquee>`, `<center>` 레트로 태그는 허용) | `middlewares/sanitizer.js` |
| **CSS 레이아웃 탈취** | `@import`, `expression()`, `javascript:` 제거 및 `position: fixed` → `position: relative` 강제 치환 | `middlewares/sanitizer.js` |
| **대용량 페이로드 공격** | JSON 요청 본문 `200KB` 제한, HTML `50KB` / CSS `30KB` 길이 검증 | `server.js`, `sanitizer.js` |
| **비밀번호 탈취** | `bcryptjs` (Salt Rounds 10) 단방향 해시 암호화 저장 | `routes/authRoutes.js` |
| **SQL Injection** | `mysql2` Prepared Statement (`?` 바인딩) 전면 적용 | `routes/*.js`, `middlewares/auth.js` |

---

## 5. 기술 스택 및 프로젝트 구조

* **Frontend:** HTML5, CSS3, Vanilla JavaScript (ES6+), Fetch API
* **Backend:** Node.js (v20 LTS), Express.js
* **Database & Session:** MariaDB (AWS RDS), `mysql2`, `express-session`, `express-mysql-session`
* **Security:** `bcryptjs`, `dompurify`, `jsdom`
* **Infrastructure:** AWS EC2 (Linux), AWS RDS (MariaDB)

```text
homepy-community/
├── config/
│   └── db.js               # MariaDB 커넥션 풀 설정
├── middlewares/
│   ├── auth.js             # 로그인 및 게시글/방명록 작성자 권한 검증
│   └── sanitizer.js        # 커스텀 HTML/CSS XSS 및 레이아웃 침범 필터링
├── routes/
│   ├── authRoutes.js       # 식별코드 발급, 가입, 로그인, 세션 확인, 로그아웃
│   ├── postRoutes.js       # 게시판 태그 필터링, 페이지네이션, CRUD
│   └── hompyRoutes.js      # 미니홈피 조회/수정/복제, 방명록 CRUD
├── public/
│   ├── js/
│   │   ├── api.js          # 공통 Fetch 래퍼(세션 쿠키 포함) 및 1차 XSS 유틸
│   │   ├── board.js        # 메인 게시판 및 로그인/코드발급 모달 로직
│   │   └── editor.js       # 미니홈피 뷰어, 실시간 코드 에디터, 방명록 로직
│   ├── index.html          # 메인 커뮤니티 게시판 페이지
│   ├── hompy.html          # 개인 미니홈피 및 꾸미기 에디터 페이지
│   └── style.css           # 레트로 픽셀/테두리 스타일시트
├── .env                    # 환경변수 (Git 추적 제외)
├── .gitignore              # node_modules/, .env 제외 설정
├── package.json            # 프로젝트 의존성 목록
├── SCHEMA.SQL              # MariaDB 데이터베이스 및 테이블 생성 스크립트
└── server.js               # Express 앱 진입점 및 정적 파일/라우터 연결