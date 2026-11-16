let currentUser = null; // 로그인 시: { publicId, loginCode }
let activeTag = '자유';
let currentPosts = [];  // [{ id, tag, title, content, authorPublicId, createdAt }]
let currentDetailPost = null;

function openModal(id) {
  document.getElementById(id).classList.add('open');
}

function closeModal(id) {
  document.getElementById(id).classList.remove('open');
}

function copyTextToClipboard(text, message) {
  navigator.clipboard.writeText(text).then(() => {
    alert(message);
  });
}

// 모달 닫기 버튼 일괄 연결
document.querySelectorAll('[data-close-modal]').forEach(btn => {
  btn.addEventListener('click', () => {
    closeModal(btn.dataset.closeModal);
  });
});

// 1. 상단 헤더 렌더링 (비로그인 / 로그인 상태 분기)
function renderHeader() {
  const slot = document.getElementById('header-auth-slot');
  const writeBtn = document.getElementById('btn-open-write-modal');

  if (!currentUser) {
    writeBtn.style.display = 'none';
    slot.innerHTML = `
      <form id="header-login-form" class="header-login-form">
        <input type="text" id="login-code-field" class="input-box" placeholder="식별코드" required />
        <input type="password" id="login-pw-field" class="input-box" placeholder="비밀번호" required />
        <button type="submit" class="btn btn-sm">로그인</button>
      </form>
    `;

    document.getElementById('header-login-form').addEventListener('submit', async (e) => {
      e.preventDefault();
      const loginCode = document.getElementById('login-code-field').value.trim();
      const password = document.getElementById('login-pw-field').value;
      // 백엔드 로그인 API 연동 영역
    });
  } else {
    writeBtn.style.display = 'inline-flex';
    slot.innerHTML = `
      <div class="header-session-bar">
        <span>내 ID: <strong>${Security.escapeText(currentUser.publicId)}</strong></span>
        <span id="btn-copy-header-code" class="copyable-code">
          식별코드: ${Security.escapeText(currentUser.loginCode)} [복사]
        </span>
        <a href="./hompy.html?id=${encodeURIComponent(currentUser.publicId)}" class="btn btn-orange btn-sm">내 홈피 입장</a>
        <button type="button" id="btn-header-logout" class="btn btn-sm">로그아웃</button>
      </div>
    `;

    document.getElementById('btn-copy-header-code').addEventListener('click', () => {
      copyTextToClipboard(currentUser.loginCode, '식별코드가 복사되었습니다.');
    });

    document.getElementById('btn-header-logout').addEventListener('click', async () => {
      // 백엔드 로그아웃 API 연동 영역
      currentUser = null;
      renderHeader();
    });
  }
}

// 2. 홈피 생성 모달 UI
document.getElementById('btn-open-create-modal').addEventListener('click', async () => {
  // 백엔드 식별코드 및 ID 발급 API 연동 영역
  document.getElementById('issued-login-code').value = '';
  document.getElementById('issued-public-id').value = '';
  document.getElementById('create-password').value = '';
  openModal('modal-create-account');
});

document.getElementById('btn-copy-issued-code').addEventListener('click', () => {
  const code = document.getElementById('issued-login-code').value;
  if (!code) return;
  copyTextToClipboard(code, `식별코드가 복사되었습니다.\n${code}`);
});

document.getElementById('btn-complete-create').addEventListener('click', async () => {
  const loginCode = document.getElementById('issued-login-code').value;
  const publicId = document.getElementById('issued-public-id').value;
  const password = document.getElementById('create-password').value.trim();

  if (!password) {
    alert('비밀번호를 입력해 주세요.');
    return;
  }

  // 백엔드 계정 생성 완료 API 연동 영역 (응답 수신 후 모달 닫기 및 renderHeader() 호출)
});

// 3. 익명 커뮤니티 게시판 UI
document.getElementById('tag-filter-bar').addEventListener('click', (e) => {
  if (!e.target.classList.contains('tag-tab')) return;
  document.querySelectorAll('.tag-tab').forEach(btn => btn.classList.remove('active'));
  e.target.classList.add('active');
  activeTag = e.target.dataset.tag;

  // 백엔드 태그별 게시글 조회 API 연동 영역
  renderBoard();
});

