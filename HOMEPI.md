PRD : [미니홈피 & 방명록] (homepy-community)

1. 배경 및 목표
====================================================================

1.1. 기획 배경



익명 커뮤니티(homepy-community) 회원이 자신의 개성을 표현할 수 있도록 HTML과 CSS 코드를 직접 편집해 꾸미는 개인 미니홈피 공간이 필요합니다. 또한 제작한 홈피 디자인을 다른 사용자에게 공유(ON/OFF)하여 복제할 수 있게 하고, 방명록을 통해 서로의 미니홈피를 역방문하는 소셜 허브 기능을 제공합니다.



1.2. 핵심 목표 (백엔드 · DB 담당 기준)



- 1:1 미니홈피 데이터 관리: 회원가입 시 생성된 개인 미니홈피(minihompies)의 제목, HTML(최대 50KB), CSS(최대 30KB), 공유 설정(is_shareable)을 안전하게 조회·수정하는 REST API를 구축합니다.

- 서버 단 보안 필터링(Sanitize) 및 레이아웃 격리: 악성 스크립트(XSS) 삽입과 상단 배너·웹페이지 핵심 기능을 가리는 CSS 속성을 백엔드 미들웨어(middlewares/sanitizer.js)에서 원천 차단·치환합니다.

- 디자인 공유 및 복제 통제: 소유자가 공유를 허용(is_shareable = 1)한 홈피에 한해서만 타인이 해당 HTML/CSS 코드를 자신의 홈피로 복제(덮어쓰기)할 수 있도록 서버 권한을 검증합니다.

- 방명록 CRUD 및 도배 방지: 방명록 작성·수정·삭제 및 역방문용 public_id 연동 API를 제공하며, 동일 홈피 10초 연속 작성 및 직전 동일 내용 도배를 DB 복합 인덱스와 서버 검증으로 차단합니다.

====================================================================
2. 논리적 오류 방지 및 핵심 설계 원칙
====================================================================

초안(HOMEPI.md)과 확정된 README.md, PRD-DB.md, PRD-LOGIN.md, PRD-BOARD.md, SCHEMA.SQL을 결합할 때 발생할 수 있는 6가지 논리적 모순을 다음과 같이 확정합니다.



1) 비로그인 사용자의 미니홈피 열람 허용 (초안의 '로그인 전 기능 잠금' 모순 해결)

   - 잠재적 오류: 초안에는 로그인 전까지 홈피 기능이 잠금 처리된다고 명시되어 있으나, 확정된 게시판 정책(PRD-BOARD.md)에서는 비로그인 사용자도 게시글 작성자의 공개 ID를 클릭해 해당 미니홈피(hompy.html?id=공개ID)로 이동할 수 있어야 합니다.

   - 해결 원칙: 미니홈피 및 방명록 조회 API(GET /api/hompy/:publicId)는 비로그인 사용자에게도 전면 허용하고, 내 홈피 수정(PUT /api/hompy/me), 타인 디자인 복제(POST .../clone), 방명록 작성·수정·삭제만 로그인(requireAuth) 및 소유권 검증으로 잠금 처리합니다.



2) 미니홈피 신규 생성(POST) API 불필요 (1:1 선행 생성 구조 일치)

   - 잠재적 오류: 사용자가 홈피 페이지에서 별도로 '홈피 생성' 요청을 보내면 users.id 당 1개만 허용되는 UNIQUE 제약(minihompies.user_id)과 충돌합니다.

   - 해결 원칙: PRD-LOGIN.md에 따라 회원가입(POST /api/auth/register) 트랜잭션 시 기본 minihompies 레코드가 이미 1:1로 자동 생성되므로, 홈피 도메인에는 생성(POST) API가 없으며 기존 레코드를 갱신하는 수정(PUT /api/hompy/me) API만 제공합니다.



3) 자바스크립트 '단독 영향권 실행' 대신 서버 단 원천 차단

   - 잠재적 오류: 초안에는 "자바스크립트를 주입해도 자신의 홈피에서만 영향이 가능하게 한다"고 기술되어 있으나, 동일 도메인 브라우저 환경에서 타인이 작성한 JS가 단 한 줄이라도 실행되면 방문자의 세션 탈취나 피싱 리다이렉트(XSS)가 발생합니다.

   - 해결 원칙: 백엔드(middlewares/sanitizer.js)에서 DOMPurify와 jsdom을 사용해 <script>, <iframe>, <form>, on* 이벤트 속성을 100% 삭제(원천 차단)하고, 레트로 감성 태그인 <marquee>, <center>만 예외 허용합니다.



