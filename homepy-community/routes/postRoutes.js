const express = require('express');
const { pool } = require('../config/db');
const { requireAuth, checkPostAuthor } = require('../middlewares/auth');

const router = express.Router();
const ALLOWED_TAGS = ['자유', '홈피', '질문', '토론'];

// attach_hompy 값을 안전하게 1 또는 0으로 변환하는 헬퍼
function parseAttachHompy(value) {
  if (value === undefined) return 1; // 기본값: 첨부 허용
  return (value === true || value === 1 || value === '1' || value === 'true') ? 1 : 0;
}

// 1. 게시글 목록 조회 (태그 필터링 + 페이지네이션 + 익명 ID 마스킹)
router.get('/', async (req, res, next) => {
  const { tag } = req.query;
  const page = Math.max(1, parseInt(req.query.page, 10) || 1);
  const limit = 15;
  const offset = (page - 1) * limit;

  try {
    let whereClause = '';
    const params = [];

    if (tag && ALLOWED_TAGS.includes(tag)) {
      whereClause = 'WHERE p.tag = ?';
      params.push(tag);
    }

    const [countRows] = await pool.execute(
      `SELECT COUNT(*) AS total FROM posts p ${whereClause}`,
      params
    );
    const total = countRows[0].total;

    // attach_hompy가 1일 때만 public_id 노출, 0이면 null로 가림
    const [posts] = await pool.query(
      `SELECT p.id, p.tag, p.title, p.attach_hompy, p.created_at, p.updated_at,
              CASE WHEN p.attach_hompy = 1 THEN u.public_id ELSE NULL END AS author_public_id
       FROM posts p
       JOIN users u ON p.author_id = u.id
       ${whereClause}
       ORDER BY p.created_at DESC
       LIMIT ? OFFSET ?`,
      [...params, limit, offset]
    );

    res.json({
      success: true,
      posts,
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit)
      }
    });
  } catch (err) {
    next(err);
  }
});

// 2. 게시글 상세 조회 (익명 ID 마스킹 + 본인 글 여부 확인)
router.get('/:id', async (req, res, next) => {
  const postId = parseInt(req.params.id, 10);
  if (isNaN(postId)) {
    return res.status(400).json({ success: false, message: '잘못된 게시글 번호입니다.' });
  }

  try {
    const [rows] = await pool.execute(
      `SELECT p.id, p.tag, p.title, p.content, p.attach_hompy, p.created_at, p.updated_at,
              p.author_id,
              CASE WHEN p.attach_hompy = 1 THEN u.public_id ELSE NULL END AS author_public_id
       FROM posts p
       JOIN users u ON p.author_id = u.id
       WHERE p.id = ? LIMIT 1`,
      [postId]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: '게시글을 찾을 수 없습니다.' });
    }

    const post = rows[0];
    const isAuthor = Boolean(req.session?.user && req.session.user.id === post.author_id);
    delete post.author_id;

    res.json({
      success: true,
      post: { ...post, is_author: isAuthor }
    });
  } catch (err) {
    next(err);
  }
});

// 3. 게시글 작성 (로그인 필수, 공백 차단, 태그 검증)
router.post('/', requireAuth, async (req, res, next) => {
  const { tag, title, content, attach_hompy } = req.body;

  if (!ALLOWED_TAGS.includes(tag)) {
    return res.status(400).json({
      success: false,
      message: '태그는 자유, 홈피, 질문, 토론 중 하나여야 합니다.'
    });
  }

  if (!title || title.trim().length === 0 || !content || content.trim().length === 0) {
    return res.status(400).json({
      success: false,
      message: '제목과 내용은 공백만으로 작성할 수 없습니다.'
    });
  }

  if (title.trim().length > 150) {
    return res.status(400).json({
      success: false,
      message: '제목은 150자 이내로 작성해주세요.'
    });
  }

  try {
    const [result] = await pool.execute(
      `INSERT INTO posts (author_id, tag, title, content, attach_hompy)
       VALUES (?, ?, ?, ?, ?)`,
      [
        req.session.user.id,
        tag,
        title.trim(),
        content.trim(),
        parseAttachHompy(attach_hompy)
      ]
    );

    res.status(201).json({
      success: true,
      postId: result.insertId
    });
  } catch (err) {
    next(err);
  }
});

// 4. 게시글 수정 (작성자 본인만 가능)
router.put('/:id', requireAuth, checkPostAuthor, async (req, res, next) => {
  const postId = parseInt(req.params.id, 10);
  const { tag, title, content, attach_hompy } = req.body;

  if (!ALLOWED_TAGS.includes(tag)) {
    return res.status(400).json({ success: false, message: '올바른 태그를 선택해주세요.' });
  }
  if (!title || title.trim().length === 0 || !content || content.trim().length === 0) {
    return res.status(400).json({ success: false, message: '제목과 내용은 공백을 쓸 수 없습니다.' });
  }
  if (title.trim().length > 150) {
    return res.status(400).json({ success: false, message: '제목은 150자 이내로 작성해주세요.' });
  }

  try {
    await pool.execute(
      `UPDATE posts
       SET tag = ?, title = ?, content = ?, attach_hompy = ?
       WHERE id = ?`,
      [tag, title.trim(), content.trim(), parseAttachHompy(attach_hompy), postId]
    );

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// 5. 게시글 삭제 (작성자 본인만 가능)
router.delete('/:id', requireAuth, checkPostAuthor, async (req, res, next) => {
  const postId = parseInt(req.params.id, 10);

  try {
    await pool.execute('DELETE FROM posts WHERE id = ?', [postId]);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;