# 익명 커뮤니티 기반 커스텀 미니홈피 (`homepy-community`) - 최종 DB PRD

## 1. 데이터베이스 기본 환경 및 공통 설계 원칙
* **데이터베이스명:** `homepy_db`
* **DBMS 및 드라이버:** MariaDB (AWS RDS 호환) / Node.js `mysql2` 드라이버 사용
* **문자셋(Charset):** `utf8mb4` (`utf8mb4_unicode_ci`) 통일 (한글 깨짐 방지 및 레트로 특수문자·이모지 완벽 지원)
* **명명 규칙:** 소문자와 언더바(`_`)를 조합한 `snake_case` 사용, 테이블명은 복수형(`users`, `posts` 등)으로 통일
* **PK / FK 표준:** 음수가 발생하지 않는 고유 번호이므로 모두 `INT UNSIGNED` 타입으로 통일

---

## 2. 테이블 간 관계 구조 (ERD)

```text
[ users (회원) ] ──(1 : 1)──▶ [ minihompies (미니홈피) ]
       │                              │
       ├──(1 : N)──▶ [ posts (게시글) ]
       │
       └──(1 : N)──▶ [ guestbooks (방명록) ] ◀──(1 : N)──┘
       
[ sessions (로그인 세션) ]  <-- express-mysql-session 모듈이 서버 실행 시 자동 생성
```

1. **회원(`users`) ↔ 미니홈피(`minihompies`) [1:1 관계]:** 회원가입 시 DB 트랜잭션을 통해 계정과 기본 미니홈피가 동시에 1개씩 생성됩니다.
2. **회원(`users`) ↔ 게시글(`posts`) [1:N 관계]:** 한 명의 회원이 여러 개의 게시글을 작성할 수 있습니다.
3. **미니홈피(`minihompies`) & 회원(`users`) ↔ 방명록(`guestbooks`) [1:N 관계]:** 하나의 미니홈피에 여러 방명록이 등록되고, 한 명의 회원이 여러 홈피에 방명록을 남길 수 있습니다.

---

## 3. 단계별 테이블 상세 명세 (최종 확정본)

### 1단계: `users` (익명 회원 계정 테이블)
개인정보 없이 랜덤 발급된 식별 코드와 공개 ID로 활동하기 위한 계정 테이블입니다.

| 컬럼명 | 데이터 타입 | 제약 조건 | 설명 |
| :--- | :--- | :--- | :--- |
| `id` | `INT UNSIGNED` | `PK`, `AUTO_INCREMENT` | 내부 시스템용 고유 번호 (외래키 연결용) |
| `login_code` | `VARCHAR(30)` | `NOT NULL`, `UNIQUE` | 재로그인용 랜덤 비공개 식별 코드 (예: `code_xxxxxxxx`) |
| `public_id` | `VARCHAR(30)` | `NOT NULL`, `UNIQUE` | 커뮤니티/방명록 노출용 공개 ID (예: `anon_1000`~`9999`) |
| `password_hash` | `VARCHAR(255)` | `NOT NULL` | `bcryptjs` 단방향 해시 암호화된 비밀번호 (원문 4자 이상) |
| `created_at` | `DATETIME` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP` | 계정 생성 일시 |

---

### 2단계: `minihompies` (커스텀 미니홈피 테이블)
회원 가입 시 1:1로 자동 생성되며, 사용자가 꾸민 HTML/CSS 코드와 공유 설정을 저장합니다.

| 컬럼명 | 데이터 타입 | 제약 조건 | 설명 |
| :--- | :--- | :--- | :--- |
| `id` | `INT UNSIGNED` | `PK`, `AUTO_INCREMENT` | 미니홈피 고유 번호 |
| `user_id` | `INT UNSIGNED` | `NOT NULL`, `UNIQUE`, `FK` | 홈피 소유자 ID (`users.id` 참조, 1인 1홈피 보장을 위해 `UNIQUE`) |
| `title` | `VARCHAR(100)` | `NOT NULL`, `CHECK` | 미니홈피 제목 (공백 제외 1~100자) |
| `html_content` | `MEDIUMTEXT` | `NOT NULL` | Sanitize 처리된 사용자 HTML 코드 (최대 50KB) |
| `css_content` | `MEDIUMTEXT` | `NOT NULL` | 보안 필터링된 사용자 CSS 코드 (최대 30KB) |
| `is_shareable` | `TINYINT(1)` | `NOT NULL`, `DEFAULT 0` | 디자인 공유 허용 여부 (`0`: OFF, `1`: ON, 기본값 OFF) |
| `created_at` | `DATETIME` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP` | 최초 생성 일시 |
| `updated_at` | `DATETIME` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | 마지막 꾸미기 수정 일시 |