function renderBoard() {
  const tbody = document.getElementById('board-tbody');
  const filtered = currentPosts.filter(post => post.tag === activeTag);

  if (filtered.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4" style="text-align:center; padding:32px;">
          [${Security.escapeText(activeTag)}] 태그에 등록된 게시글이 없습니다.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = filtered.map(post => `
    <tr>
      <td><span class="tag-badge">${Security.escapeText(post.tag)}</span></td>
      <td><a class="post-title-link" data-post-id="${Security.escapeText(post.id)}">${Security.escapeText(post.title)}</a></td>
      <td><a href="./hompy.html?id=${encodeURIComponent(post.authorPublicId)}">${Security.escapeText(post.authorPublicId)}</a></td>
      <td style="font-family:var(--font-mono); font-size:12px;">${Security.escapeText(post.createdAt)}</td>
    </tr>
  `).join('');
}

document.getElementById('board-tbody').addEventListener('click', (e) => {
  const link = e.target.closest('.post-title-link');
  if (!link) return;
  openDetailModal(link.dataset.postId);
});

// 4. 게시글 상세 보기 및 수정 모달 UI
function openDetailModal(postId) {
  const post = currentPosts.find(p => String(p.id) === String(postId));
  if (!post) return;
  currentDetailPost = post;

  document.getElementById('detail-tag').textContent = post.tag;
  document.getElementById('detail-title').textContent = post.title;
  const authorLink = document.getElementById('detail-author-link');
  authorLink.textContent = post.authorPublicId;
  authorLink.href = `./hompy.html?id=${encodeURIComponent(post.authorPublicId)}`;
  document.getElementById('detail-date').textContent = post.createdAt;
  document.getElementById('detail-content').textContent = post.content;

  const actionsDiv = document.getElementById('detail-owner-actions');
  if (currentUser && currentUser.publicId === post.authorPublicId) {
    actionsDiv.innerHTML = `
      <button type="button" id="btn-edit-post" class="btn btn-sm">수정</button>
      <button type="button" id="btn-delete-post" class="btn btn-orange btn-sm">삭제</button>
    `;

    document.getElementById('btn-edit-post').addEventListener('click', switchToEditModal);
    document.getElementById('btn-delete-post').addEventListener('click', () => handleDeletePost(post.id));
  } else {
    actionsDiv.innerHTML = '';
  }

  openModal('modal-post-detail');
}

document.getElementById('btn-open-write-modal').addEventListener('click', () => {
  document.getElementById('post-form-title').textContent = '글쓰기';
  document.getElementById('editing-post-id').value = '';
  document.getElementById('post-tag-select').value = activeTag;
  document.getElementById('post-title-input').value = '';
  document.getElementById('post-content-input').value = '';
  openModal('modal-post-form');
});

function switchToEditModal() {
  if (!currentDetailPost) return;
  closeModal('modal-post-detail');

  document.getElementById('post-form-title').textContent = '게시글 수정';
  document.getElementById('editing-post-id').value = currentDetailPost.id;
  document.getElementById('post-tag-select').value = currentDetailPost.tag;
  document.getElementById('post-title-input').value = currentDetailPost.title;
  document.getElementById('post-content-input').value = currentDetailPost.content;
  openModal('modal-post-form');
}

document.getElementById('btn-submit-post').addEventListener('click', async () => {
  const editId = document.getElementById('editing-post-id').value;
  const tag = document.getElementById('post-tag-select').value;
  const title = document.getElementById('post-title-input').value.trim();
  const content = document.getElementById('post-content-input').value.trim();

  if (!title || !content) {
    alert('제목과 내용을 모두 입력해 주세요.');
    return;
  }

  // 백엔드 게시글 등록/수정 API 연동 영역
  closeModal('modal-post-form');
  renderBoard();
});

async function handleDeletePost(postId) {
  if (!confirm('정말 이 게시글을 삭제하시겠습니까?')) return;

  // 백엔드 게시글 삭제 API 연동 영역
  closeModal('modal-post-detail');
  renderBoard();
}

// 초기 렌더링
renderHeader();
renderBoard();