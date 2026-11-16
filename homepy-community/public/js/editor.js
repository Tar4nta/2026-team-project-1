const urlParams = new URLSearchParams(window.location.search);
const pagePublicId = urlParams.get('id');

let currentUser = null; // { publicId, loginCode }
let hompyData = null;   // { publicId, title, html, css, isShared }
let guestbookList = []; // [{ id, writerPublicId, content, isAuthor }]

function copyTextToClipboard(text, message) {
  navigator.clipboard.writeText(text).then(() => {
    alert(message);
  });
}

// 1. 상단 헤더 렌더링 (비로그인 / 로그인 상태 분기)
function renderHeader() {
  const slot = document.getElementById('header-auth-slot');
  if (!currentUser) {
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
        await loadHompyData();
      } catch (err) {
        alert(err.message);
      }
    });
  } else {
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
      alert('로그아웃되었습니다.');
      location.href = './index.html';
    });
  }
}

// 2. 홈피 및 방명록 데이터 로드 (백엔드 GET /api/hompy/:publicId 연동)
async function loadHompyData() {
  if (!pagePublicId) {
    alert('존재하지 않는 홈피입니다.');
    location.href = './index.html';
    return;
  }

  try {
    const res = await Api.request(`/api/hompy/${encodeURIComponent(pagePublicId)}`);
    hompyData = {
      publicId: res.hompy.owner_public_id,
      title: res.hompy.title,
      html: res.hompy.html_content,
      css: res.hompy.css_content,
      isShared: Boolean(res.hompy.is_shareable)
    };
    guestbookList = res.guestbooks.map(item => ({
      id: item.id,
      writerPublicId: item.author_public_id,
      content: item.content,
      isAuthor: Boolean(item.is_author)
    }));
    renderHompy();
  } catch (err) {
    alert(err.message);
    location.href = './index.html';
  }
}

// 3. 홈피 페이지 및 상단 시스템 컨트롤 바 조건부 버튼 렌더링
function renderHompy() {
  if (!hompyData) return;

  const isOwner = Boolean(currentUser && currentUser.publicId === hompyData.publicId);

  // 좌측: 홈피 타이틀 표시
  document.getElementById('hompy-title').textContent =
    hompyData.title || `${hompyData.publicId}의 홈피`;

  // 우측: 초대링크 복사버튼 + 조건부 버튼 노출
  const btnContainer = document.getElementById('hompy-control-buttons');
  let controlsHtml = `<button type="button" id="btn-copy-invite" class="btn btn-sm">초대링크 복사</button>`;

  if (isOwner) {
    controlsHtml += `<button type="button" id="btn-open-editor" class="btn btn-orange btn-sm">꾸미기</button>`;
  } else if (hompyData.isShared) {
    controlsHtml += `<button type="button" id="btn-apply-design" class="btn btn-orange btn-sm">내 홈피에 적용</button>`;
  }
  btnContainer.innerHTML = controlsHtml;

  document.getElementById('btn-copy-invite').addEventListener('click', () => {
    copyTextToClipboard(window.location.href, '초대링크가 복사되었습니다.');
  });

  const openEditorBtn = document.getElementById('btn-open-editor');
  if (openEditorBtn) {
    openEditorBtn.addEventListener('click', () => {
      document.getElementById('editor-panel').classList.add('open');
    });
  }

  const applyDesignBtn = document.getElementById('btn-apply-design');
  if (applyDesignBtn) {
    applyDesignBtn.addEventListener('click', handleApplyDesign);
  }

  // 중앙 유저 커스텀 캔버스 렌더링
  renderCanvas(hompyData.html, hompyData.css);

  // 꾸미기 에디터 입력창 동기화
  document.getElementById('input-hompy-title').value =
    hompyData.title || `${hompyData.publicId}님의 미니홈피`;
  document.getElementById('input-custom-html').value = hompyData.html || '';
  document.getElementById('input-custom-css').value = hompyData.css || '';
  document.getElementById('checkbox-share-design').checked = Boolean(hompyData.isShared);

  // 하단 방명록 렌더링
  renderGuestbookList();
}

function renderCanvas(html, css) {
  const iframe = document.getElementById('user-custom-iframe');
  iframe.srcdoc = Security.buildSandboxedSrcdoc(html, css);
}

// 4. 홈피 꾸미기 실시간 미리보기 및 저장/닫기
document.getElementById('input-custom-html').addEventListener('input', handleLivePreview);
document.getElementById('input-custom-css').addEventListener('input', handleLivePreview);

function handleLivePreview() {
  const draftHtml = document.getElementById('input-custom-html').value;
  const draftCss = document.getElementById('input-custom-css').value;
  renderCanvas(draftHtml, draftCss);
}

document.getElementById('btn-close-editor').addEventListener('click', () => {
  document.getElementById('editor-panel').classList.remove('open');
  if (!hompyData) return;
  document.getElementById('input-hompy-title').value =
    hompyData.title || `${hompyData.publicId}님의 미니홈피`;
  document.getElementById('input-custom-html').value = hompyData.html || '';
  document.getElementById('input-custom-css').value = hompyData.css || '';
  document.getElementById('checkbox-share-design').checked = Boolean(hompyData.isShared);
  renderCanvas(hompyData.html, hompyData.css);
});

