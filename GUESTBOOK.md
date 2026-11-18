PRD : [미니홈피 방명록] (homepy-community)

1. 배경 및 목표
====================================================================

1.1. 기획 배경



익명 커뮤니티(homepy-community) 사용자가 타인(또는 본인)의 미니홈피에 방문하여 안부 인사와 감상을 남기고, 방명록에 표시된 작성자의 공개 ID(public_id)를 클릭해 서로의 미니홈피로 역방문할 수 있는 소통 공간이 필요합니다.



1.2. 핵심 목표 (백엔드 · DB 담당 기준)



- 미니홈피 종속 방명록 CRUD 구축: 특정 미니홈피(minihompies)에 연결된 방명록(guestbooks) 목록 조회, 작성, 수정, 삭제 REST API를 안정적으로 제공합니다.

- 역방문 및 소유권 판별 데이터 제공: 방명록 조회 시 내부 숫자 ID(author_id)는 숨기고 공개 ID(author_public_id)와 작성자 본인 여부(is_author)를 반환하여 역방문 링크와 수정·삭제 버튼 제어를 지원합니다.

- 도배 및 스팸 원천 차단: 동일 사용자가 동일 미니홈피에 10초 이내 연속 작성하거나 직전과 동일한 내용을 반복 등록하는 행위를 DB 복합 인덱스(idx_guestbooks_spam_check)와 서버 로직으로 차단합니다.

- 데이터 무결성 및 보안 확보: 공백만 포함된 입력 및 300자 초과 입력을 서버와 DB CHECK 제약 조건에서 이중 차단하고, SQL Injection 및 XSS 공격을 방어합니다.

====================================================================
2. 논리적 오류 방지 및 핵심 설계 원칙
====================================================================

기존 확정 문서(README.md, SCHEMA.SQL, PRD-DB.md, PRD-HOMPY.txt)와 방명록 세부 요구사항을 결합할 때 발생할 수 있는 6가지 논리적 모순을 다음과 같이 확정합니다.



1) 비로그인 사용자의 방명록 열람 허용 및 쓰기·수정·삭제 잠금

   - 잠재적 오류: 방명록 전체 기능을 로그인 사용자에게만 제한하면, 비로그인 방문자가 미니홈피를 열람할 때 방명록 영역이 빈 화면이나 에러로 노출됩니다.

   - 해결 원칙: 미니홈피 통합 조회(GET /api/hompy/:publicId)에 포함된 방명록 목록 조회는 비로그인 사용자에게도 전면 허용하고, 방명록 작성(POST), 수정(PUT), 삭제(DELETE)만 로그인(requireAuth) 및 작성자 본인 검증으로 잠금 처리합니다.



2) 라우터 파일 분리 금지 (routes/hompyRoutes.js 단일 통합 유지)

   - 잠재적 오류: 방명록 전용 라우터 파일(guestbookRoutes.js)을 새로 만들면 README.md에 확정된 3대 라우터 구조(authRoutes, postRoutes, hompyRoutes) 및 엔드포인트 경로(/api/hompy/...)와 어긋납니다.

   - 해결 원칙: 모든 방명록 엔드포인트는 미니홈피 라우터(routes/hompyRoutes.js) 내부에 구현하며, Express 라우터 선언 시 고정 경로(/guestbooks/:guestbookId)를 동적 경로(/:publicId)보다 먼저 등록하여 경로 충돌을 방지합니다.



3) 본인 미니홈피 방명록 작성 허용 및 수정·삭제 권한 단일화

   - 잠재적 오류: 홈피 주인장이 자신의 홈피에 공지 성격의 방명록을 남기지 못하거나, 타인이 남긴 방명록의 수정·삭제 권한 주체가 모호해질 수 있습니다.

   - 해결 원칙: README.md 정책에 따라 로그인한 사용자는 타인뿐만 아니라 본인의 미니홈피에도 방명록을 작성할 수 있습니다. 또한 방명록의 수정(PUT)과 삭제(DELETE)는 오직 해당 방명록의 작성자 본인(guestbooks.author_id === req.session.user.id)에게만 허용합니다.



