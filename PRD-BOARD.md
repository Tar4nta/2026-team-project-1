PRD : [게시판] (homepy-community)


1. 배경 및 목표
====================================================================
1.1. 기획 배경

익명 기반 커뮤니티(homepy-community) 내에서 사용자들이 관심 주제별로 원활하게 소통할 수 있도록 태그 형식의 게시판이 필요합니다[cite: 2, 8]. 게시글을 매개로 작성자의 커스텀 미니홈피로 자연스럽게 이동할 수 있는 커뮤니티 허브 역할을 수행합니다[cite: 2, 3, 8].

1.2. 핵심 목표

- 태그 기반 주제 분류: 자유, 홈피, 질문, 토론 4가지 말머리 태그로 게시글을 분류하여 탐색 효율을 높입니다[cite: 2, 3, 8].
- 선택적 익명성 및 홈피 연동: 게시글 작성 시 본인의 미니홈피 링크 첨부 여부를 선택할 수 있게 하여 홈피 홍보와 완전 익명 소통을 동시에 보장합니다[cite: 2, 3].
- 명확한 권한 제어: 비로그인 사용자의 열람은 허용하되 게시글 작성은 로그인 사용자에게만, 수정 및 삭제는 작성자 본인에게만 엄격히 제한합니다[cite: 2, 8].
- 보안 및 데이터 무결성 확보: 공백 입력을 차단하고, SQL Injection 및 악성 스크립트가 입력되더라도 실행되지 않고 일반 텍스트로 안전하게 저장·조회되도록 구현합니다[cite: 2, 3, 8].
====================================================================


2. 논리적 오류 방지 및 핵심 설계 원칙
====================================================================
초안(PRD-BOARD)과 확정된 README.md, PRD-DB.md, PRD-LOGIN.md를 결합할 때 발생할 수 있는 4가지 기획·구현 모순을 다음과 같이 확정합니다[cite: 1, 2, 3, 8].

1) 비로그인 사용자의 조회 권한 허용 (초안 내 '전체 기능 잠금' 모순 보완)
   - 잠재적 오류: 초안에는 로그인 전까지 게시판의 모든 기능이 잠금 처리된다고 명시되어 있으나[cite: 8], 별도 가입 절차 없이 즉각적으로 커뮤니티를 경험하게 하는 전체 서비스 목표와 충돌합니다[cite: 1, 2].
   - 해결 원칙: README.md 정책에 따라 비로그인 사용자도 게시글 목록 조회(GET /api/posts)와 본문 상세 조회(GET /api/posts/:id)는 가능하도록 열고[cite: 2], 게시글 생성(POST), 수정(PUT), 삭제(DELETE) 기능만 로그인 및 작성자 권한으로 잠금 처리합니다[cite: 2, 8].

2) 홈피 URL 직접 입력 대신 attach_hompy 토글 및 public_id 자동 연동
   - 잠재적 오류: 초안에는 작성자가 자신의 홈피 페이지 주소를 직접 넣는 흐름으로 기술되어 있으나[cite: 8], 확정된 DB 스키마(posts 테이블)에는 별도의 URL 문자열 컬럼이 없으며[cite: 3], 사용자가 URL을 직접 입력할 경우 외부 피싱 링크 삽입이나 타인 홈피 사칭 문제가 발생합니다.
   - 해결 원칙: 회원가입 트랜잭션 시 users와 minihompies 레코드가 1:1로 이미 생성되어 있으므로[cite: 1, 3], 글쓰기 UI에서는 URL 입력창 대신 [내 홈피 링크 첨부(attach_hompy)] 선택 옵션(기본값 1)을 제공합니다[cite: 2, 3]. attach_hompy = 1일 때만 users.public_id를 응답에 포함하여 프론트엔드에서 hompy.html?id=공개ID 링크를 자동 연결합니다[cite: 2, 3].

3) 완전 익명 게시글(attach_hompy = 0)의 작성자 소유권 검증 유지
   - 잠재적 오류: 홈피 링크 미첨부(0)로 작성해 화면에 작성자 ID가 숨겨진 글이라도, 작성자 본인은 추후 수정·삭제할 수 있어야 합니다[cite: 2, 3, 8].
   - 해결 원칙: DB의 posts.author_id에는 항상 작성자의 users.id를 저장하여 서버 권한 검증에 사용하되[cite: 2, 3], API 응답 JSON 직렬화 시 attach_hompy = 0인 게시글은 타인에게 public_id가 노출되지 않도록 null로 마스킹합니다[cite: 3].

