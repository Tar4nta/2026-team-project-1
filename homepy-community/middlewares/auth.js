const { pool } = require('../config/db');

// 1. 로그인 여부 검증
function requireAuth(req, res, next) {
  if (!req.session || !req.session.user) {
    return res.status(401).json({
      success: false,
      message: '로그인이 필요한 기능입니다.'
    });
  }
  next();
}

// 2. 게시글 작성자 본인 권한 검증
async function checkPostAuthor(req, res, next) {
  const postId = parseInt(req.params.id, 10);
  if (isNaN(postId) || postId <= 0) {
    return res.status(400).json({
      success: false,
      message: '올바르지 않은 게시글 번호입니다.'
    });
  }

  try {
    const [rows] = await pool.execute(
      'SELECT author_id FROM posts WHERE id = ? LIMIT 1',
      [postId]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: '게시글을 찾을 수 없습니다.'
      });
    }

    if (!req.session?.user || rows[0].author_id !== req.session.user.id) {
      return res.status(403).json({
        success: false,
        message: '작성자만 수정 또는 삭제할 수 있습니다.'
      });
    }

    next();
  } catch (err) {
    next(err);
  }
}

// 3. 방명록 작성자 본인 권한 검증
async function checkGuestbookAuthor(req, res, next) {
  const guestbookId = parseInt(req.params.guestbookId, 10);
  if (isNaN(guestbookId) || guestbookId <= 0) {
    return res.status(400).json({
      success: false,
      message: '올바르지 않은 방명록 번호입니다.'
    });
  }

  try {
    const [rows] = await pool.execute(
      'SELECT author_id FROM guestbooks WHERE id = ? LIMIT 1',
      [guestbookId]
    );

    if (rows.length === 0) {
      return res.status(404).json({
        success: false,
        message: '방명록을 찾을 수 없습니다.'
      });
    }

    if (!req.session?.user || rows[0].author_id !== req.session.user.id) {
      return res.status(403).json({
        success: false,
        message: '방명록 작성자만 수정 또는 삭제할 수 있습니다.'
      });
    }

    next();
  } catch (err) {
    next(err);
  }
}

module.exports = {
  requireAuth,
  checkPostAuthor,
  checkGuestbookAuthor
};