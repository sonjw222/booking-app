/*
  [G-3] 리치텍스트 sanitize 지연 로딩 래퍼.

  dompurify(약 10KB gzip)를 공통 청크에서 빼기 위해 구현(lib/richTextSanitizer.ts)을
  동적 import로만 가져온다. 이 파일은 dompurify를 정적으로 import하지 않는다.

  보안 불변식:
  - 모든 호출부는 반환값이 이미 sanitize된 문자열(Promise)이다. "준비 전" 상태가
    렌더 경로에 노출되지 않는다: sanitize는 데이터 계층(lib/*)에서 await 후에야
    값을 돌려주므로, 원본 HTML이 sanitize 이전에 화면에 도달할 방법이 없다.
  - 로드 실패 시 저장 경로(sanitizeRichTextAsync)는 throw(미정화 저장 금지),
    표시 경로(sanitizeRichTextForDisplay)는 태그를 제거하고 HTML 이스케이프한
    순수 텍스트로 대체한다(원본 HTML 비노출).
*/

type Impl = typeof import("./richTextSanitizer");

let implPromise: Promise<Impl> | null = null;

// 같은 Promise를 재사용(반복 호출 시 네트워크/평가 1회). 실패하면 캐시를 비워
// 다음 호출에서 재시도할 수 있게 한다.
export function loadRichTextSanitizer(): Promise<Impl> {
  if (!implPromise) {
    implPromise = import("./richTextSanitizer").catch((e) => {
      implPromise = null;
      throw e;
    });
  }
  return implPromise;
}

// 네트워크 요청과 병렬로 청크를 미리 받아두기 위한 힌트(실패는 무시).
export function preloadRichTextSanitizer(): void {
  void loadRichTextSanitizer().catch(() => {});
}

// 저장 경로: 로드 실패 시 reject(미정화 데이터 저장 금지).
export async function sanitizeRichTextAsync(html: string): Promise<string> {
  if (!html) return "";
  const impl = await loadRichTextSanitizer();
  return impl.sanitizeRichText(html);
}

// 태그를 모두 제거하고 HTML 특수문자를 이스케이프한 안전한 순수 텍스트.
// (sanitizer가 아니라, sanitizer를 쓸 수 없을 때의 fallback 전용.)
export function toEscapedPlainText(html: string): string {
  return extractPlainText(html)
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// 표시 경로: 로드/실행 실패 시 이스케이프된 순수 텍스트로 대체.
export async function sanitizeRichTextForDisplay(html: string): Promise<string> {
  if (!html) return "";
  try {
    return await sanitizeRichTextAsync(html);
  } catch {
    return toEscapedPlainText(html);
  }
}

// 서식 HTML에서 태그를 제거한 실제 표시 글자만 뽑아낸다. 보안 sanitizer가
// 아니라 "빈 내용인지/글자 수가 몇 자인지" 같은 UI 검증 목적의 순수 텍스트
// 추출 유틸이다(예: "<p><b>좋아요</b></p>" -> "좋아요").
export function extractPlainText(html: string): string {
  if (!html) return "";
  return html.replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").trim();
}
