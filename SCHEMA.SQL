-- 1. 데이터베이스 생성 (utf8mb4 적용)
CREATE DATABASE IF NOT EXISTS minihompy_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE minihompy_db;

-- 2. 사용자 계정 테이블
CREATE TABLE users (
    id INT AUTO_INCREMENT PRIMARY KEY,
    login_code VARCHAR(30) NOT NULL UNIQUE COMMENT '재로그인용 랜덤 식별 코드',
    public_id VARCHAR(30) NOT NULL UNIQUE COMMENT '커뮤니티/방명록 노출용 공개 ID',
    password_hash VARCHAR(255) NOT NULL COMMENT 'bcrypt 해시 비밀번호',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 3. 커스텀 미니홈피 테이블 (users와 1:1 관계)
CREATE TABLE minihompies (
    id INT AUTO_INCREMENT PRIMARY KEY,
    user_id INT NOT NULL UNIQUE COMMENT '홈피 소유자 ID (1인 1홈피)',
    title VARCHAR(100) NOT NULL COMMENT '미니홈피 제목',
    html_content MEDIUMTEXT NOT NULL COMMENT 'Sanitize 처리된 HTML 코드',
    css_content MEDIUMTEXT NOT NULL COMMENT '필터링된 CSS 코드',
    is_shareable TINYINT(1) NOT NULL DEFAULT 0 COMMENT '디자인 공유 허용 여부 (기본값 OFF=0)',
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_minihompies_user
        FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 4. 커뮤니티 게시판 테이블
CREATE TABLE posts (
    id INT AUTO_INCREMENT PRIMARY KEY,
    author_id INT NOT NULL COMMENT '작성자 ID',
    tag VARCHAR(10) NOT NULL COMMENT '게시판 태그 (자유, 홈피, 질문, 토론)',
    title VARCHAR(150) NOT NULL COMMENT '게시글 제목',
    content TEXT NOT NULL COMMENT '게시글 본문',
    attach_hompy TINYINT(1) NOT NULL DEFAULT 1 COMMENT '작성자 홈피 링크 첨부 여부',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_posts_author
        FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT chk_posts_tag
        CHECK (tag IN ('자유', '홈피', '질문', '토론')),
    CONSTRAINT chk_posts_title_not_blank
        CHECK (CHAR_LENGTH(TRIM(title)) > 0),
    CONSTRAINT chk_posts_content_not_blank
        CHECK (CHAR_LENGTH(TRIM(content)) > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 5. 미니홈피 방명록 테이블
CREATE TABLE guestbooks (
    id INT AUTO_INCREMENT PRIMARY KEY,
    minihompy_id INT NOT NULL COMMENT '방문 대상 미니홈피 ID',
    author_id INT NOT NULL COMMENT '방명록 작성자 ID',
    content VARCHAR(300) NOT NULL COMMENT '방명록 내용 (최대 300자)',
    created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    CONSTRAINT fk_guestbooks_minihompy
        FOREIGN KEY (minihompy_id) REFERENCES minihompies(id) ON DELETE CASCADE,
    CONSTRAINT fk_guestbooks_author
        FOREIGN KEY (author_id) REFERENCES users(id) ON DELETE CASCADE,
    CONSTRAINT chk_guestbooks_content_not_blank
        CHECK (CHAR_LENGTH(TRIM(content)) > 0)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- 6. 조회 성능 및 방명록 도배 방지 검증용 인덱스
CREATE INDEX idx_posts_tag ON posts(tag);
CREATE INDEX idx_posts_author_id ON posts(author_id);
CREATE INDEX idx_guestbooks_minihompy_id ON guestbooks(minihompy_id);
CREATE INDEX idx_guestbooks_spam_check ON guestbooks(author_id, minihompy_id, created_at DESC);