const urlParams = new URLSearchParams(window.location.search);
const pagePublicId = urlParams.get('id');

let currentUser = null; // 로그인 시: { publicId, loginCode }
let hompyData = pagePublicId
  ? { publicId: pagePublicId, html: '', css: '', isShared: false }
  : null;
let guestbookList = []; // [{ writerPublicId, content }]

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
      // 백엔드 로그인 API 연동 영역 (Api.request 활용)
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
      // 백엔드 로그아웃 API 연동 영역 (Api.request 활용)
      currentUser = null;
      renderHeader();
      renderHompy();
    });
  }
}

// 2. 홈피 페이지 및 상단 시스템 컨트롤 바 조건부 버튼 렌더링
function renderHompy() {
  if (!pagePublicId || !hompyData) {
    alert('존재하지 않는 홈피입니다.');
    location.href = './index.html';
    return;
  }

  const isOwner = Boolean(currentUser && currentUser.publicId === hompyData.publicId);

  // 좌측: 공개 ID의 홈피 타이틀 표시
  document.getElementById('hompy-title').textContent = `${hompyData.publicId}의 홈피`;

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

// 3. 홈피 꾸미기 실시간 미리보기 및 저장/닫기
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
  document.getElementById('input-custom-html').value = hompyData.html || '';
  document.getElementById('input-custom-css').value = hompyData.css || '';
  document.getElementById('checkbox-share-design').checked = Boolean(hompyData.isShared);
  renderCanvas(hompyData.html, hompyData.css);
});

document.getElementById('btn-save-editor').addEventListener('click', async () => {
  const cleanHtml = Security.sanitizeHtml(document.getElementById('input-custom-html').value);
  const cleanCss = Security.sanitizeCss(document.getElementById('input-custom-css').value);
  const isShared = document.getElementById('checkbox-share-design').checked;

  // 백엔드 홈피 디자인 저장 API 연동 영역 (Api.request 활용)
  hompyData = {
    ...hompyData,
    html: cleanHtml,
    css: cleanCss,
    isShared
  };

  document.getElementById('editor-panel').classList.remove('open');
  renderCanvas(hompyData.html, hompyData.css);
});

// 4. 내 홈피에 적용 (비로그인 차단 및 덮어쓰기 경고창)
async function handleApplyDesign() {
  if (!currentUser) {
    alert('로그인이 필요한 기능입니다.');
    return;
  }

  const confirmed = confirm('기존 내 홈피 코드가 덮어씌워집니다.');
  if (!confirmed) return;

  // 백엔드 코드 복제 API 연동 영역 (Api.request 활용)
}

// 5. 하단 방명록 작성 및 역방문 링크
document.getElementById('guestbook-form').addEventListener('submit', async (e) => {
  e.preventDefault();
  if (!currentUser) {
    alert('로그인이 필요한 기능입니다.');
    return;
  }

  const input = document.getElementById('guestbook-text-input');
  const content = input.value.trim();
  if (!content) return;

  // 백엔드 방명록 작성 API 연동 영역 (Api.request 활용)
  input.value = '';
  renderGuestbookList();
});

function renderGuestbookList() {
  const slot = document.getElementById('guestbook-list-slot');
  if (guestbookList.length === 0) {
    slot.innerHTML = `<p style="font-size:13px; margin:0;">작성된 방명록이 없습니다.</p>`;
    return;
  }

  slot.innerHTML = guestbookList.map(item => `
    <div class="guestbook-item">
      <a href="./hompy.html?id=${encodeURIComponent(item.writerPublicId)}">${Security.escapeText(item.writerPublicId)}</a>
      <span style="margin-left:8px;">${Security.escapeText(item.content)}</span>
    </div>
  `).join('');
}

// 초기 실행
renderHeader();
renderHompy();