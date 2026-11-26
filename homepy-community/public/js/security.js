/**
 * 프론트엔드 보안 및 코드 격리 규칙
 * 1) HTML/CSS 1차 정제 함수 (DOMParser 기반 위험 태그 및 이벤트 속성 차단)
 * 2) 샌드박스 물리적 격리용 srcdoc 생성
 * 3) 일반 텍스트 XSS 이스케이프
 */
const Security = {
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

  sanitizeCss(dirtyCss) {
    if (!dirtyCss) return '';
    return dirtyCss
      .replace(/<\/style/gi, '')
      .replace(/expression\s*\(/gi, '')
      .replace(/javascript\s*:/gi, '')
      .replace(/@import/gi, '')
      .replace(/behavior\s*:/gi, '');
  },

  buildSandboxedSrcdoc(rawHtml, rawCss) {
    const cleanHtml = this.sanitizeHtml(rawHtml);
    const cleanCss = this.sanitizeCss(rawCss);

    return `<!DOCTYPE html>
<html lang="ko">
<head>
<meta charset="UTF-8">
<style>
  body { margin: 0; padding: 24px; font-family: 'Malgun Gothic', sans-serif; color: #111111; }
  ${cleanCss}
</style>
</head>
<body>
  ${cleanHtml}
</body>
</html>`;
  },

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