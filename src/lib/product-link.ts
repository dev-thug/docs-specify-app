import type { Locale } from "./i18n";
import { findPage } from "./navigation";
import { PRODUCT_URL } from "./site";

// 문서 → 제품(specify.app) 링크의 유입 출처 규약. 이 사이트에는 분석 도구가 없고, 도착한 specify.app 이
// `utm_*` 를 읽어 첫 유입과 페이지뷰에 남긴다. 값은 아래 고정 목록과 navigation 에 있는 slug 뿐이며,
// 방문자가 연 주소(쿼리·해시·없는 경로)는 싣지 않는다.
//   utm_source=docs, utm_medium=referral
//   utm_campaign=docs_<위치>  — signup_completed 에도 실리는 값이라 위치를 여기에 둔다
//   utm_content=<문서 slug>   — 페이지뷰에만 실린다
export type LinkPlacement = "header" | "mobile_menu" | "page_end" | "body" | "footer";

interface LinkSource {
  locale: Locale;
  placement: LinkPlacement;
  /** 현재 문서 slug. navigation 에 없는 값은 버린다 */
  slug?: string;
}

/** specify.app 주소면 유입 출처를 붙인다. 하위 도메인(mcp·certify)과 다른 주소는 그대로 돌려준다 */
export function withDocsSource(href: string, { locale, placement, slug }: LinkSource): string {
  if (!URL.canParse(href)) return href;
  const url = new URL(href);
  if (url.origin !== PRODUCT_URL) return href;
  url.searchParams.set("utm_source", "docs");
  url.searchParams.set("utm_medium", "referral");
  url.searchParams.set("utm_campaign", `docs_${placement}`);
  const page = slug ? findPage(locale, slug) : undefined;
  if (page) url.searchParams.set("utm_content", page.slug);
  return url.toString();
}

/** 가입 화면 주소 — 이미 로그인한 사용자는 specify.app 이 워크스페이스로 보낸다 */
export function signupHref(source: LinkSource): string {
  return withDocsSource(`${PRODUCT_URL}/${source.locale}/signup`, source);
}