4) 배너·웹페이지 기능 가림 방지를 위한 CSS 강제 치환

   - 잠재적 오류: 사용자가 작성한 CSS가 상단 네비게이션 배너나 [꾸미기]/[저장] 버튼을 덮어버려 사이트 조작을 마비시킬 수 있습니다.

   - 해결 원칙: 백엔드 sanitizer.js에서 외부 CSS를 불러오는 @import와 스크립트 구문(expression(), javascript:)을 제거하고, 화면 전체를 덮는 position: fixed를 position: relative로 강제 치환합니다. (프론트엔드는 전용 컨테이너 내부에만 사용자 CSS가 적용되도록 스코프를 격리합니다.)



5) 디자인 공유(ON/OFF)의 '독립 복제(덮어쓰기)' 방식 확정

   - 잠재적 오류: 타인의 디자인을 실시간 링크로 참조하면 원작자가 홈피를 수정하거나 탈퇴할 때 복제한 사용자의 홈피까지 손상됩니다.

   - 해결 원칙: minihompies.is_shareable = 1(ON)인 홈피에 대해 POST /api/hompy/:publicId/clone 요청 시, 원작자의 html_content와 css_content를 요청자 본인의 minihompies 레코드에 복사(덮어쓰기)하여 독립적으로 소유하게 합니다.



6) 방명록(guestbooks) 기능의 미니홈피 도메인 통합

   - 잠재적 오류: 초안(HOMEPI.md)에는 방명록이 누락되어 있으나, 확정된 DB 스키마(guestbooks 테이블)와 README.md에는 미니홈피 하위 핵심 기능으로 포함되어 있습니다.

   - 해결 원칙: GET /api/hompy/:publicId 응답에 해당 홈피의 방명록 목록을 포함하고, 방명록 CRUD 및 도배 방지 API를 routes/hompyRoutes.js에 통합 구현합니다.

====================================================================
3. 작업 범위 (Scope) — 백엔드·DB vs 프론트엔드 역할 분리
====================================================================

3.1. 백엔드 & DB 담당 구현 범위 (김현진)



- HTML/CSS 보안 정화 미들웨어 (middlewares/sanitizer.js):

  * HTML 50KB(51,200 bytes) / CSS 30KB(30,720 bytes) UTF-8 바이트 크기 검증

  * DOMPurify + jsdom 기반 XSS 태그·속성 제거 (<marquee>, <center> 태그만 허용)

  * CSS @import, expression(), javascript: 제거 및 position: fixed -> position: relative 강제 치환

- 미니홈피 REST API (routes/hompyRoutes.js):

  * public_id 기반 미니홈피 및 방명록 통합 조회 (GET /api/hompy/:publicId)

  * 내 미니홈피 제목·HTML·CSS·공유 설정 수정 (PUT /api/hompy/me)

  * 공유 허용(is_shareable = 1)된 타인 홈피 디자인 복제 (POST /api/hompy/:publicId/clone)

- 방명록 REST API (routes/hompyRoutes.js):

  * 방명록 등록 (POST /api/hompy/:publicId/guestbooks — 공백 제외 1~300자, 10초 쿨다운 및 직전 동일 내용 도배 방지)

  * 방명록 작성자 본인 전용 수정 (PUT /api/hompy/guestbooks/:guestbookId) 및 삭제 (DELETE /api/hompy/guestbooks/:guestbookId)



3.2. 프론트엔드 담당 연동 범위 (이주한 — API 계약 참고용)



- 실시간 HTML/CSS 에디터 UI 및 입력 즉시 반영되는 실시간 미리보기(Live Preview) 구현 (public/hompy.html, public/js/editor.js)

- 사용자 커스텀 영역(캔버스) CSS 스코프 격리 및 api.js 유틸을 통한 방명록 본문 1차 XSS 이스케이프 출력

- [내 홈피에 적용] 버튼 클릭 시 기존 코드 덮어쓰기 경고 컨펌 창 처리

====================================================================
4. 사용자 흐름 및 백엔드 처리 시퀀스 (User Flows)
====================================================================

