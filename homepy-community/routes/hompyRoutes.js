const express = require('express');
const { pool } = require('../config/db');
const { requireAuth, checkGuestbookAuthor } = require('../middlewares/auth');
const { sanitizeHompyCode } = require('../middlewares/sanitizer');

const router = express.Router();
const GUESTBOOK_COOLDOWN_SECONDS = 10; // 연속 도배 방지 시간 제한(초)

function parseBooleanToTinyInt(value) {
  return (value === true || value === 1 || value === '1' || value === 'true') ? 1 : 0;
}

// 1. 내 미니홈피 디자인 코드 및 공유 설정(ON/OFF) 저장 (고정 경로 우선 배치)
router.put('/me', requireAuth, sanitizeHompyCode, async (req, res, next) => {
  const { title, is_shareable = false } = req.body;
  const { html_content, css_content } = req.sanitizedHompy;

  if (!title || title.trim().length === 0 || title.trim().length > 100) {
    return res.status(400).json({
      success: false,
      message: '홈피 제목은 1자 이상 100자 이내로 입력해주세요.'
    });
  }

  try {
    await pool.execute(
      `UPDATE minihompies
       SET title = ?, html_content = ?, css_content = ?, is_shareable = ?
       WHERE user_id = ?`,
      [
        title.trim(),
        html_content,
        css_content,
        parseBooleanToTinyInt(is_shareable),
        req.session.user.id
      ]
    );

    res.json({
      success: true,
      sanitized: { html_content, css_content }
    });
  } catch (err) {
    next(err);
  }
});

// 2. 특정 공개 ID의 미니홈피 및 방명록 조회 (비로그인 방문자도 조회 허용)
router.get('/:publicId', async (req, res, next) => {
  const { publicId } = req.params;
  const currentUserId = req.session?.user?.id || null;

  try {
    const [hompyRows] = await pool.execute(
      `SELECT m.id, m.user_id, m.title, m.html_content, m.css_content, m.is_shareable, m.updated_at,
              u.public_id AS owner_public_id
       FROM minihompies m
       JOIN users u ON m.user_id = u.id
       WHERE u.public_id = ? LIMIT 1`,
      [publicId]
    );

    if (hompyRows.length === 0) {
      return res.status(404).json({ success: false, message: '존재하지 않는 미니홈피입니다.' });
    }

    const hompy = hompyRows[0];
    const isOwner = Boolean(currentUserId && currentUserId === hompy.user_id);

    const [guestbooks] = await pool.execute(
      `SELECT g.id, g.content, g.created_at, g.updated_at, g.author_id,
              u.public_id AS author_public_id
       FROM guestbooks g
       JOIN users u ON g.author_id = u.id
       WHERE g.minihompy_id = ?
       ORDER BY g.created_at DESC`,
      [hompy.id]
    );

    const formattedGuestbooks = guestbooks.map((g) => ({
      id: g.id,
      content: g.content,
      author_public_id: g.author_public_id,
      created_at: g.created_at,
      updated_at: g.updated_at,
      is_author: Boolean(currentUserId && g.author_id === currentUserId)
    }));

    delete hompy.user_id;

    res.json({
      success: true,
      hompy: {
        ...hompy,
        is_shareable: Boolean(hompy.is_shareable),
        is_owner: isOwner
      },
      guestbooks: formattedGuestbooks
    });
  } catch (err) {
    next(err);
  }
});

// 3. 공유 허용(ON)된 타인 미니홈피 디자인을 내 홈피에 복제 적용
router.post('/:publicId/clone', requireAuth, async (req, res, next) => {
  const { publicId } = req.params;

  try {
    const [targetRows] = await pool.execute(
      `SELECT m.user_id, m.html_content, m.css_content, m.is_shareable
       FROM minihompies m
       JOIN users u ON m.user_id = u.id
       WHERE u.public_id = ? LIMIT 1`,
      [publicId]
    );

    if (targetRows.length === 0) {
      return res.status(404).json({ success: false, message: '대상 미니홈피를 찾을 수 없습니다.' });
    }

    const target = targetRows[0];
    if (target.user_id === req.session.user.id) {
      return res.status(400).json({ success: false, message: '본인의 미니홈피 디자인입니다.' });
    }
    if (!target.is_shareable) {
      return res.status(403).json({
        success: false,
        message: '주인장이 디자인 공유를 비활성화(OFF)한 미니홈피입니다.'
      });
    }

    await pool.execute(
      `UPDATE minihompies
       SET html_content = ?, css_content = ?
       WHERE user_id = ?`,
      [target.html_content, target.css_content, req.session.user.id]
    );

    res.json({
      success: true,
      message: '선택한 디자인이 내 미니홈피에 적용되었습니다.'
    });
  } catch (err) {
    next(err);
  }
});