4) URL 파라미터(:publicId)와 DB 외래키(minihompy_id) 매핑 처리

   - 잠재적 오류: 클라이언트는 미니홈피 주소의 공개 ID(예: anon_1024)로 방명록 작성을 요청하지만, DB guestbooks 테이블의 외래키(minihompy_id)는 minihompies.id(INT UNSIGNED)를 참조합니다.

   - 해결 원칙: POST /api/hompy/:publicId/guestbooks 실행 시 먼저 users 테이블과 minihompies 테이블을 조인해 대상 public_id에 해당하는 minihompies.id를 조회(없으면 404 Not Found)한 뒤, 해당 minihompy_id로 방명록을 저장합니다.



5) 도배 방지 규칙의 적용 범위 명확화 (작성자 + 대상 홈피 기준)

   - 잠재적 오류: 10초 작성 제한을 서비스 전체 기준으로 적용하면 여러 친구의 미니홈피를 순회하며 인사말을 남기는 정상 활동까지 차단됩니다.

   - 해결 원칙: 복합 인덱스 idx_guestbooks_spam_check (author_id, minihompy_id, created_at DESC) 설계에 맞춰 '동일 작성자(author_id)'가 '동일 미니홈피(minihompy_id)'에 남긴 직전 방명록 1건을 기준으로 10초 제한 및 동일 내용 중복을 검증합니다.



6) 방명록 본문의 순수 텍스트 처리 원칙

   - 잠재적 오류: 커스텀 HTML/CSS 꾸미기(DOMPurify) 로직을 방명록에 잘못 적용하면 방명록에 작성한 HTML 태그 예시(<marquee> 등)가 실제 태그로 렌더링되어 레이아웃이 깨집니다.

   - 해결 원칙: 방명록은 순수 텍스트 영역이므로 DOMPurify를 적용하지 않고 Prepared Statement(? 바인딩)로 원본 문자열을 그대로 DB에 저장하며, 프론트엔드(api.js)에서 HTML 특수문자를 이스케이프하여 일반 텍스트로만 출력합니다.

====================================================================
3. 작업 범위 (Scope) — 백엔드·DB vs 프론트엔드 역할 분리
====================================================================

3.1. 백엔드 & DB 담당 구현 범위 (김현진)



- 방명록 목록 조회 연동 (GET /api/hompy/:publicId 내부 처리):

  * 대상 미니홈피의 방명록 목록을 최신순(created_at DESC, id DESC)으로 조회

  * 작성자 공개 ID(author_public_id) 조인 반환 및 현재 로그인 사용자 기준 is_author 판별

- 방명록 등록 API (POST /api/hompy/:publicId/guestbooks):

  * 로그인 인증(requireAuth), 대상 홈피 존재 여부 확인, 공백 제외 1~300자 길이 검증

  * 10초 연속 작성 차단(429) 및 직전 동일 내용 도배 차단(400) 검증 후 INSERT

- 방명록 수정·삭제 API (PUT /api/hompy/guestbooks/:guestbookId, DELETE /api/hompy/guestbooks/:guestbookId):

  * 로그인 인증(requireAuth) 및 방명록 작성자 본인 소유권 검증(403 Forbidden) 후 UPDATE / DELETE



3.2. 프론트엔드 담당 연동 범위 (이주한 — API 계약 참고용)



- 미니홈피 하단 방명록 입력 폼, 목록 렌더링 및 is_author === true 항목에 대한 [수정]/[삭제] 버튼 노출 (public/hompy.html, public/js/editor.js)

- 방명록 작성자 author_public_id 클릭 시 hompy.html?id=작성자공개ID 역방문 이동 처리

- public/js/api.js 이스케이프 함수를 통한 방명록 텍스트 1차 XSS 방어 출력

====================================================================
4. 사용자 흐름 및 백엔드 처리 시퀀스 (User Flows)
====================================================================

4.1. [Flow A] 방명록 목록 열람 및 역방문 (비로그인 · 로그인 공통)



1. 홈피 접속: 사용자가 특정 미니홈피(hompy.html?id=anon_1024)에 접속하면 프론트엔드가 GET /api/hompy/anon_1024를 호출합니다.

