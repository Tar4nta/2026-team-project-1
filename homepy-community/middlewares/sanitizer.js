const createDOMPurify = require('dompurify');
const { JSDOM } = require('jsdom');

// AWS 서버 메모리 절약을 위해 JSDOM 인스턴스는 서버 시작 시 1회만 생성
const window = new JSDOM('').window;
const DOMPurify = createDOMPurify(window);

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

  // 1. DOMPurify를 이용한 HTML 정제 (XSS 및 스크립트 원천 차단)
  const cleanHtml = DOMPurify.sanitize(html_content, {
    ADD_TAGS: ['marquee', 'center'], // 레트로 미니홈피용 태그 허용
    FORBID_TAGS: [
      'script', 'style', 'iframe', 'frame', 'frameset',
      'object', 'embed', 'applet', 'form', 'input',
      'textarea', 'button', 'select', 'meta', 'link', 'base'
    ],
    ALLOW_DATA_ATTR: false
  });

  // 2. CSS 정제: 스크립트 실행 패턴 및 전체 화면 배너 침범(fixed 등) 차단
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