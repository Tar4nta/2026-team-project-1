const sanitizeHtml = require('sanitize-html');

const MAX_HTML_LENGTH = 50000; // 50KB
const MAX_CSS_LENGTH = 30000;  // 30KB

function sanitizeHompyCode(req, res, next) {
  const { html_content = '', css_content = '' } = req.body;

  if (typeof html_content !== 'string' || typeof css_content !== 'string') {
    return res.status(400).json({
      success: false,
      message: 'HTML과 CSS 코드는 문자열 형식이어야 합니다.'
    });
  }

  if (html_content.length > MAX_HTML_LENGTH || css_content.length > MAX_CSS_LENGTH) {
    return res.status(400).json({
      success: false,
      message: '코드 용량이 허용 한도(HTML 50KB, CSS 30KB)를 초과했습니다.'
    });
  }

  // 1. HTML 정제: script, iframe, object 및 on* 인라인 이벤트 제거
  const cleanHtml = sanitizeHtml(html_content, {
    allowedTags: [
      'div', 'span', 'p', 'br', 'hr',
      'h1', 'h2', 'h3', 'h4', 'h5', 'h6',
      'strong', 'b', 'em', 'i', 'u', 's', 'del', 'mark', 'small',
      'ul', 'ol', 'li', 'dl', 'dt', 'dd',
      'table', 'thead', 'tbody', 'tfoot', 'tr', 'th', 'td',
      'a', 'img', 'blockquote', 'pre', 'code', 'marquee', 'center'
    ],
    allowedAttributes: {
      '*': ['class', 'id', 'style', 'title', 'align'],
      'a': ['href', 'target', 'rel'],
      'img': ['src', 'alt', 'width', 'height'],
      'marquee': ['direction', 'scrollamount', 'behavior']
    },
    allowedSchemes: ['http', 'https'],
    allowedSchemesByTag: {
      img: ['http', 'https']
    },
    disallowedTagsMode: 'discard'
  });

  // 2. CSS 정제: 스크립트 실행 패턴 및 전체 화면 침범(fixed 등) 차단
  const cleanCss = css_content
    .replace(/<\/style/gi, '')
    .replace(/@import\s+[^;]+;?/gi, '')
    .replace(/expression\s*\([^)]*\)/gi, '')
    .replace(/behavior\s*:[^;]+;?/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/position\s*:\s*fixed/gi, 'position: relative');

  req.sanitizedHompy = {
    html_content: cleanHtml,
    css_content: cleanCss
  };

  next();
}

module.exports = { sanitizeHompyCode };