2. 목록 반환: 백엔드는 홈피 데이터와 함께 해당 홈피의 guestbooks 목록을 최신순으로 반환합니다. 각 항목에는 author_public_id와 is_author(로그인 세션 일치 여부)가 포함됩니다.

3. 역방문 이동: 방문자 또는 홈피 주인장이 방명록에 표시된 author_public_id를 클릭하면 해당 작성자의 미니홈피로 이동합니다.



4.2. [Flow B] 방명록 작성 및 도배 방지 검증 (로그인 사용자 전용)



1. 작성 요청: 로그인 사용자가 방명록 내용(1~300자)을 입력하고 등록을 누르면 POST /api/hompy/:publicId/guestbooks가 호출됩니다.

2. 유효성 및 도배 검증: 백엔드는 대상 미니홈피 존재 여부와 입력 길이를 검증한 뒤, 해당 작성자가 이 홈피에 남긴 가장 최근 방명록 1건을 조회해 10초 경과 여부와 내용 중복 여부를 검사합니다.

3. 저장 완료: 모든 검증을 통과하면 guestbooks 테이블에 새 레코드를 INSERT 하고 201 Created를 반환합니다.



4.3. [Flow C] 방명록 수정 및 삭제 (작성자 본인 전용)



1. 수정 요청: 본인이 작성한 방명록의 [수정] 버튼을 눌러 내용을 변경하면 PUT /api/hompy/guestbooks/:guestbookId가 호출됩니다. 백엔드는 작성자 본인 일치 여부와 1~300자 길이를 검증한 뒤 content와 updated_at을 갱신합니다.

2. 삭제 요청: 본인이 작성한 방명록의 [삭제] 버튼을 누르면 DELETE /api/hompy/guestbooks/:guestbookId가 호출됩니다. 백엔드는 작성자 본인 일치 여부를 검증한 뒤 해당 레코드를 삭제합니다.

====================================================================
5. 백엔드 검증 및 도배·스팸 방지 로직 명세
====================================================================

5.1. 입력 데이터 유효성 검증 (Validation)



- guestbookId 파라미터 검증 (PUT, DELETE):

  * 양의 정수(/^\d+$/)가 아닌 경우 DB 조회 전 즉시 400 Bad Request("유효하지 않은 방명록 번호입니다.") 반환

- content 본문 검증 (POST, PUT):

  * typeof content !== 'string' 또는 content.trim().length === 0인 경우 400 Bad Request("방명록 내용을 입력해 주세요.") 반환

  * content.length > 300인 경우 400 Bad Request("방명록은 최대 300자까지 작성할 수 있습니다.") 반환 (DB VARCHAR(300) 규격 일치)



5.2. 도배 및 스팸 방지 알고리즘 (POST /api/hompy/:publicId/guestbooks)



대상 미니홈피의 minihompy_id를 확보한 후, 복합 인덱스 idx_guestbooks_spam_check (author_id, minihompy_id, created_at DESC)를 타는 아래 쿼리로 직전 작성 이력 1건을 조회합니다.



- 조회 쿼리:

  SELECT content, TIMESTAMPDIFF(SECOND, created_at, NOW()) AS diff_seconds

  FROM guestbooks

  WHERE author_id = ? AND minihompy_id = ?

  ORDER BY created_at DESC, id DESC

  LIMIT 1



- 검증 규칙:

  1) 10초 쿨다운 검증: 조회된 레코드가 존재하고 diff_seconds < 10인 경우

     -> 429 Too Many Requests ("방명록은 10초에 한 번만 작성할 수 있습니다.") 반환

  2) 직전 동일 내용 검증: 조회된 레코드가 존재하고 latest.content.trim() === content.trim()인 경우

     -> 400 Bad Request ("직전에 작성한 내용과 동일한 방명록은 연속으로 등록할 수 없습니다.") 반환

====================================================================





6. 데이터베이스 스키마 및 REST API 명세

====================================================================

6.1. 데이터베이스 스키마 (homepy_db.guestbooks, utf8mb4 / InnoDB)



[guestbooks 테이블 - 미니홈피 방명록]

- id: INT UNSIGNED AUTO_INCREMENT PRIMARY KEY — 방명록 고유 번호