4.1. [Flow A] 미니홈피 방문 및 열람 (비로그인 · 로그인 공통)



1. 홈피 접근: 사용자가 게시판에서 공개 ID를 클릭하거나 hompy.html?id=anon_1024로 진입합니다.

2. 통합 데이터 조회: 프론트엔드가 GET /api/hompy/anon_1024를 호출하면 백엔드는 users와 minihompies를 조인하여 홈피 정보(title, 정화된 html_content, css_content, is_shareable)와 guestbooks 목록을 반환합니다.

3. 권한 플래그 분기: 백엔드는 현재 세션(req.session.user)과 대조하여 is_owner(홈피 주인장 여부)와 각 방명록의 is_author(방명록 작성자 여부) 불리언 값을 응답에 포함합니다.



4.2. [Flow B] 내 미니홈피 꾸미기 및 공유 설정 (홈피 주인장 전용)



1. 편집 및 저장 요청: 본인의 미니홈피(is_owner === true)에서 제목, HTML, CSS 코드, 공유 여부(is_shareable)를 수정한 뒤 [저장]을 누르면 PUT /api/hompy/me가 호출됩니다.

2. 보안 정화 및 DB 반영: requireAuth 미들웨어 통과 후 sanitizer.js가 용량 초과 여부를 검증하고 위험 태그·속성을 정화한 뒤, 로그인 사용자의 minihompies 레코드를 UPDATE 합니다.



4.3. [Flow C] 타인 미니홈피 디자인 복제 (로그인 사용자 전용)



1. 복제 요청: 로그인 사용자가 is_shareable === 1인 타인의 미니홈피에서 [내 홈피에 적용]을 확인하면 POST /api/hompy/:publicId/clone이 호출됩니다.

2. 권한 검증 및 덮어쓰기: 백엔드는 대상 홈피의 is_shareable === 1 여부와 본인 홈피 아님을 검증한 뒤, 대상 홈피의 html_content와 css_content를 로그인 사용자의 minihompies 레코드에 덮어씁니다.



4.4. [Flow D] 방명록 작성 · 수정 · 삭제 및 역방문



1. 방명록 등록: 로그인 사용자가 POST /api/hompy/:publicId/guestbooks로 내용을 전송하면 백엔드는 길이 검증과 도배 방지(10초 제한, 직전 동일 내용 차단) 검증 후 guestbooks 테이블에 INSERT 합니다.

2. 역방문 및 관리: 방명록 목록의 author_public_id를 통해 작성자 홈피로 이동할 수 있으며, 작성자 본인은 PUT/DELETE /api/hompy/guestbooks/:guestbookId로 수정·삭제합니다.

====================================================================
5. 백엔드 보안 미들웨어 및 비즈니스 로직 명세
====================================================================

5.1. HTML/CSS 보안 정화 미들웨어 (middlewares/sanitizer.js)



PUT /api/hompy/me 요청 시 다음 순서로 입력값 검증 및 정화를 수행합니다.



1) 타입 및 크기(Byte) 제한 검증

   - title: 문자열 타입 확인 후 title.trim().length === 0 또는 title.length > 100이면 400 Bad Request 반환 (DB CHECK 제약 조건과 일치)

   - html_content: 문자열 타입 확인(미전달 시 "" 처리) 후 Buffer.byteLength(html_content, 'utf8') > 51200 (50KB)이면 400 Bad Request 반환

   - css_content: 문자열 타입 확인(미전달 시 "" 처리) 후 Buffer.byteLength(css_content, 'utf8') > 30720 (30KB)이면 400 Bad Request 반환



2) HTML XSS 필터링 (DOMPurify + jsdom)

   - 제거 대상 태그: <script>, <iframe>, <object>, <embed>, <form>, <input>, <textarea>, <button>, <select>, <meta>, <link>, <base>, <style>

   - 제거 대상 속성 및 URI: 모든 on* 이벤트 핸들러(onclick, onerror, onload 등) 및 href, src 속성 내 javascript:, vbscript:, data:text/html 스킴

   - 예외 허용 태그: ADD_TAGS: ['marquee', 'center'] 설정으로 레트로 꾸미기 태그 보존



