const express = require('express');
const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { pool } = require('../config/db');

const router = express.Router();

// 신규 계정 발급 시 1:1로 자동 생성할 기본 미니홈피 템플릿
function buildDefaultHompy(publicId) {
  const html = `
<div class="hompy-wrap">
  <div class="hompy-header">
    <h2>✨ ${publicId}님의 미니홈피에 오신 것을 환영합니다 ✨</h2>
    <p class="today-mood">TODAY IS... 🎵 레트로 감성 충만</p>
  </div>
  <div class="hompy-body">
    <div class="profile-card">
      <div class="avatar-box">👾</div>
      <p class="bio">안녕하세요! HTML과 CSS로 나만의 공간을 꾸며보세요.</p>
    </div>
    <div class="mini-room">
      <p>우측 상단 [꾸미기] 버튼을 눌러 이 영역의 HTML/CSS를 자유롭게 수정할 수 있습니다.</p>
    </div>
  </div>
</div>`.trim();

  const css = `
.hompy-wrap {
  font-family: 'Gulim', 'Dotum', sans-serif;
  background-color: #eef3f9;
  border: 2px solid #3b5998;
  border-radius: 8px;
  padding: 20px;
  color: #222;
  min-height: 460px;
  box-sizing: border-box;
}
.hompy-header {
  border-bottom: 1px dashed #3b5998;
  padding-bottom: 10px;
  margin-bottom: 16px;
}
.hompy-header h2 {
  margin: 0 0 6px 0;
  font-size: 18px;
  color: #3b5998;
}
.today-mood {
  margin: 0;
  font-size: 12px;
  color: #555;
}
.hompy-body {
  display: flex;
  gap: 16px;
}
.profile-card {
  width: 200px;
  background: #fff;
  border: 1px solid #ccc;
  padding: 14px;
  text-align: center;
}
.avatar-box {
  font-size: 48px;
  margin-bottom: 10px;
}
.bio {
  font-size: 13px;
  line-height: 1.5;
}
.mini-room {
  flex: 1;
  background: #fff;
  border: 1px solid #ccc;
  padding: 16px;
  font-size: 13px;
  line-height: 1.6;
}`.trim();

  return { html, css };
}

// 중복 없는 랜덤 식별코드 & 공개 ID 생성
async function generateUniqueIdentifiers(conn) {
  for (let i = 0; i < 10; i++) {
    const loginCode = 'code_' + crypto.randomBytes(4).toString('hex');
    const randomNum = Math.floor(1000 + Math.random() * 9000);
    const publicId = `anon_${randomNum}`;

    const [rows] = await conn.execute(
      'SELECT id FROM users WHERE login_code = ? OR public_id = ? LIMIT 1',
      [loginCode, publicId]
    );

    if (rows.length === 0) {
      return { loginCode, publicId };
    }
  }
  throw new Error('식별 코드 생성에 실패했습니다. 다시 시도해주세요.');
}

// 1. 랜덤 식별 코드 및 공개 ID 발급
router.post('/generate-code', async (req, res, next) => {
  try {
    const { loginCode, publicId } = await generateUniqueIdentifiers(pool);
    res.json({
      success: true,
      login_code: loginCode,
      public_id: publicId,
      warning: '식별코드 유실 시 계정 찾기 불가능'
    });
  } catch (err) {
    next(err);
  }
});

// 2. 비밀번호 설정 후 계정/홈피 동시 생성 및 즉시 로그인 유지
router.post('/register', async (req, res, next) => {
  const { login_code, public_id, password } = req.body;

  if (!login_code || !public_id || !password || password.trim().length < 4) {
    return res.status(400).json({
      success: false,
      message: '식별 코드와 4자 이상의 비밀번호를 입력해주세요.'
    });
  }

  const conn = await pool.getConnection();
  try {
    await conn.beginTransaction();

    const [existing] = await conn.execute(
      'SELECT id FROM users WHERE login_code = ? OR public_id = ? LIMIT 1',
      [login_code.trim(), public_id.trim()]
    );

    if (existing.length > 0) {
      await conn.rollback();
      return res.status(409).json({
        success: false,
        message: '이미 사용된 식별 코드입니다. 코드를 다시 발급받아주세요.'
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const [userResult] = await conn.execute(
      'INSERT INTO users (login_code, public_id, password_hash) VALUES (?, ?, ?)',
      [login_code.trim(), public_id.trim(), passwordHash]
    );
    const userId = userResult.insertId;

    const defaultHompy = buildDefaultHompy(public_id.trim());
    await conn.execute(
      `INSERT INTO minihompies (user_id, title, html_content, css_content, is_shareable)
       VALUES (?, ?, ?, ?, 0)`,
      [userId, `${public_id.trim()}님의 미니홈피`, defaultHompy.html, defaultHompy.css]
    );

    await conn.commit();

    req.session.user = {
      id: userId,
      login_code: login_code.trim(),
      public_id: public_id.trim()
    };

    res.status(201).json({
      success: true,
      user: req.session.user
    });
  } catch (err) {
    await conn.rollback();
    next(err);
  } finally {
    conn.release();
  }
});

// 3. 재로그인 (식별 코드 + 비밀번호)
router.post('/login', async (req, res, next) => {
  const { login_code, password } = req.body;

  if (!login_code || !password) {
    return res.status(400).json({
      success: false,
      message: '식별 코드와 비밀번호를 모두 입력해주세요.'
    });
  }

  try {
    const [rows] = await pool.execute(
      'SELECT id, login_code, public_id, password_hash FROM users WHERE login_code = ? LIMIT 1',
      [login_code.trim()]
    );

    if (rows.length === 0) {
      return res.status(401).json({
        success: false,
        message: '식별 코드 또는 비밀번호가 일치하지 않습니다.'
      });
    }

    const user = rows[0];
    const isMatch = await bcrypt.compare(password, user.password_hash);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: '식별 코드 또는 비밀번호가 일치하지 않습니다.'
      });
    }

    req.session.user = {
      id: user.id,
      login_code: user.login_code,
      public_id: user.public_id
    };

    res.json({
      success: true,
      user: req.session.user
    });
  } catch (err) {
    next(err);
  }
});

// 4. 현재 로그인 세션 확인
router.get('/me', (req, res) => {
  if (!req.session || !req.session.user) {
    return res.json({ success: true, isLoggedIn: false, user: null });
  }
  res.json({
    success: true,
    isLoggedIn: true,
    user: req.session.user
  });
});

// 5. 로그아웃
router.post('/logout', (req, res) => {
  req.session.destroy(() => {
    res.clearCookie('retro_hompy_sid');
    res.json({ success: true });
  });
});

module.exports = router;