4) SQL Injection 및 악성 스크립트 텍스트 보존
   - 잠재적 오류: 초안 요구사항대로 SQL 주입문이나 스크립트 태그를 입력해도 에러로 차단하지 않고 순수 텍스트 형식으로 저장·조회되어야 합니다[cite: 8].
   - 해결 원칙: 백엔드 DB 쿼리는 모두 mysql2 Prepared Statement(? 바인딩)로 처리하여 SQL 구문이 단순 문자열 데이터로만 저장되도록 하고[cite: 2], 프론트엔드(public/js/api.js, board.js)에서는 1차 XSS 이스케이프 유틸을 적용해 HTML 태그가 실행되지 않고 텍스트 그대로 출력되게 합니다[cite: 2].
====================================================================


3. 작업 범위 (Scope)
====================================================================
3.1. 이번 작업에 포함 (In-Scope)

- 전체 게시글 및 4종 태그(자유, 홈피, 질문, 토론)별 필터링 목록 조회 API (GET /api/posts) 및 최신순 페이지네이션(페이지당 15개)[cite: 2, 3, 8]
- 게시글 단건 상세 조회 API (GET /api/posts/:id) 및 작성자 본인 여부(is_author) 판별[cite: 2]
- 로그인 사용자 전용 게시글 생성 API (POST /api/posts) 및 attach_hompy 선택 처리[cite: 2, 3, 8]
- 작성자 본인 전용 게시글 수정(PUT /api/posts/:id) 및 삭제(DELETE /api/posts/:id) API[cite: 2, 8]
- 제목·본문 공백 입력 차단 검증(서버 로직 + MariaDB CHECK 제약 조건) 및 Prepared Statement 적용[cite: 2, 3, 8]

3.2. 이번 작업에서 제외 (Out-of-Scope)

- 게시글 댓글(Comments), 추천/좋아요, 조회수 집계 기능[cite: 2, 3]
- 게시글 내 이미지·첨부파일 업로드 기능[cite: 2, 3]
- 게시글 본문 내 사용자 커스텀 HTML/CSS 렌더링 (커스텀 HTML/CSS는 미니홈피 전용 기능으로 분리)[cite: 2]
====================================================================


4. 사용자 흐름 (User Flows)
====================================================================
4.1. [Flow A] 비로그인 사용자: 게시판 열람

1. 게시판 진입: 사용자가 메인 페이지(public/index.html)에 접속하면 전체 게시글 목록(1페이지, 최신순 15개)이 조회됩니다[cite: 2].
2. 태그 분류 및 페이지 이동: 상단의 태그 필터(전체, 자유, 홈피, 질문, 토론) 또는 하단 페이지 번호를 클릭하여 게시글 목록을 탐색합니다[cite: 2, 3, 8].
3. 상세 조회 및 홈피 방문: 게시글 제목을 클릭해 본문을 열람하며[cite: 2, 8], 작성자의 공개 ID가 노출된 경우 클릭하여 해당 사용자의 미니홈피(hompy.html?id=공개ID)로 이동합니다[cite: 2].
4. 쓰기 기능 잠금: 비로그인 상태에서 [글쓰기] 버튼을 클릭하면 권한이 없으므로 로그인/식별코드 발급 모달을 노출합니다[cite: 1, 2, 8].

4.2. [Flow B] 로그인 사용자: 게시글 생성

1. 작성 화면 진입: 로그인 상태의 사용자가 게시판에서 [글쓰기] 버튼을 클릭합니다[cite: 2, 8].
2. 내용 입력 및 태그 선택: 말머리 태그(자유, 홈피, 질문, 토론 중 택 1), 제목(공백 제외 1~150자), 본문 내용(공백 제외 1자 이상)을 작성합니다[cite: 3, 8].
3. 홈피 링크 첨부 설정: [내 홈피 링크 첨부] 체크박스(기본값 체크=1)를 유지하거나, 완전 익명 작성을 원할 경우 체크를 해제(0)합니다[cite: 2, 3].
4. 등록 완료: [등록] 버튼 클릭 시 서버 유효성 검증 후 DB에 저장되며, 작성된 게시글을 즉시 확인할 수 있습니다[cite: 2, 8].

4.3. [Flow C] 작성자 본인: 게시글 수정 및 삭제