- minihompy_id: INT UNSIGNED NOT NULL — 방문 대상 미니홈피 ID (FK -> minihompies.id, ON DELETE CASCADE)

- author_id: INT UNSIGNED NOT NULL — 방명록 작성자 ID (FK -> users.id, ON DELETE CASCADE)

- content: VARCHAR(300) NOT NULL — 방명록 내용 (CHECK: CHAR_LENGTH(TRIM(content)) > 0, 공백 제외 1~300자)

- created_at: DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP — 작성 일시

- updated_at: DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP — 수정 일시



[적용 인덱스]

- idx_guestbooks_hompy_created (minihompy_id, created_at DESC): 특정 미니홈피의 방명록 최신순 목록 조회 최적화

- idx_guestbooks_spam_check (author_id, minihompy_id, created_at DESC): 동일 작성자·동일 홈피 기준 10초 제한 및 중복 내용 검증 최적화



6.2. 방명록 REST API 엔드포인트 (routes/hompyRoutes.js, Base URL: /api/hompy)



* 라우터 등록 순서 주의: /guestbooks/:guestbookId 경로는 /:publicId 경로보다 반드시 위쪽에 정의합니다.



1) 방명록 목록 조회 (GET /api/hompy/:publicId 응답 내 포함)

   - 인증: 불필요 (Public — 세션이 있으면 req.session.user.id === g.author_id로 is_author 판별)

   - SQL 처리 기준:

     SELECT g.id, g.author_id, g.content, g.created_at, g.updated_at, u.public_id AS author_public_id

     FROM guestbooks g

     INNER JOIN users u ON g.author_id = u.id

     WHERE g.minihompy_id = ?

     ORDER BY g.created_at DESC, g.id DESC

   - 응답 데이터 구조 (GET /api/hompy/:publicId의 guestbooks 배열 항목):

     {

       "id": 12,

       "author_public_id": "anon_7712",

       "content": "홈피 너무 예쁘게 꾸미셨네요! 역방문 와주세요~",

       "is_author": true,

       "created_at": "2026-11-18T12:35:00.000Z",

       "updated_at": "2026-11-18T12:35:00.000Z"

     }



2) POST /api/hompy/:publicId/guestbooks (방명록 작성)

   - 인증: 필수 (requireAuth)

   - Request Body:

     {

       "content": "일촌 신청하고 갑니다! 제 홈피도 놀러오세요~"

     }

   - SQL 처리 기준:

     * 대상 미니홈피 ID 조회:

       SELECT m.id AS minihompy_id FROM minihompies m INNER JOIN users u ON m.user_id = u.id WHERE u.public_id = ?

     * 도배 방지 검증 후 등록:

       INSERT INTO guestbooks (minihompy_id, author_id, content) VALUES (?, ?, ?)

   - Response (201 Created):

     {

       "message": "방명록이 등록되었습니다.",

       "guestbookId": 13

     }

   - 에러 응답:

     * 미로그인: 401 Unauthorized

     * 대상 미니홈피 없음: 404 Not Found

     * 공백 입력 또는 300자 초과: 400 Bad Request

     * 10초 이내 연속 작성: 429 Too Many Requests

     * 직전 동일 내용 반복 등록: 400 Bad Request



3) PUT /api/hompy/guestbooks/:guestbookId (방명록 수정)

   - 인증 및 권한: 필수 (requireAuth + 작성자 본인 일치 검증)

   - Request Body:

     {

       "content": "오타가 있어서 수정했습니다! 좋은 하루 되세요~"

     }

   - SQL 처리 기준:

     * 소유권 확인: SELECT author_id FROM guestbooks WHERE id = ?

     * 수정 실행: UPDATE guestbooks SET content = ? WHERE id = ?

   - Response (200 OK):

     {

       "message": "방명록이 수정되었습니다."

     }

   - 에러 응답:

     * 잘못된 guestbookId 형식 또는 공백/300자 초과: 400 Bad Request

     * 미로그인: 401 Unauthorized

     * 타인의 방명록 수정 시도: 403 Forbidden ("본인이 작성한 방명록만 수정할 수 있습니다.")

     * 존재하지 않는 방명록: 404 Not Found



