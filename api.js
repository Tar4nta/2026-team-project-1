/**
 * fetch 공통 모듈
 * - 백엔드 API 명세 확정 후 각 화면(board.js, editor.js)에서 Api.request()를 호출합니다.
 */
const Api = {
  async request(url, options = {}) {
    const response = await fetch(url, {
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {})
      },
      ...options
    });

    const data = await response.json().catch(() => ({}));
    if (!response.ok) {
      throw new Error(data.message || '요청 처리 중 오류가 발생했습니다.');
    }
    return data;
  }
};

/**
 * 프론트엔드 보안 및 코드 격리 규칙
 */
const Security = {
  // HTML 1차 정제 함수 (DOMParser 기반 위험 태그 및 인라인 이벤트/URI 제거)
  sanitizeHtml(dirtyHtml) {
    const parser = new DOMParser();
    const doc = parser.parseFromString(dirtyHtml || '', 'text/html');

    const forbiddenTags = ['script', 'iframe', 'object', 'embed', 'form', 'link', 'meta'];
    forbiddenTags.forEach(tag => {
      doc.querySelectorAll(tag).forEach(el => el.remove());
    });

    doc.querySelectorAll('*').forEach(el => {
      Array.from(el.attributes).forEach(attr => {
        const attrName = attr.name.toLowerCase();
        const attrVal = attr.value.toLowerCase().trim();
        if (
          attrName.startsWith('on') ||
          attrVal.startsWith('javascript:') ||
          attrVal.startsWith('data:text/html')
        ) {
          el.removeAttribute(attr.name);
        }
      });
    });

    return doc.body.innerHTML;
  },

  // CSS 위험 구문 차단
  sanitizeCss(dirtyCss) {
    if (!dirtyCss) return '';
    return dirtyCss
      .replace(/<\/style/gi, '')
      .replace(/expression\s*\(/gi, '')
      .replace(/javascript\s*:/gi, '')
      .replace(/@import/gi, '')
      .replace(/behavior\s*:/gi, '');
  },

  // 샌드박스 iframe srcdoc 생성
  buildSandboxedSrcdoc(rawHtml, rawCss) {
    const cleanHtml = this.sanitizeHtml(rawHtml);
    const cleanCss = this.sanitizeCss(rawCss);

    return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<style>
  ${cleanCss}
</style>
</head>
<body>
  ${cleanHtml}
</body>
</html>`;
  },

  // 일반 텍스트 XSS 이스케이프
  escapeText(str) {
    if (str === null || str === undefined) return '';
    return String(str).replace(/[&<>"']/g, ch => ({
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;'
    }[ch]));
  }
};