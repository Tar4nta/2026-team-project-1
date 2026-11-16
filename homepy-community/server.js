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

app.use(express.json({ limit: '200kb' }));
app.use(express.urlencoded({ extended: true }));

// AWS RDS MariaDB 세션 스토어 설정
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
      secure: false, // AWS HTTPS(SSL) 적용 후 true로 변경
      sameSite: 'lax',
      maxAge: 1000 * 60 * 60 * 24 * 7
    }
  })
);

// 정적 프론트엔드 파일 서빙
app.use(express.static(path.join(__dirname, 'public')));

// AWS 헬스체크 API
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

// 공통 에러 핸들러
app.use((err, req, res, next) => {
  console.error('[Server Error]', err);
  res.status(500).json({
    success: false,
    message: '서버 내부 오류가 발생했습니다.'
  });
});

app.listen(PORT, () => {
  console.log(`Server running on port ${PORT}`);
});