4) DELETE /api/hompy/guestbooks/:guestbookId (방명록 삭제)

   - 인증 및 권한: 필수 (requireAuth + 작성자 본인 일치 검증)

   - SQL 처리 기준:

     * 소유권 확인: SELECT author_id FROM guestbooks WHERE id = ?

     * 삭제 실행: DELETE FROM guestbooks WHERE id = ?

   - Response (200 OK):

     {

       "message": "방명록이 삭제되었습니다."

     }

   - 에러 응답:

     * 잘못된 guestbookId 형식: 400 Bad Request

     * 미로그인: 401 Unauthorized

     * 타인의 방명록 삭제 시도: 403 Forbidden ("본인이 작성한 방명록만 삭제할 수 있습니다.")

     * 존재하지 않는 방명록: 404 Not Found

====================================================================
7. 예외 처리 및 엣지 케이스
====================================================================

1) 공백 또는 줄바꿈만 입력된 방명록 전송

   - 원인: 사용자가 스페이스바나 엔터키만 입력하여 등록 또는 수정 요청

   - 처리: 백엔드에서 content.trim().length === 0 검증으로 400 Bad Request를 반환하며, DB의 CHECK (CHAR_LENGTH(TRIM(content)) > 0) 제약 조건으로 이중 방어합니다.



2) 300자 초과 텍스트(이모지 포함) 입력

   - 원인: UTF-8 환경에서 이모지나 장문의 텍스트를 300자 이상 붙여넣기

   - 처리: JavaScript의 content.length > 300(또는 Array.from(content).length > 300)으로 DB VARCHAR(300) 길이를 초과하기 전에 400 Bad Request로 사전 차단하여 DB Truncation 에러를 방지합니다.



3) 존재하지 않는 미니홈피(public_id)에 방명록 작성 시도

   - 원인: 잘못된 URL 파라미터로 POST /api/hompy/anon_9999/guestbooks 호출

   - 처리: 대상 미니홈피 조회 결과가 없으면 INSERT 전에 즉시 404 Not Found("존재하지 않는 미니홈피입니다.")를 반환합니다.



4) 타인 방명록에 대한 무단 수정·삭제 API 직접 호출

   - 원인: 다른 사용자가 개발자 도구 등으로 PUT/DELETE /api/hompy/guestbooks/:guestbookId를 직접 호출

   - 처리: 세션의 req.session.user.id와 DB의 guestbooks.author_id를 대조하여 불일치 시 403 Forbidden을 반환합니다.



5) 방명록 본문 내 <script> 태그 및 SQL 주입문 입력

   - 원인: 방명록 내용에 <script>alert(1)</script> 또는 '; DROP TABLE guestbooks; -- 입력

   - 처리: Prepared Statement(? 바인딩)로 쿼리 구조 변조 없이 텍스트 그대로 저장하고, 조회 시 author_id(내부 PK)는 제외한 채 응답하며 프론트엔드(api.js)에서 이스케이프해 일반 문자열로 표시합니다.

====================================================================





8. 완료 기준 (Acceptance Criteria — 백엔드 검증 기준)

====================================================================

[ ] 비로그인 상태에서 GET /api/hompy/:publicId 호출 시 대상 홈피의 방명록 목록이 최신순으로 조회되며, 작성자의 author_public_id가 정상 반환된다.

[ ] 비로그인 상태에서 방명록 작성·수정·삭제 API 호출 시 401 Unauthorized가 반환된다.

[ ] 로그인 사용자가 타인 또는 본인의 미니홈피에 공백 제외 1~300자 방명록을 등록하면 201 Created와 함께 DB에 저장된다.

[ ] 동일 사용자가 동일 미니홈피에 10초 이내 연속 등록 시 429 Too Many Requests가 반환되고, 10초 경과 후라도 직전과 동일한 내용 등록 시 400 Bad Request로 차단된다.

[ ] 방명록 수정(PUT)과 삭제(DELETE)는 작성자 본인(author_id === session.user.id)에게만 허용되며, 타인 요청 시 403 Forbidden이 반환된다.

====================================================================