let currentUser = null; // { publicId, loginCode }
let activeTag = '자유';
let currentPosts = [];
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

function formatDate(dateStr) {
  if (!dateStr) return '';
  const d = new Date(dateStr);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  const hh = String(d.getHours()).padStart(2, '0');
  const min = String(d.getMinutes()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd} ${hh}:${min}`;
}

// 모달 닫기 버튼 연결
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
      const login_code = document.getElementById('login-code-field').value.trim();
      const password = document.getElementById('login-pw-field').value;

      try {
        const res = await Api.request('/api/auth/login', {
          method: 'POST',
          body: JSON.stringify({ login_code, password })
        });
        currentUser = {
          publicId: res.user.public_id,
          loginCode: res.user.login_code
        };
        renderHeader();
      } catch (err) {
        alert(err.message);
      }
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
      try {
        await Api.request('/api/auth/logout', { method: 'POST' });
      } catch (err) {
        console.error(err);
      }
      currentUser = null;
      renderHeader();
    });
  }
}

// 2. 홈피 생성 모달 UI (백엔드 /api/auth/generate-code & /api/auth/register 연동)
document.getElementById('btn-open-create-modal').addEventListener('click', async () => {
  document.getElementById('issued-login-code').value = '발급 중...';
  document.getElementById('issued-public-id').value = '발급 중...';
  document.getElementById('issued-code-warning').textContent = '';
  document.getElementById('create-password').value = '';
  openModal('modal-create-account');

  try {
    const res = await Api.request('/api/auth/generate-code', { method: 'POST' });
    document.getElementById('issued-login-code').value = res.login_code;
    document.getElementById('issued-public-id').value = res.public_id;
    document.getElementById('issued-code-warning').textContent =
      `⚠ ${res.warning || '식별코드 유실 시 계정 찾기 불가능'}`;
  } catch (err) {
    alert(err.message);
    closeModal('modal-create-account');
  }
});

document.getElementById('btn-copy-issued-code').addEventListener('click', () => {
  const code = document.getElementById('issued-login-code').value;
  if (!code || code === '발급 중...') return;
  copyTextToClipboard(code, `식별코드가 복사되었습니다.\n${code}`);
});

document.getElementById('btn-complete-create').addEventListener('click', async () => {
  const login_code = document.getElementById('issued-login-code').value;
  const public_id = document.getElementById('issued-public-id').value;
  const password = document.getElementById('create-password').value.trim();

  if (!password || password.length < 4) {
    alert('비밀번호를 4자 이상 입력해 주세요.');
    return;
  }

  try {
    const res = await Api.request('/api/auth/register', {
      method: 'POST',
      body: JSON.stringify({ login_code, public_id, password })
    });
    currentUser = {
      publicId: res.user.public_id,
      loginCode: res.user.login_code
    };
    closeModal('modal-create-account');
    renderHeader();
  } catch (err) {
    alert(err.message);
  }
});

// 3. 익명 커뮤니티 게시판 UI (백엔드 /api/posts 연동)
async function loadPosts(tag) {
  try {
    const res = await Api.request(`/api/posts?tag=${encodeURIComponent(tag)}&page=1`);
    currentPosts = res.posts.map(post => ({
      id: post.id,
      tag: post.tag,
      title: post.title,
      attachHompy: Boolean(post.attach_hompy),
      authorPublicId: post.author_public_id,
      createdAt: formatDate(post.created_at)
    }));
    renderBoard();
  } catch (err) {
    alert(err.message);
  }
}

document.getElementById('tag-filter-bar').addEventListener('click', (e) => {
  if (!e.target.classList.contains('tag-tab')) return;
  document.querySelectorAll('.tag-tab').forEach(btn => btn.classList.remove('active'));
  e.target.classList.add('active');
  activeTag = e.target.dataset.tag;
  loadPosts(activeTag);
});

function renderBoard() {
  const tbody = document.getElementById('board-tbody');

  if (currentPosts.length === 0) {
    tbody.innerHTML = `
      <tr>
        <td colspan="4" style="text-align:center; padding:32px;">
          [${Security.escapeText(activeTag)}] 태그에 등록된 게시글이 없습니다.
        </td>
      </tr>
    `;
    return;
  }

  tbody.innerHTML = currentPosts.map(post => {
    const authorCell = post.attachHompy
      ? `<a href="./hompy.html?id=${encodeURIComponent(post.authorPublicId)}">${Security.escapeText(post.authorPublicId)}</a>`
      : `<span>${Security.escapeText(post.authorPublicId)}</span>`;

    return `
      <tr>
        <td><span class="tag-badge">${Security.escapeText(post.tag)}</span></td>
        <td><a class="post-title-link" data-post-id="${Security.escapeText(post.id)}">${Security.escapeText(post.title)}</a></td>
        <td>${authorCell}</td>
        <td style="font-family:var(--font-mono); font-size:12px;">${Security.escapeText(post.createdAt)}</td>
      </tr>
    `;
  }).join('');
}

document.getElementById('board-tbody').addEventListener('click', (e) => {
  const link = e.target.closest('.post-title-link');
  if (!link) return;
  openDetailModal(link.dataset.postId);
});

// 4. 게시글 상세 보기 및 수정/삭제 모달 UI
async function openDetailModal(postId) {
  try {
    const res = await Api.request(`/api/posts/${encodeURIComponent(postId)}`);
    const post = {
      id: res.post.id,
      tag: res.post.tag,
      title: res.post.title,
      content: res.post.content,
      attachHompy: Boolean(res.post.attach_hompy),
      authorPublicId: res.post.author_public_id,
      createdAt: formatDate(res.post.created_at),
      isAuthor: Boolean(res.post.is_author)
    };
    currentDetailPost = post;

    document.getElementById('detail-tag').textContent = post.tag;
    document.getElementById('detail-title').textContent = post.title;

    const authorSlot = document.getElementById('detail-author-slot');
    if (post.attachHompy) {
      authorSlot.innerHTML = `작성자: <a href="./hompy.html?id=${encodeURIComponent(post.authorPublicId)}">${Security.escapeText(post.authorPublicId)}</a>`;
    } else {
      authorSlot.innerHTML = `작성자: <strong>${Security.escapeText(post.authorPublicId)}</strong>`;
    }

    document.getElementById('detail-date').textContent = post.createdAt;
    document.getElementById('detail-content').textContent = post.content;

    const actionsDiv = document.getElementById('detail-owner-actions');
    if (post.isAuthor || (currentUser && currentUser.publicId === post.authorPublicId)) {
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
  } catch (err) {
    alert(err.message);
  }
}

document.getElementById('btn-open-write-modal').addEventListener('click', () => {
  document.getElementById('post-form-title').textContent = '글쓰기';
  document.getElementById('editing-post-id').value = '';
  document.getElementById('post-tag-select').value = activeTag;
  document.getElementById('post-title-input').value = '';
  document.getElementById('post-content-input').value = '';
  document.getElementById('post-attach-hompy').checked = true;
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
  document.getElementById('post-attach-hompy').checked = currentDetailPost.attachHompy;
  openModal('modal-post-form');
}

document.getElementById('btn-submit-post').addEventListener('click', async () => {
  const editId = document.getElementById('editing-post-id').value;
  const tag = document.getElementById('post-tag-select').value;
  const title = document.getElementById('post-title-input').value.trim();
  const content = document.getElementById('post-content-input').value.trim();
  const attach_hompy = document.getElementById('post-attach-hompy').checked;

  if (!title || !content) {
    alert('제목과 내용을 모두 입력해 주세요.');
    return;
  }

  try {
    if (editId) {
      await Api.request(`/api/posts/${encodeURIComponent(editId)}`, {
        method: 'PUT',
        body: JSON.stringify({ tag, title, content, attach_hompy })
      });
    } else {
      await Api.request('/api/posts', {
        method: 'POST',
        body: JSON.stringify({ tag, title, content, attach_hompy })
      });
    }

    closeModal('modal-post-form');
    if (activeTag !== tag) {
      activeTag = tag;
      document.querySelectorAll('.tag-tab').forEach(btn => {
        btn.classList.toggle('active', btn.dataset.tag === activeTag);
      });
    }
    await loadPosts(activeTag);
  } catch (err) {
    alert(err.message);
  }
});

async function handleDeletePost(postId) {
  if (!confirm('정말 이 게시글을 삭제하시겠습니까?')) return;

  try {
    await Api.request(`/api/posts/${encodeURIComponent(postId)}`, {
      method: 'DELETE'
    });
    closeModal('modal-post-detail');
    await loadPosts(activeTag);
  } catch (err) {
    alert(err.message);
  }
}

// 초기 실행
async function initBoardPage() {
  try {
    const meRes = await Api.request('/api/auth/me');
    if (meRes.isLoggedIn && meRes.user) {
      currentUser = {
        publicId: meRes.user.public_id,
        loginCode: meRes.user.login_code
      };
    }
  } catch (err) {
    console.error(err);
  }

  renderHeader();
  await loadPosts(activeTag);
}

initBoardPage();