1. 권한 버튼 노출: 본인이 작성한 게시글의 상세 화면에 진입하면 [수정], [삭제] 버튼이 활성화됩니다[cite: 2, 8].
2. 게시글 수정: [수정] 클릭 시 기존 태그, 제목, 본문, attach_hompy 설정값이 폼에 로드되며, 변경 후 저장 시 updated_at이 갱신됩니다[cite: 3, 8].
3. 게시글 삭제: [삭제] 클릭 시 확인 절차를 거쳐 DB에서 해당 게시글 레코드가 삭제됩니다[cite: 2, 8].
====================================================================


5. 상세 기능 및 백엔드·프론트엔드 연동 요구사항
====================================================================
5.1. 화면 구성 및 데이터 바인딩 (public/index.html, public/js/board.js)

- 게시판 목록 테이블/리스트:
  * 노출 항목: 게시글 번호(id), 말머리 태그(tag), 제목(title), 작성자(author_public_id 또는 "익명"), 작성일시(created_at)[cite: 2, 3]
  * 작성자 표시 분기: attach_hompy === 1이면 author_public_id(예: anon_1024)를 출력하고 클릭 시 hompy.html?id=공개ID로 이동시키며[cite: 2, 3], attach_hompy === 0이면 링크가 없는 "익명"으로 표시합니다[cite: 3].
- 게시글 상세 뷰:
  * 노출 항목: 태그, 제목, 작성자(홈피 이동 링크 포함), 작성일시/수정일시, 본문 내용[cite: 2, 3]
  * 버튼 제어: API 응답의 is_author === true인 경우에만 [수정], [삭제] 버튼을 렌더링합니다[cite: 2, 8].

5.2. 백엔드 미들웨어 및 보안 규칙 (middlewares/auth.js, routes/postRoutes.js)

- 인증 미들웨어 (requireAuth):
  * POST /api/posts, PUT /api/posts/:id, DELETE /api/posts/:id 요청 시 req.session.user 존재 여부를 검증합니다[cite: 1, 2]. 미로그인 시 401 Unauthorized를 반환합니다[cite: 1].
- 작성자 소유권 검증:
  * PUT /api/posts/:id, DELETE /api/posts/:id 실행 전 SELECT author_id FROM posts WHERE id = ? 쿼리로 대상 게시글을 조회합니다[cite: 2, 3].
  * 게시글이 없으면 404 Not Found, post.author_id !== req.session.user.id이면 403 Forbidden을 반환합니다[cite: 2, 3].
- 입력 데이터 검증 (Validation):
  * tag: ['자유', '홈피', '질문', '토론'] 배열 포함 여부 확인 (불일치 시 400 Bad Request)[cite: 2, 3, 8]
  * title: 문자열 타입 확인 후 title.trim().length === 0 또는 title.length > 150인 경우 400 Bad Request 반환[cite: 3, 8]
  * content: 문자열 타입 확인 후 content.trim().length === 0인 경우 400 Bad Request 반환 (전체 요청 JSON 본문은 server.js에서 200KB 이하로 제한)[cite: 2, 3, 8]
  * attach_hompy: 0 또는 1 값으로 정규화하며, 요청에 누락된 경우 DB 기본값과 동일하게 1을 적용합니다[cite: 3].
