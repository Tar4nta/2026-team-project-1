const path = require('path');
const express = require('express');
const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);
require('dotenv').config();

const { pool, dbConfig } = require('./config/db');
const authRoutes = require('./routes/authRoutes');
const postRoutes = require('./routes/postRoutes');
const hompyRoutes = require('./routes/hompyRoutes');

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.set('trust proxy', 1);

// 대용량 페이로드 공격 방어 (JSON 및 폼 데이터 모두 200KB 제한)
app.use(express.json({ limit: '200kb' }));
app.use(express.urlencoded({ extended: true, limit: '200kb' }));

// AWS RDS / 로컬 MariaDB 세션 스토어 설정
const sessionStore = new MySQLStore({
  ...dbConfig,
  createDatabaseTable: true,
  schema: {
    tableName: 'sessions',
    columnNames: {
      session_id: 'session_id',
      expires: 'expires',
      data: 'data'
    }
  }
});

app.use(
  session({
    key: 'retro_hompy_sid',
    secret: process.env.SESSION_SECRET || 'fallback_dev_secret_key',
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    cookie: {
      httpOnly: true,
      secure: process.env.COOKIE_SECURE === 'true', // AWS HTTPS(SSL) 적용 시 .env에서 true로 설정
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 24 * 7 // 7일 유지
    }
  })
);

// 정적 프론트엔드 파일 서빙
app.use(express.static(path.join(__dirname, 'public')));

// AWS 헬스체크 및 DB 연결 확인 API
app.get('/api/health', async (req, res) => {
  try {
    await pool.query('SELECT 1');
    res.json({ status: 'ok', db: 'connected' });
  } catch (err) {
    res.status(500).json({ status: 'error', db: 'disconnected' });
  }
});

// 기능별 API 라우터 연결
app.use('/api/auth', authRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/hompy', hompyRoutes);

// 존재하지 않는 /api/* 경로에 대한 JSON 404 응답
app.use('/api', (req, res) => {
  res.status(404).json({
    success: false,
    message: '요청하신 API 경로를 찾을 수 없습니다.'
  });
});

// 공통 에러 핸들러
app.use((err, req, res, next) => {
  if (err.type === 'entity.too.large') {
    return res.status(413).json({
      success: false,
      message: '요청 데이터 크기가 허용 한도(200KB)를 초과했습니다.'
    });
  }

  if (err instanceof SyntaxError && err.status === 400 && 'body' in err) {
    return res.status(400).json({
      success: false,
      message: '잘못된 JSON 요청 형식입니다.'
    });
  }

  console.error('[Server Error]', err);
  res.status(500).json({
    success: false,
    message: '서버 내부 오류가 발생했습니다.'
  });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});