3) CSS 레이아웃 침범 및 XSS 필터링

   - 외부 스타일 로드 차단: /@import\s+[^;]+;?/gi 제거

   - 스크립트 실행 구문 차단: /expression\s*\([^)]*\)/gi, /javascript\s*:/gi, /vbscript\s*:/gi, /behavior\s*:[^;]+;?/gi, /-moz-binding\s*:[^;]+;?/gi 제거

   - 고정 위치 격리: /position\s*:\s*fixed/gi 패턴을 position: relative로 강제 치환하여 상단 배너 및 컨트롤 버튼 가림 방지



5.2. 방명록 도배 방지 검증 로직 (routes/hompyRoutes.js)



POST /api/hompy/:publicId/guestbooks 실행 시 복합 인덱스 idx_guestbooks_spam_check (author_id, minihompy_id, created_at DESC)를 활용하여 해당 작성자가 해당 미니홈피에 남긴 가장 최근 방명록 1건을 조회합니다.



- 10초 연속 작성 차단: TIMESTAMPDIFF(SECOND, latest.created_at, NOW()) < 10인 경우 429 Too Many Requests ("방명록은 10초에 한 번만 작성할 수 있습니다.") 반환

- 직전 동일 내용 차단: latest.content.trim() === content.trim()인 경우 400 Bad Request ("직전에 작성한 내용과 동일한 방명록은 연속으로 등록할 수 없습니다.") 반환

====================================================================
6. 데이터베이스 스키마 및 REST API 명세
====================================================================

6.1. 데이터베이스 스키마 (homepy_db, utf8mb4 / InnoDB)



[minihompies 테이블 - 커스텀 미니홈피]

- id: INT UNSIGNED AUTO_INCREMENT PRIMARY KEY — 미니홈피 고유 번호

- user_id: INT UNSIGNED NOT NULL UNIQUE — 홈피 소유자 ID (FK -> users.id, ON DELETE CASCADE)

- title: VARCHAR(100) NOT NULL — 미니홈피 제목 (CHECK: CHAR_LENGTH(TRIM(title)) > 0)

- html_content: MEDIUMTEXT NOT NULL — Sanitize 처리된 HTML 코드 (최대 50KB)

- css_content: MEDIUMTEXT NOT NULL — 필터링된 CSS 코드 (최대 30KB)

- is_shareable: TINYINT(1) NOT NULL DEFAULT 0 — 디자인 공유 허용 여부 (0: OFF, 1: ON)

- created_at: DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP — 최초 생성 일시

- updated_at: DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP — 마지막 수정 일시



[guestbooks 테이블 - 미니홈피 방명록]

- id: INT UNSIGNED AUTO_INCREMENT PRIMARY KEY — 방명록 고유 번호

- minihompy_id: INT UNSIGNED NOT NULL — 방문 대상 미니홈피 ID (FK -> minihompies.id, ON DELETE CASCADE)

- author_id: INT UNSIGNED NOT NULL — 방명록 작성자 ID (FK -> users.id, ON DELETE CASCADE)

- content: VARCHAR(300) NOT NULL — 방명록 내용 (CHECK: CHAR_LENGTH(TRIM(content)) > 0)

- created_at: DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP — 작성 일시

- updated_at: DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP — 수정 일시



[적용 인덱스]

- idx_guestbooks_hompy_created (minihompy_id, created_at DESC): 특정 미니홈피 방명록 최신순 조회 최적화

- idx_guestbooks_spam_check (author_id, minihompy_id, created_at DESC): 10초 연속 작성 및 동일 내용 도배 검증 최적화

6.2. 미니홈피 & 방명록 REST API 엔드포인트 (routes/hompyRoutes.js, Base URL: /api/hompy)
* 라우터 등록 순서 규칙: 정적 경로(/me) 및 하위 리소스 고정 경로(/guestbooks/:guestbookId)를 동적 파라미터 경로(/:publicId)보다 먼저 정의합니다.

