-- 1. 사용자 계정 테이블
CREATE TABLE users (
    id SERIAL PRIMARY KEY,
    login_code VARCHAR(30) NOT NULL UNIQUE,
    public_id VARCHAR(30) NOT NULL UNIQUE,
    password_hash VARCHAR(255) NOT NULL,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 2. 커스텀 미니홈피 테이블 (users와 1:1 관계)
CREATE TABLE minihompies (
    id SERIAL PRIMARY KEY,
    user_id INTEGER NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
    title VARCHAR(100) NOT NULL,
    html_content TEXT NOT NULL DEFAULT '',
    css_content TEXT NOT NULL DEFAULT '',
    is_shareable BOOLEAN NOT NULL DEFAULT FALSE,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 3. 커뮤니티 게시판 테이블
CREATE TABLE posts (
    id SERIAL PRIMARY KEY,
    author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    tag VARCHAR(10) NOT NULL CHECK (tag IN ('자유', '홈피', '질문', '토론')),
    title VARCHAR(150) NOT NULL CHECK (LENGTH(TRIM(title)) > 0),
    content TEXT NOT NULL CHECK (LENGTH(TRIM(content)) > 0),
    attach_hompy BOOLEAN NOT NULL DEFAULT TRUE,
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 4. 미니홈피 방명록 테이블
CREATE TABLE guestbooks (
    id SERIAL PRIMARY KEY,
    minihompy_id INTEGER NOT NULL REFERENCES minihompies(id) ON DELETE CASCADE,
    author_id INTEGER NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    content VARCHAR(300) NOT NULL CHECK (LENGTH(TRIM(content)) > 0),
    created_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP,
    updated_at TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT CURRENT_TIMESTAMP
);

-- 조회 및 방명록 도배 방지 검증용 인덱스
CREATE INDEX idx_posts_tag ON posts(tag);
CREATE INDEX idx_posts_author_id ON posts(author_id);
CREATE INDEX idx_guestbooks_minihompy_id ON guestbooks(minihompy_id);
CREATE INDEX idx_guestbooks_spam_check ON guestbooks(author_id, minihompy_id, created_at DESC);