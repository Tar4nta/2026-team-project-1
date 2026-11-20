# 🛠️ `homepy-community` 백엔드 명세 및 보안 총정리

> **Node.js, Express, MariaDB(AWS RDS) 기반 익명 커뮤니티 & 커스텀 미니홈피 백엔드 아키텍처 문서**

---

## 1. 프로젝트 개요 및 백엔드 구조

* **런타임 및 프레임워크:** Node.js (v20 LTS), Express.js
* **데이터베이스 및 세션 스토어:** MariaDB (AWS RDS), `mysql2/promise`, `express-session`, `express-mysql-session`
* **보안 및 유틸리티:** `bcryptjs`, `dompurify`, `jsdom`, `dotenv`, `cors`
* **인프라:** AWS EC2 (Linux), AWS RDS (MariaDB)

---

## 2. 데이터베이스 설계 및 AWS RDS 최적화 명세

### 2.1 테이블 구조 (총 5개)
* `users`: 익명 식별 코드 및 공개 ID 기반 계정 테이블 (1:1 미니홈피 연동)
* `minihompies`: 회원별 커스텀 HTML/CSS 코드 및 공유 설정 저장 테이블
* `posts`: 4종 태그 분류 및 선택적 익명성(`attach_hompy`) 게시글 테이블
* `guestbooks`: 미니홈피 방명록 및 역방문 데이터 저장 테이블
* `sessions`: 로그인 유지 및 세션 관리 테이블 (`express-mysql-session` 자동 관리)

### 2.2 무결성 및 성능 최적화 정책
* **문자셋 통일:** 모든 테이블 `utf8mb4` (`utf8mb4_unicode_ci`) 적용 (한글 깨짐 방지 및 이모지 지원)
* **PK/FK 표준:** 음수 불필요 데이터 타입 `INT UNSIGNED`로 통일
* **DB 레벨 공백 방어:** `minihompies`, `posts`, `guestbooks` 주요 입력 컬럼에 `CHECK (CHAR_LENGTH(TRIM(...)) > 0)` 적용
* **연쇄 삭제:** `users` 삭제 시 관련 `minihompies`, `posts`, `guestbooks` 자동 삭제 (`ON DELETE CASCADE`)
* **복합 인덱스 최적화:**
  * `idx_posts_tag_created (tag, created_at DESC)`: 게시판 태그별 최신순 페이지네이션(15개씩) 속도 최적화
  * `idx_guestbooks_spam_check (author_id, minihompy_id, created_at DESC)`: 방명록 10초 연속 도배 및 중복 등록 검증 속도 최적화
* **AWS RDS 연결 안정성:**
  * `enableKeepAlive: true` 및 `keepAliveInitialDelay: 10000` 설정으로 Idle 커넥션 끊김 방지
  * `timezone: '+09:00'` 추가로 RDS(UTC) 환경에서도 한국 표준시(KST) 기준 일시 처리

---

## 3. 핵심 백엔드 기능 명세 (API Routers)

### 3.1 인증 API (`routes/authRoutes.js`)
* **식별 코드 & 공개 ID 발급 (`POST /api/auth/generate-code`):**
  * `code_xxxxxxxx` (비공개 식별코드) 및 `anon_1000~9999` (공개 ID) 중복 없는 랜덤 발급
* **가입 및 미니홈피 생성 (`POST /api/auth/register`):**
  * DB 트랜잭션(`beginTransaction`, `commit`, `rollback`)을 적용해 계정과 기본 레트로 미니홈피 1:1 동시 생성
  * 정규표현식(`REGEX`) 검증으로 클라이언트의 임의 아이디/코드 변조 차단
  * 비밀번호 4자 이상 `bcryptjs` 암호화 저장 및 가입 즉시 세션 로그인 유지
* **로그인 / 조회 / 로그아웃 (`POST /login`, `GET /me`, `POST /logout`):**
  * 식별 코드 + 비밀번호 검증 후 `retro_hompy_sid` 쿠키(7일 유효) 발급
  * `GET /me` 비로그인 요청 시 콘솔 에러가 발생하지 않도록 `200 OK` (`isLoggedIn: false`) 반환

### 3.2 게시판 API (`routes/postRoutes.js`)
* **글 목록 & 상세 조회 (`GET /api/posts`, `GET /api/posts/:id`):**
  * `자유`, `홈피`, `질문`, `토론` 태그 필터링 및 15개 단위 페이지네이션
  * **익명성 보호 (`attach_hompy`):** `attach_hompy = 0` (익명)인 글은 SQL `CASE WHEN` 쿼리로 `author_public_id`를 `null`로 변환해 API 응답 노출 원천 차단
* **글 작성 / 수정 / 삭제 (`POST`, `PUT`, `DELETE /api/posts`):**
  * 제목(150자 제한), 본문 공백 차단
  * `checkPostAuthor` 미들웨어를 통해 작성자 본인만 수정/삭제 허용

### 3.3 미니홈피 & 방명록 API (`routes/hompyRoutes.js`)
* **미니홈피 조회 (`GET /api/hompy/:publicId`):**
  * 비로그인 방문자도 구경 가능하도록 조회 권한 개방
  * 주인 여부(`is_owner`) 및 방명록 작성자 여부(`is_author`)를 세션 상태에 따라 안전하게 반환
* **꾸미기 저장 (`PUT /api/hompy/me`):**
  * `sanitizeHompyCode` 미들웨어를 거쳐 검증된 HTML/CSS 및 공유 설정(ON/OFF) 반영
