/**
 * 클라이언트 상태 및 데이터 레이어
 * - 백엔드(Node.js + Express + MariaDB) 연동 시 내부 함수만 fetch('/api/...')로 교체합니다.
 */
const DB_STORAGE_KEY = 'ANON_COMM_DB_FINAL_V1';
const SESSION_STORAGE_KEY = 'ANON_COMM_SESSION_ID';

const Store = {
  init() {
    if (localStorage.getItem(DB_STORAGE_KEY)) return;

    const seedData = {
      users: [
        {
          loginCode: 'BRUT-2026',
          publicId: 'raw_master',
          password: '1234',
          hompy: {
            html: `<div class="card">\n  <h1>// RAW_MASTER의 홈피</h1>\n  <p>웹 브루탈리즘 스타일로 꾸며본 미니홈피입니다.</p>\n  <p>마음에 드시면 우측 상단 <b>[내 홈피에 적용]</b> 버튼을 눌러 복제해 가세요!</p>\n</div>`,
            css: `body {\n  background-color: #FFE600;\n  display: flex;\n  justify-content: center;\n  align-items: center;\n  min-height: 380px;\n}\n.card {\n  background: #FFFFFF;\n  border: 2px solid #111111;\n  box-shadow: 4px 4px 0 #111111;\n  padding: 28px;\n  max-width: 480px;\n}`,
            isShared: true
          }
        },
        {
          loginCode: 'PINK-8841',
          publicId: 'retro_pink',
          password: '1234',
          hompy: {
            html: `<div class="retro-box">\n  <h2>★ RETRO PINK SPACE ★</h2>\n  <hr>\n  <p>CSS 몇 줄로 배경색과 박스 스타일을 바꿔보았습니다.</p>\n  <p>방명록 남겨주시면 역방문 갑니다!</p>\n</div>`,
            css: `body {\n  background-color: #FFD1DC;\n  font-family: 'Courier New', monospace;\n}\n.retro-box {\n  background: #FFF8FA;\n  border: 2px solid #111111;\n  box-shadow: 4px 4px 0 #111111;\n  padding: 24px;\n}`,
            isShared: true
          }
        }
      ],
      posts: [
        {
          id: 1001,
          tag: '자유',
          title: '회원가입 없이 식별코드 바로 발급되는 거 엄청 편하네요',
          content: '식별코드 복사해두고 로그인하니까 바로 글도 써지고 홈피도 생기네요.\n다들 방명록 놀러오세요!',
          authorPublicId: 'retro_pink',
          createdAt: '2026-11-16 10:15'
        },
        {
          id: 1002,
          tag: '홈피',
          title: '노란색 브루탈리즘 홈피 템플릿 공유합니다 (디자인 공유 ON)',
          content: '제 공개 ID 클릭해서 홈피로 들어오신 다음 상단에 [내 홈피에 적용] 버튼을 누르시면 코드가 그대로 복사됩니다.',
          authorPublicId: 'raw_master',
          createdAt: '2026-11-16 10:25'
        },
        {
          id: 1003,
          tag: '질문',
          title: '홈피 꾸밀 때 CSS에서 가운데 정렬 어떻게 하나요?',
          content: 'body에 display: flex; justify-content: center; align-items: center; 주면 깔끔하게 가운데로 옵니다!',
          authorPublicId: 'raw_master',
          createdAt: '2026-11-16 10:40'
        }
      ],
      guestbooks: [
        {
          id: 501,
          ownerPublicId: 'raw_master',
          writerPublicId: 'retro_pink',
          content: '노란 배경 강렬하고 멋지네요! 제 홈피도 놀러오세요~',
          createdAt: '2026-11-16 10:30'
        }
      ]
    };

    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(seedData));
  },

  readDB() {
    this.init();
    return JSON.parse(localStorage.getItem(DB_STORAGE_KEY));
  },

  writeDB(data) {
    localStorage.setItem(DB_STORAGE_KEY, JSON.stringify(data));
  },

  getCurrentUser() {
    const publicId = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!publicId) return null;
    const db = this.readDB();
    return db.users.find(u => u.publicId === publicId) || null;
  },

  generateCredentials() {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let prefix = '';
    for (let i = 0; i < 4; i++) {
      prefix += chars[Math.floor(Math.random() * chars.length)];
    }
    const suffix = Math.floor(1000 + Math.random() * 9000);
    return {
      loginCode: `${prefix}-${suffix}`,
      publicId: `user_${Math.floor(10000 + Math.random() * 90000)}`
    };
  },

  registerAndLogin({ loginCode, publicId, password }) {
    const db = this.readDB();
    const newUser = {
      loginCode,
      publicId,
      password,
      hompy: {
        html: `<div class="welcome">\n  <h2>${publicId}의 홈피</h2>\n  <p>상단의 <b>[꾸미기]</b> 버튼을 눌러 HTML과 CSS로 나만의 공간을 만들어보세요.</p>\n</div>`,
        css: `body {\n  background-color: #FFFFFF;\n}\n.welcome {\n  border: 2px solid #111111;\n  padding: 24px;\n}`,
        isShared: false
      }
    };
    db.users.push(newUser);
    this.writeDB(db);
    sessionStorage.setItem(SESSION_STORAGE_KEY, publicId);
    return newUser;
  },

  login(loginCode, password) {
    const db = this.readDB();
    const found = db.users.find(
      u => u.loginCode.toUpperCase() === loginCode.trim().toUpperCase() && u.password === password
    );
    if (!found) {
      throw new Error('식별코드 또는 비밀번호가 일치하지 않습니다.');
    }
    sessionStorage.setItem(SESSION_STORAGE_KEY, found.publicId);
    return found;
  },

  logout() {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  },

  getPostsByTag(tag) {
    const db = this.readDB();
    return db.posts
      .filter(p => p.tag === tag)
      .sort((a, b) => b.id - a.id);
  },

  getPostById(postId) {
    const db = this.readDB();
    return db.posts.find(p => p.id === Number(postId)) || null;
  },

  createPost({ tag, title, content }) {
    const me = this.getCurrentUser();
    if (!me) throw new Error('로그인이 필요한 기능입니다.');
    const db = this.readDB();
    const now = new Date();
    const formattedDate = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    db.posts.push({
      id: Date.now(),
      tag,
      title,
      content,
      authorPublicId: me.publicId,
      createdAt: formattedDate
    });
    this.writeDB(db);
  },

  updatePost(postId, { tag, title, content }) {
    const me = this.getCurrentUser();
    const db = this.readDB();
    const post = db.posts.find(p => p.id === Number(postId));
    if (!post || !me || post.authorPublicId !== me.publicId) {
      throw new Error('수정 권한이 없습니다.');
    }
    post.tag = tag;
    post.title = title;
    post.content = content;
    this.writeDB(db);
  },

  deletePost(postId) {
    const me = this.getCurrentUser();
    const db = this.readDB();
    const idx = db.posts.findIndex(p => p.id === Number(postId));
    if (idx === -1 || !me || db.posts[idx].authorPublicId !== me.publicId) {
      throw new Error('삭제 권한이 없습니다.');
    }
    db.posts.splice(idx, 1);
    this.writeDB(db);
  },

  getHompyData(publicId) {
    const db = this.readDB();
    const owner = db.users.find(u => u.publicId === publicId);
    if (!owner) return null;
    const guestbooks = db.guestbooks
      .filter(g => g.ownerPublicId === publicId)
      .sort((a, b) => b.id - a.id);
    return { owner, guestbooks };
  },

  saveHompy({ html, css, isShared }) {
    const me = this.getCurrentUser();
    if (!me) throw new Error('로그인이 필요한 기능입니다.');
    const db = this.readDB();
    const targetUser = db.users.find(u => u.publicId === me.publicId);
    targetUser.hompy = {
      html: Security.sanitizeHtml(html),
      css: Security.sanitizeCss(css),
      isShared: Boolean(isShared)
    };
    this.writeDB(db);
  },

  cloneHompyFrom(targetPublicId) {
    const me = this.getCurrentUser();
    if (!me) throw new Error('로그인이 필요한 기능입니다.');
    const db = this.readDB();
    const source = db.users.find(u => u.publicId === targetPublicId);
    if (!source || !source.hompy.isShared) {
      throw new Error('디자인 공유가 허용되지 않은 홈피입니다.');
    }
    const myAccount = db.users.find(u => u.publicId === me.publicId);
    myAccount.hompy.html = source.hompy.html;
    myAccount.hompy.css = source.hompy.css;
    this.writeDB(db);
  },

  addGuestbook(ownerPublicId, content) {
    const me = this.getCurrentUser();
    if (!me) throw new Error('로그인이 필요한 기능입니다.');
    const db = this.readDB();
    const now = new Date();
    const timeStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')} ${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;

    db.guestbooks.push({
      id: Date.now(),
      ownerPublicId,
      writerPublicId: me.publicId,
      content,
      createdAt: timeStr
    });
    this.writeDB(db);
  }
};