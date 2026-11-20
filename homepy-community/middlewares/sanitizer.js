const createDOMPurify = require('dompurify');
const { JSDOM } = require('jsdom');

// AWS 서버 메모리 절약을 위해 JSDOM 인스턴스는 서버 시작 시 1회만 생성
const window = new JSDOM('').window;
const DOMPurify = createDOMPurify(window);

const MAX_HTML_BYTES = 50 * 1024; // 50KB
const MAX_CSS_BYTES = 30 * 1024;  // 30KB

// CSS 코드 및 HTML 인라인 style 속성에 공통으로 적용할 정제 함수
function sanitizeCssText(rawCss) {
  if (!rawCss) return '';

  return rawCss
    // 1. 주석(/* ... */)을 끼워 넣어 정규식을 우회하는 기법 차단 (예: pos/**/ition: fixed)
    .replace(/\/\*[\s\S]*?\*\//g, '')
    // 2. HTML <style> 태그 탈출 시도 차단
    .replace(/<\/?style[^>]*>/gi, '')
    // 3. CSS 16진수 이스케이프(\61 등)를 이용한 키워드 우회 차단
    .replace(/\\[0-9a-fA-F]{1,6}\s?/g, '')
    // 4. 외부 CSS 로드 및 스크립트 실행 패턴 제거
    .replace(/@import\b[^;]*;?/gi, '')
    .replace(/@charset\b[^;]*;?/gi, '')
    .replace(/expression\s*\([^)]*\)/gi, '')
    .replace(/behavior\s*:[^;]+;?/gi, '')
    .replace(/-moz-binding\s*:[^;]+;?/gi, '')
    .replace(/javascript\s*:/gi, '')
    .replace(/vbscript\s*:/gi, '')
    // 5. 전체 화면 배너 침범을 막기 위해 fixed를 relative로 강제 치환
    .replace(/position\s*:\s*fixed/gi, 'position: relative');
}

// HTML 태그 내부의 인라인 style="..." 속성도 동일하게 정제하여 우회 차단
DOMPurify.addHook('uponSanitizeAttribute', (node, data) => {
  if (data.attrName === 'style') {
    data.attrValue = sanitizeCssText(data.attrValue);
  }
});

function sanitizeHompyCode(req, res, next) {
  const { html_content = '', css_content = '' } = req.body;

  if (typeof html_content !== 'string' || typeof css_content !== 'string') {
    return res.status(400).json({
      success: false,
      message: 'HTML과 CSS 코드는 문자열 형식이어야 합니다.'
    });
  }

  // 한글(3바이트) 포함 실제 바이트(Byte) 기준으로 50KB / 30KB 한도 검증
  if (
    Buffer.byteLength(html_content, 'utf8') > MAX_HTML_BYTES ||
    Buffer.byteLength(css_content, 'utf8') > MAX_CSS_BYTES
  ) {
    return res.status(400).json({
      success: false,
      message: '코드 용량이 허용 한도(HTML 50KB, CSS 30KB)를 초과했습니다.'
    });
  }

  // 1. DOMPurify를 이용한 HTML 정제 (XSS, 이벤트 핸들러, 위험 태그 원천 차단)
  const cleanHtml = DOMPurify.sanitize(html_content, {
    ADD_TAGS: ['marquee', 'center'], // 레트로 미니홈피용 태그 허용
    FORBID_TAGS: [
      'script', 'style', 'iframe', 'frame', 'frameset',
      'object', 'embed', 'applet', 'form', 'input',
      'textarea', 'button', 'select', 'meta', 'link', 'base',
      'svg', 'math'
    ],
    ALLOW_DATA_ATTR: false
  });

  // 2. CSS 코드 정제
  const cleanCss = sanitizeCssText(css_content);

  req.sanitizedHompy = {
    html_content: cleanHtml,
    css_content: cleanCss
  };

  next();
}

module.exports = { sanitizeHompyCode };