// 4. 방명록 작성 (공백 금지, 300자 제한, 연속 도배 시간/중복 제한)
router.post('/:publicId/guestbooks', requireAuth, async (req, res, next) => {
  const { publicId } = req.params;
  const { content } = req.body;

  if (!content || content.trim().length === 0) {
    return res.status(400).json({
      success: false,
      message: '방명록 내용은 공백만으로 작성할 수 없습니다.'
    });
  }

  const trimmedContent = content.trim();
  if (trimmedContent.length > 300) {
    return res.status(400).json({
      success: false,
      message: '방명록은 300자 이내로 작성해주세요.'
    });
  }

  try {
    const [hompyRows] = await pool.execute(
      `SELECT m.id FROM minihompies m
       JOIN users u ON m.user_id = u.id
       WHERE u.public_id = ? LIMIT 1`,
      [publicId]
    );

    if (hompyRows.length === 0) {
      return res.status(404).json({ success: false, message: '미니홈피를 찾을 수 없습니다.' });
    }

    const minihompyId = hompyRows[0].id;
    const authorId = req.session.user.id;

    // 연속 도배 방지(시간 제한 및 직전 동일 내용 차단)
    const [recentRows] = await pool.execute(
      `SELECT content, TIMESTAMPDIFF(SECOND, created_at, NOW()) AS elapsed_sec
       FROM guestbooks
       WHERE author_id = ? AND minihompy_id = ?
       ORDER BY created_at DESC LIMIT 1`,
      [authorId, minihompyId]
    );

    if (recentRows.length > 0) {
      const lastEntry = recentRows[0];
      if (lastEntry.elapsed_sec < GUESTBOOK_COOLDOWN_SECONDS) {
        const waitSeconds = Math.max(1, GUESTBOOK_COOLDOWN_SECONDS - lastEntry.elapsed_sec);
        return res.status(429).json({
          success: false,
          message: `도배 방지를 위해 ${waitSeconds}초 후에 다시 작성해주세요.`
        });
      }
      if (lastEntry.content === trimmedContent) {
        return res.status(429).json({
          success: false,
          message: '직전에 작성한 방명록과 동일한 내용은 연속으로 등록할 수 없습니다.'
        });
      }
    }

    const [result] = await pool.execute(
      'INSERT INTO guestbooks (minihompy_id, author_id, content) VALUES (?, ?, ?)',
      [minihompyId, authorId, trimmedContent]
    );

    res.status(201).json({
      success: true,
      guestbookId: result.insertId
    });
  } catch (err) {
    next(err);
  }
});

// 5. 방명록 수정 (작성자 본인만 가능)
router.put('/guestbooks/:guestbookId', requireAuth, checkGuestbookAuthor, async (req, res, next) => {
  const guestbookId = parseInt(req.params.guestbookId, 10);
  const { content } = req.body;

  if (!content || content.trim().length === 0 || content.trim().length > 300) {
    return res.status(400).json({
      success: false,
      message: '방명록은 공백 제외 1자 이상 300자 이내여야 합니다.'
    });
  }

  try {
    await pool.execute('UPDATE guestbooks SET content = ? WHERE id = ?', [
      content.trim(),
      guestbookId
    ]);

    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

// 6. 방명록 삭제 (작성자 본인만 가능)
router.delete('/guestbooks/:guestbookId', requireAuth, checkGuestbookAuthor, async (req, res, next) => {
  const guestbookId = parseInt(req.params.guestbookId, 10);

  try {
    await pool.execute('DELETE FROM guestbooks WHERE id = ?', [guestbookId]);
    res.json({ success: true });
  } catch (err) {
    next(err);
  }
});

module.exports = router;