1) GET /api/hompy/:publicId (미니홈피 및 방명록 통합 조회)

   - 인증: 불필요 (Public — 세션이 존재하면 is_owner, is_author 판별)

   - SQL 처리 기준:

     * 홈피 조회: SELECT m.id, m.user_id, m.title, m.html_content, m.css_content, m.is_shareable, m.updated_at, u.public_id AS owner_public_id FROM minihompies m INNER JOIN users u ON m.user_id = u.id WHERE u.public_id = ?

     * 방명록 조회: SELECT g.id, g.author_id, g.content, g.created_at, g.updated_at, u.public_id AS author_public_id FROM guestbooks g INNER JOIN users u ON g.author_id = u.id WHERE g.minihompy_id = ? ORDER BY g.created_at DESC, g.id DESC

   - Response (200 OK):

     {

       "hompy": {

         "id": 1,

         "owner_public_id": "anon_4829",

         "title": "anon_4829님의 미니홈피",

         "html_content": "<center><marquee>어서오세요~</marquee></center>",

         "css_content": ".box { border: 2px solid #000; }",

         "is_shareable": 1,

         "is_owner": true,

         "updated_at": "2026-11-18T12:30:00.000Z"

       },

       "guestbooks": [

         {

           "id": 12,

           "author_public_id": "anon_7712",

           "content": "홈피 잘 꾸미셨네요! 역방문 와주세요~",

           "is_author": false,

           "created_at": "2026-11-18T12:35:00.000Z",

           "updated_at": "2026-11-18T12:35:00.000Z"

         }

       ]

     }

   - 에러 응답: 존재하지 않는 public_id인 경우 404 Not Found



2) PUT /api/hompy/me (내 미니홈피 꾸미기 수정)

   - 인증 및 미들웨어: requireAuth -> sanitizeHompy

   - Request Body:

     {

       "title": "레트로 감성 미니홈피",

       "html_content": "<div class='box'>반갑습니다</div>",

       "css_content": ".box { position: fixed; color: blue; }",

       "is_shareable": 1

     }

   - SQL 처리 기준:

     * UPDATE minihompies SET title = ?, html_content = ?, css_content = ?, is_shareable = ? WHERE user_id = ?

   - Response (200 OK):

     {

       "message": "미니홈피가 저장되었습니다.",

       "hompy": {

         "title": "레트로 감성 미니홈피",

         "html_content": "<div class=\"box\">반갑습니다</div>",

         "css_content": ".box { position: relative; color: blue; }",

         "is_shareable": 1

       }

     }



3) POST /api/hompy/:publicId/clone (타인 미니홈피 디자인 내 홈피로 복제)

   - 인증: 필수 (requireAuth)

   - 검증 및 SQL 처리 기준:

     * 대상 publicId 조회 (없으면 404 Not Found)

     * 대상 user_id === req.session.user.id이면 400 Bad Request ("본인의 미니홈피는 복제할 수 없습니다.")

     * 대상 is_shareable !== 1이면 403 Forbidden ("디자인 공유가 비활성화된 미니홈피입니다.")

     * 대상의 html_content, css_content를 정화 후 요청자 minihompies 레코드에 덮어쓰기 (본인의 title과 is_shareable 설정은 유지):

       UPDATE minihompies SET html_content = ?, css_content = ? WHERE user_id = ?

   - Response (200 OK):

     {

       "message": "디자인이 내 미니홈피에 적용되었습니다."

     }



4) POST /api/hompy/:publicId/guestbooks (방명록 작성)

   - 인증: 필수 (requireAuth)

   - Request Body:

     {

       "content": "일촌 신청하고 갑니다!"

     }

   - 검증 및 SQL 처리 기준:

     * 대상 미니홈피 존재 여부 확인 (404 Not Found)

     * content.trim().length === 0 또는 content.length > 300이면 400 Bad Request

     * idx_guestbooks_spam_check 인덱스 기반 최근 1건 조회 -> 10초 미만(429) 또는 직전 동일 내용(400) 차단

     * INSERT INTO guestbooks (minihompy_id, author_id, content) VALUES (?, ?, ?)

   - Response (201 Created):

     {

       "message": "방명록이 등록되었습니다.",

       "guestbookId": 13

     }



5) PUT /api/hompy/guestbooks/:guestbookId (방명록 수정)

   - 인증 및 권한: 필수 (requireAuth + guestbooks.author_id === req.session.user.id 검증)

   - Request Body:

     {

       "content": "수정된 방명록 내용입니다."

     }

   - Response (200 OK):

     {

       "message": "방명록이 수정되었습니다."

     }

   - 에러 응답: 잘못된 ID 형식(400), 대상 없음(404), 작성자 불일치(403)