- SQL Injection & XSS 방어:
  * 모든 SELECT, INSERT, UPDATE, DELETE 쿼리에 mysql2 Prepared Statement(? 바인딩)를 전면 적용합니다[cite: 2].
  * 제목과 본문에는 DOMPurify로 태그를 삭제하지 않고 원본 문자열을 DB에 그대로 저장한 뒤, 클라이언트(public/js/api.js)에서 HTML 특수문자(<, >, &, ", ')를 이스케이프하여 순수 텍스트로 렌더링합니다[cite: 2, 8].
====================================================================


6. 시스템 아키텍처 및 API 명세
====================================================================
6.1. 데이터베이스 스키마 (homepy_db.posts, utf8mb4 / InnoDB)

[posts 테이블 - 커뮤니티 게시판]
- id: INT UNSIGNED AUTO_INCREMENT PRIMARY KEY — 게시글 고유 번호[cite: 3]
- author_id: INT UNSIGNED NOT NULL — 작성자 ID (FK -> users.id, ON DELETE CASCADE, 수정/삭제 권한 검증용)[cite: 3]
- tag: VARCHAR(10) NOT NULL — 게시판 말머리 태그 (CHECK: 자유, 홈피, 질문, 토론 중 택 1)[cite: 3]
- title: VARCHAR(150) NOT NULL — 게시글 제목 (CHECK: CHAR_LENGTH(TRIM(title)) > 0, 공백 제외 1~150자)[cite: 3]
- content: TEXT NOT NULL — 게시글 본문 내용 (CHECK: CHAR_LENGTH(TRIM(content)) > 0, 공백 제외 1자 이상)[cite: 3]
- attach_hompy: TINYINT(1) NOT NULL DEFAULT 1 — 작성자 홈피 링크 첨부 여부 (0: 완전 익명, 1: 공개 ID 및 홈피 링크 노출)[cite: 3]
- created_at: DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP — 작성 일시[cite: 3]
- updated_at: DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP — 수정 일시[cite: 3]

[적용 인덱스]
- idx_posts_created (created_at DESC): 전체 게시판 최신순 페이지네이션(15개씩) 최적화[cite: 3]
- idx_posts_tag_created (tag, created_at DESC): 태그별 필터링 + 최신순 정렬 동시 최적화[cite: 3]

6.2. 게시판 REST API 엔드포인트 (routes/postRoutes.js, Base URL: /api/posts)

1) GET /api/posts (게시글 목록 조회)
   - 인증: 불필요 (Public)[cite: 2]
   - Query Parameters:
     * tag (선택): 자유 | 홈피 | 질문 | 토론 (미전달 시 전체 목록 조회)[cite: 2, 3]
     * page (선택): 조회할 페이지 번호 (기본값 1, 페이지당 15개 고정)[cite: 2]
   - SQL 처리 기준:
     * posts p INNER JOIN users u ON p.author_id = u.id
     * CASE WHEN p.attach_hompy = 1 THEN u.public_id ELSE NULL END AS author_public_id
     * ORDER BY p.created_at DESC, p.id DESC LIMIT 15 OFFSET ?[cite: 2, 3]
   - Response (200 OK):
     {
       "posts": [
         {
           "id": 15,
           "tag": "홈피",
           "title": "새로 꾸민 미니홈피 구경 오세요",
           "attach_hompy": 1,
           "author_public_id": "anon_4829",
           "created_at": "2026-11-18T12:30:00.000Z"
         },
         {
           "id": 14,
           "tag": "자유",
           "title": "익명으로 글 남겨봅니다",
           "attach_hompy": 0,
           "author_public_id": null,
           "created_at": "2026-11-18T12:15:00.000Z"
         }
       ],
       "pagination": {
         "currentPage": 1,
         "totalPages": 2,
         "totalCount": 18,
         "limit": 15
       }
     }

2) GET /api/posts/:id (게시글 상세 조회)
   - 인증: 불필요 (Public, 단 로그인 세션이 있으면 req.session.user.id === p.author_id 비교로 is_author 산출)[cite: 2]
   - Response (200 OK):
     {
       "post": {
         "id": 15,
         "tag": "홈피",
         "title": "새로 꾸민 미니홈피 구경 오세요",
         "content": "방명록 남겨주시면 역방문 가겠습니다!",
         "attach_hompy": 1,
         "author_public_id": "anon_4829",
         "is_author": true,
         "created_at": "2026-11-18T12:30:00.000Z",
         "updated_at": "2026-11-18T12:30:00.000Z"
       }
     }
   - 에러 응답: 잘못된 ID 형식(400 Bad Request), 존재하지 않는 게시글(404 Not Found)

3) POST /api/posts (게시글 작성)
   - 인증: 필수 (requireAuth)[cite: 1, 2]
   - Request Body:
     {
       "tag": "질문",
       "title": "CSS 배경 고정 속성 질문입니다",
       "content": "미니홈피 꾸밀 때 어떤 속성을 쓰나요?",
       "attach_hompy": 1
     }
   - Response (201 Created):
     {
       "message": "게시글이 등록되었습니다.",
       "postId": 16
     }

4) PUT /api/posts/:id (게시글 수정)
   - 인증 및 권한: 필수 (requireAuth + 작성자 본인 일치 검증)[cite: 2, 8]
   - Request Body:
     {
       "tag": "질문",
       "title": "CSS 배경 속성 질문입니다 (수정)",
       "content": "해결했습니다! 감사합니다.",
       "attach_hompy": 0
     }
   - Response (200 OK):
     {
       "message": "게시글이 수정되었습니다."
     }