* **디자인 복제 (`POST /api/hompy/:publicId/clone`):**
  * 공유가 `ON`으로 설정된 타인의 HTML/CSS 코드를 내 미니홈피로 복제 (타인 `OFF` 시 `403 Forbidden`)
* **방명록 CRUD (`/api/hompy/:publicId/guestbooks`):**
  * 공백 제외 1~300자 작성, 수정, 삭제 지원
  * **도배 방지:** `TIMESTAMPDIFF` 기준 동일 홈피 **10초 이내 연속 작성 차단** 및 **직전 동일 내용 연속 등록 차단** (`429 Too Many Requests`)

---

## 4. 다중 보안 및 어뷰징 방어 체계

| 보안 위협 | 방어 메커니즘 | 적용 위치 |
| :--- | :--- | :--- |
| **XSS (악성 스크립트)** | `DOMPurify` + `jsdom`으로 `<script>`, `<iframe>`, `<form>`, `<svg>`, `<math>`, `on*` 속성 제거 (`<marquee>`, `<center>` 레트로 태그 허용) | `middlewares/sanitizer.js` |
| **인라인 style & CSS 탈취** | • HTML 내부 `style="..."` 속성을 DOMPurify 훅으로 가로채 CSS 필터 적용<br>• CSS 주석(`/* */`) 및 이스케이프(`\61`) 제거 후 `@import`, `javascript:`, `expression()` 차단<br>• `position: fixed` → `position: relative` 강제 치환 | `middlewares/sanitizer.js` |
| **대용량 페이로드 공격** | • JSON/Form 요청 본문 `200KB` 제한 (`413 Payload Too Large` 응답)<br>• 한글(3바이트) 포함 실제 바이트(`Buffer.byteLength`) 기준 HTML `50KB` / CSS `30KB` 검증 | `server.js`<br>`middlewares/sanitizer.js` |
| **권한 탈취 및 비인가 접근** | • `requireAuth`로 로그인 필수 기능 보호<br>• `checkPostAuthor`, `checkGuestbookAuthor`로 본인 글 권한 검증 및 `0` 이하 비정상 ID 차단 | `middlewares/auth.js` |
| **비밀번호 & 세션 탈취** | • `bcryptjs` (Salt Rounds 10) 암호화 저장<br>• `retro_hompy_sid` (7일 유효, `httpOnly`, `sameSite: lax`) 세션 쿠키 사용 | `routes/authRoutes.js`<br>`server.js` |
| **SQL Injection** | `mysql2` Prepared Statement (`?` 바인딩) 전면 적용 | 모든 API 및 미들웨어 |
| **방명록 도배 및 스팸** | DB `TIMESTAMPDIFF` 기반 10초 쿨다운 제한 및 직전 동일 텍스트 등록 차단 | `routes/hompyRoutes.js` |
| **서버 메모리 고갈 방지** | `JSDOM` 인스턴스를 서버 시작 시 1회만 생성하여 AWS EC2 메모리 절약 | `middlewares/sanitizer.js` |

---

## 5. 프로젝트 전체 파일 구조 및 역할 (11개)

```text
homepy-community/
├── config/
│   └── db.js               # MariaDB 커넥션 풀 설정 & AWS RDS 시간대/KeepAlive 설정
├── middlewares/
│   ├── auth.js             # 로그인 여부 & 게시글/방명록 작성자 본인 권한 검증
│   └── sanitizer.js        # HTML/CSS XSS 차단, 인라인 style 정제, fixed 치환
├── routes/
│   ├── authRoutes.js       # 코드 발급, 가입(트랜잭션), 로그인, 세션 확인, 로그아웃
│   ├── postRoutes.js       # 게시판 태그 조회, 익명 ID 마스킹, 게시글 CRUD
│   └── hompyRoutes.js      # 미니홈피 조회/수정/복제, 방명록 CRUD, 10초 도배 방지
├── .env                    # DB 접속 정보 및 SESSION_SECRET (Git 추적 제외)
├── .gitignore              # node_modules/, .env 업로드 제외 설정
├── package.json            # 의존성 패키지 명세서
├── SCHEMA.SQL              # MariaDB 데이터베이스, 4개 테이블, 인덱스 생성 스크립트
└── server.js               # Express 서버 진입점, 세션 스토어, 라우터 통합, 에러 핸들러
```

---

## 6. AWS EC2 / RDS 배포 전 실행 체크리스트

1. **DB 스키마 선행 실행:** AWS RDS 인스턴스 생성 후 DBeaver 등의 툴로 접속하여 `SCHEMA.SQL`을 먼저 실행해 `homepy_db` 및 4개 테이블을 생성합니다.
2. **AWS 보안 그룹 설정:** AWS RDS 인스턴스의 인바운드 규칙에 `3306` 포트를 열고 소스를 **EC2 보안 그룹**으로 지정합니다.
3. **환경 변수 구성 (`.env`):**
   ```env
   PORT=3000
   COOKIE_SECURE=false
   SESSION_SECRET=your_long_random_secret_key_here
   DB_HOST=your-rds-endpoint.ap-northeast-2.rds.amazonaws.com
   DB_PORT=3306
   DB_USER=your_db_username
   DB_PASSWORD=your_db_password
   DB_NAME=homepy_db
   ```
4. **HTTPS(SSL) 적용 시:** AWS EC2에 도메인 및 SSL 인증서를 연결한 후 `.env` 파일의 `COOKIE_SECURE=true`로 전환합니다.