document.getElementById('btn-save-editor').addEventListener('click', async () => {
  const title = document.getElementById('input-hompy-title').value.trim();
  const cleanHtml = Security.sanitizeHtml(document.getElementById('input-custom-html').value);
  const cleanCss = Security.sanitizeCss(document.getElementById('input-custom-css').value);
  const isShared = document.getElementById('checkbox-share-design').checked;

  if (!title) {
    alert('홈피 제목을 입력해 주세요.');
    return;
  }

  try {
    const res = await Api.request('/api/hompy/me', {
      method: 'PUT',
      body: JSON.stringify({
        title,
        html_content: cleanHtml,
        css_content: cleanCss,
        is_shareable: isShared
      })
    });

    hompyData = {
      ...hompyData,
      title,
      html: res.sanitized.html_content,
      css: res.sanitized.css_content,
      isShared
    };

    document.getElementById('editor-panel').classList.remove('open');
    document.getElementById('hompy-title').textContent = hompyData.title;
    renderCanvas(hompyData.html, hompyData.css);
    alert('홈피 디자인이 저장되었습니다.');
  } catch (err) {
    alert(err.message);
  }
});

// 5. 내 홈피에 적용 (비로그인 차단 및 덮어쓰기 경고창)
async function handleApplyDesign() {
  if (!currentUser) {
    alert('로그인이 필요한 기능입니다.');
    return;
  }

  const confirmed = confirm('기존 내 홈피 코드가 덮어씌워집니다.');
  if (!confirmed) return;

  try {
    const res = await Api.request(`/api/hompy/${encodeURIComponent(pagePublicId)}/clone`, {
      method: 'POST'
    });
    alert(res.message);
    location.href = `./hompy.html?id=${encodeURIComponent(currentUser.publicId)}`;
  } catch (err) {
    alert(err.message);
  }
}

// 6. 하단 방명록 작성, 수정, 삭제 및 역방문 링크
document.getElementById('guestbook-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!currentUser) {
    alert('로그인이 필요한 기능입니다.');
    return;
  }

  const input = document.getElementById('guestbook-text-input');
  const content = input.value.trim();
  if (!content) return;

  try {
    await Api.request(`/api/hompy/${encodeURIComponent(pagePublicId)}/guestbooks`, {
      method: 'POST',
      body: JSON.stringify({ content })
    });
    input.value = '';
    await loadHompyData();
  } catch (err) {
    alert(err.message);
  }
});

function renderGuestbookList() {
  const slot = document.getElementById('guestbook-list-slot');
  if (guestbookList.length === 0) {
    slot.innerHTML = `<p style="font-size:13px; margin:0;">작성된 방명록이 없습니다.</p>`;
    return;
  }

  slot.innerHTML = guestbookList.map(item => {
    const ownerActions = item.isAuthor
      ? `
        <span style="float:right; display:inline-flex; gap:4px;">
          <button type="button" class="btn btn-sm btn-edit-gb" data-gb-id="${Security.escapeText(item.id)}">수정</button>
          <button type="button" class="btn btn-orange btn-sm btn-delete-gb" data-gb-id="${Security.escapeText(item.id)}">삭제</button>
        </span>
      `
      : '';

    return `
      <div class="guestbook-item">
        <a href="./hompy.html?id=${encodeURIComponent(item.writerPublicId)}">${Security.escapeText(item.writerPublicId)}</a>
        <span style="margin-left:8px;">${Security.escapeText(item.content)}</span>
        ${ownerActions}
      </div>
    `;
  }).join('');

  // 방명록 수정 이벤트
  slot.querySelectorAll('.btn-edit-gb').forEach(btn => {
    btn.addEventListener('click', async () => {
      const gbId = btn.dataset.gbId;
      const target = guestbookList.find(g => String(g.id) === String(gbId));
      const newContent = prompt('수정할 방명록 내용을 입력하세요 (최대 300자):', target ? target.content : '');
      if (newContent === null) return;
      if (!newContent.trim()) {
        alert('공백만으로는 수정할 수 없습니다.');
        return;
      }

      try {
        await Api.request(`/api/hompy/guestbooks/${encodeURIComponent(gbId)}`, {
          method: 'PUT',
          body: JSON.stringify({ content: newContent.trim() })
        });
        await loadHompyData();
      } catch (err) {
        alert(err.message);
      }
    });
  });

  // 방명록 삭제 이벤트
  slot.querySelectorAll('.btn-delete-gb').forEach(btn => {
    btn.addEventListener('click', async () => {
      if (!confirm('방명록을 삭제하시겠습니까?')) return;
      const gbId = btn.dataset.gbId;

      try {
        await Api.request(`/api/hompy/guestbooks/${encodeURIComponent(gbId)}`, {
          method: 'DELETE'
        });
        await loadHompyData();
      } catch (err) {
        alert(err.message);
      }
    });
  });
}

// 초기 실행
async function initHompyPage() {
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
  await loadHompyData();
}

initHompyPage();