5) DELETE /api/posts/:id (게시글 삭제)
   - 인증 및 권한: 필수 (requireAuth + 작성자 본인 일치 검증)[cite: 2, 8]
   - Response (200 OK):
     {
       "message": "게시글이 삭제되었습니다."
     }
====================================================================


7. 예외 처리 및 엣지 케이스
====================================================================
1) 공백 또는 개행 문자만 포함된 제목·본문 전송
   - 원인: 사용자가 스페이스바나 엔터키만 입력하여 등록/수정 요청을 보냄[cite: 8]
   - 처리: 백엔드에서 .trim().length === 0 검증으로 400 Bad Request("제목과 내용은 공백만으로 작성할 수 없습니다")를 반환하며, DB CHECK 제약 조건(CHAR_LENGTH(TRIM(...)) > 0)으로 이중 차단합니다[cite: 3, 8].

2) 허용 목록 외 태그 파라미터 입력
   - 원인: URL 쿼리(?tag=공지) 또는 요청 본문(tag: "admin")에 지정된 4개 외의 값을 전송
   - 처리: ['자유', '홈피', '질문', '토론'] 화이트리스트 검증 실패 시 400 Bad Request를 반환합니다[cite: 2, 3, 8].

3) 비정상적인 페이지네이션 파라미터 (page=0, page=-5, page=abc)
   - 원인: 클라이언트의 잘못된 쿼리 스트링 요청
   - 처리: Number.isNaN(page) || page < 1인 경우 page = 1로 보정하여 OFFSET 음수 에러를 방지합니다.

4) 타인 게시글에 대한 무단 수정·삭제 API 호출
   - 원인: 로그인한 다른 사용자가 API 요청을 직접 조작하여 타인의 postId를 수정·삭제 시도
   - 처리: 세션의 user.id와 DB의 posts.author_id를 대조하여 불일치 시 403 Forbidden("본인이 작성한 게시글만 수정 및 삭제할 수 있습니다")을 반환합니다[cite: 2, 3, 8].

5) 완전 익명 게시글(attach_hompy = 0)의 작성자 정보 노출 방지
   - 원인: API 응답에 author_id나 public_id가 포함되면 프론트에서 숨기더라도 브라우저 개발자 도구로 작성자 추적이 가능함[cite: 3]
   - 처리: 백엔드 응답 객체 생성 시 author_id 필드는 절대 포함하지 않으며, attach_hompy === 0일 때 author_public_id를 null로 반환합니다[cite: 3].

6) SQL 구문 및 HTML 스크립트 문자열 입력
   - 원인: 게시글 내용에 '; DROP TABLE posts; -- 또는 <script>alert('xss')</script> 입력[cite: 8]
   - 처리: Prepared Statement(?) 바인딩으로 쿼리 구조 변조 없이 텍스트 그대로 저장하고, 조회 시 이스케이프 처리하여 작성된 문자 그대로 화면에 표시합니다[cite: 2, 8].
====================================================================


8. 완료 기준 (Acceptance Criteria)
====================================================================
[ ] 비로그인 상태에서 게시판 전체 목록 및 태그별(자유, 홈피, 질문, 토론) 목록(15개 단위 페이지네이션)과 게시글 상세 내용을 정상 조회할 수 있다[cite: 2, 3, 8].
[ ] 비로그인 상태에서 게시글 작성·수정·삭제 API 호출 시 401 Unauthorized가 반환되며, 화면에서는 로그인 모달로 안내된다[cite: 1, 2, 8].
[ ] 제목 또는 본문이 공백만으로 구성된 요청은 400 Bad Request로 거부되며, SQL 주입문이나 <script> 태그를 입력해 등록하면 오류나 스크립트 실행 없이 원본 텍스트 그대로 저장·조회된다[cite: 2, 3, 8].
[ ] attach_hompy = 1로 작성한 게시글에는 작성자의 public_id가 표시되고 클릭 시 해당 미니홈피(hompy.html?id=공개ID)로 이동하며, attach_hompy = 0인 글은 API 응답과 UI 모두 익명으로 처리된다[cite: 2, 3].
[ ] 게시글 수정과 삭제는 작성자 본인(author_id === session.user.id)에게만 허용되며, 타인 요청 시 403 Forbidden이 반환된다[cite: 2, 3, 8].
====================================================================