---

### 3단계: `posts` (커뮤니티 게시판 테이블)
4종 태그 분류 및 선택적 익명성(내 홈피 링크 첨부 여부)을 처리하는 테이블입니다.

| 컬럼명 | 데이터 타입 | 제약 조건 | 설명 |
| :--- | :--- | :--- | :--- |
| `id` | `INT UNSIGNED` | `PK`, `AUTO_INCREMENT` | 게시글 고유 번호 |
| `author_id` | `INT UNSIGNED` | `NOT NULL`, `FK` | 작성자 ID (`users.id` 참조 - 수정/삭제 권한 검증용) |
| `tag` | `VARCHAR(10)` | `NOT NULL`, `CHECK` | 게시판 말머리 태그 (`자유`, `홈피`, `질문`, `토론` 중 택 1) |
| `title` | `VARCHAR(150)` | `NOT NULL`, `CHECK` | 게시글 제목 (공백 제외 1자 이상) |
| `content` | `TEXT` | `NOT NULL`, `CHECK` | 게시글 본문 내용 (공백 제외 1자 이상) |
| `attach_hompy` | `TINYINT(1)` | `NOT NULL`, `DEFAULT 1` | 작성자 홈피 링크 첨부 여부 (`0`: 완전 익명, `1`: 공개 ID 및 홈피 링크 노출) |
| `created_at` | `DATETIME` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP` | 작성 일시 |
| `updated_at` | `DATETIME` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | 수정 일시 |

---

### 4단계: `guestbooks` (미니홈피 방명록 테이블)
방명록 작성, 역방문 링크 제공 및 도배·스팸 방지 검증을 위한 테이블입니다.

| 컬럼명 | 데이터 타입 | 제약 조건 | 설명 |
| :--- | :--- | :--- | :--- |
| `id` | `INT UNSIGNED` | `PK`, `AUTO_INCREMENT` | 방명록 고유 번호 |
| `minihompy_id` | `INT UNSIGNED` | `NOT NULL`, `FK` | 방문 대상 미니홈피 ID (`minihompies.id` 참조) |
| `author_id` | `INT UNSIGNED` | `NOT NULL`, `FK` | 방명록 작성자 ID (`users.id` 참조 - 역방문 및 수정/삭제 권한용) |
| `content` | `VARCHAR(300)` | `NOT NULL`, `CHECK` | 방명록 내용 (공백 제외 1~300자) |
| `created_at` | `DATETIME` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP` | 작성 일시 (10초 도배 제한 검증 기준) |
| `updated_at` | `DATETIME` | `NOT NULL`, `DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP` | 수정 일시 |

---

### 5단계: `sessions` (로그인 세션 유지 테이블)
* 쿠키(`retro_hompy_sid`, 7일 유효)와 대조하여 새로고침 및 재방문 시 로그인 상태를 유지합니다.
* `express-mysql-session` 모듈 설정 시 서버가 시작되면서 DB 내에 자동으로 테이블을 생성하고 관리합니다.

---

## 4. 데이터 무결성 및 성능 최적화 규칙

1. **연쇄 삭제 (`ON DELETE CASCADE`):**
   * 회원(`users`) 삭제 시 연결된 `minihompies`, `posts`, `guestbooks` 데이터가 고아 데이터로 남지 않고 함께 정리됩니다.
2. **DB 레벨 공백 입력 차단 (`CHECK` 제약 조건):**
   * `minihompies.title`, `posts.title`, `posts.content`, `guestbooks.content` 컬럼에 `CHAR_LENGTH(TRIM(컬럼명)) > 0` 조건을 적용해 띄어쓰기만 입력되는 것을 원천 차단합니다.
3. **조회 성능 및 도배 검증용 복합 인덱스:**
   * `idx_posts_created (created_at DESC)`: 전체 게시판 최신순 페이지네이션(15개씩) 최적화
   * `idx_posts_tag_created (tag, created_at DESC)`: 태그별 필터링 + 최신순 정렬 동시 최적화
   * `idx_guestbooks_hompy_created (minihompy_id, created_at DESC)`: 특정 미니홈피 방명록 최신순 조회 최적화
   * `idx_guestbooks_spam_check (author_id, minihompy_id, created_at DESC)`: 동일 홈피 10초 연속 작성 및 직전 동일 내용 도배 방지 검증 최적화

---