6) DELETE /api/hompy/guestbooks/:guestbookId (방명록 삭제)

   - 인증 및 권한: 필수 (requireAuth + guestbooks.author_id === req.session.user.id 검증)

   - Response (200 OK):

     {

       "message": "방명록이 삭제되었습니다."

     }

   - 에러 응답: 잘못된 ID 형식(400), 대상 없음(404), 작성자 불일치(403)

====================================================================





7. 예외 처리 및 엣지 케이스

====================================================================

1) HTML(50KB) 또는 CSS(30KB) 바이트 용량 초과

   - 원인: 사용자가 대용량 이미지 Data URI나 과도한 코드를 붙여넣어 전송

   - 처리: server.js에서 전체 요청 본문 200KB 초과 시 413 Payload Too Large로 1차 차단하고, sanitizer.js에서 UTF-8 바이트 기준으로 HTML 50KB 또는 CSS 30KB 초과 시 400 Bad Request를 반환합니다.



2) 공백만 입력된 홈피 제목 또는 방명록 내용

   - 원인: 스페이스바나 개행 문자만 입력하여 저장 요청

   - 처리: 백엔드에서 .trim().length === 0 검증으로 400 Bad Request를 반환하며, DB의 CHECK (CHAR_LENGTH(TRIM(...)) > 0) 제약 조건으로 이중 방어합니다.



3) 비공유(is_shareable = 0) 홈피에 대한 무단 복제 API 호출

   - 원인: 프론트엔드에서 복제 버튼을 숨겼더라도 악의적 사용자가 POST /api/hompy/:publicId/clone 엔드포인트를 직접 호출

   - 처리: 서버에서 대상 레코드의 is_shareable === 1 여부를 반드시 재확인하고 0일 경우 403 Forbidden을 반환합니다.



4) 공유 설정(is_shareable)에 비정상 데이터 타입 전송

   - 원인: 클라이언트가 boolean(true/false), 숫자(1/0), 문자열 등 다양한 형태로 전송

   - 처리: 백엔드에서 (is_shareable === true || is_shareable === 1 || is_shareable === '1')인 경우에만 1로 정규화하고, 그 외 모든 값은 안전하게 기본값 0(OFF)으로 처리합니다.



5) 방명록 본문 내 <script> 태그 및 SQL 주입문 입력

   - 원인: 방명록에 악성 스크립트나 SQL 구문을 입력하여 등록

   - 처리: 방명록은 커스텀 HTML 영역이 아닌 순수 텍스트 영역이므로 Prepared Statement(? 바인딩)로 원본 문자열을 안전하게 DB에 저장하고, 프론트엔드(api.js)에서 HTML 특수문자를 이스케이프해 텍스트 그대로 출력합니다.



6) 내부 식별자(users.id, minihompies.user_id) 노출 방지

   - 원인: API 응답에 내부 PK인 user_id나 author_id가 포함될 경우 내부 구조 유추 가능

   - 처리: API 응답 JSON에는 공개 식별자인 owner_public_id와 author_public_id만 포함하고 내부 숫자 ID는 제외합니다.

====================================================================





8. 완료 기준 (Acceptance Criteria — 백엔드 검증 기준)

====================================================================

[ ] 비로그인 상태에서 GET /api/hompy/:publicId 호출 시 대상의 미니홈피 HTML/CSS와 방명록 목록이 200 OK로 정상 조회된다.

[ ] PUT /api/hompy/me로 <script>, on* 이벤트, @import, position: fixed가 포함된 코드를 전송하면 위험 요소는 제거되고 position: fixed는 position: relative로 치환되어 DB에 저장된다.

[ ] HTML 50KB 또는 CSS 30KB를 초과하거나 제목이 공백만 포함된 수정 요청은 400 Bad Request로 거부된다.

[ ] is_shareable = 0인 홈피에 POST /api/hompy/:publicId/clone 요청 시 403 Forbidden이 반환되며, is_shareable = 1인 홈피는 로그인한 타인의 minihompies 코드로 정상 복제된다.

[ ] 동일 홈피에 10초 이내 방명록 연속 등록 시 429 Too Many Requests가 반환되고, 직전과 동일한 내용 등록 시 400 Bad Request로 차단된다.

[ ] 방명록 수정·삭제는 작성자 본인(author_id === session.user.id)에게만 허용되며, 타인 요청 시 403 Forbidden이 반환된다.

====================================================================