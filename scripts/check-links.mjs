// 빌드 결과(.next/server/app/<locale>/**.html)의 링크를 검사한다. `npm run build` 뒤에 실행한다.
// - 내부 링크·앵커·정적 파일이 실제로 있는가
// - specify.app 링크가 아는 경로이고 유입 출처(utm_*)가 규약대로인가 — 규약은 src/lib/product-link.ts
// - 모든 문서에 자기 언어의 가입 화면으로 가는 버튼이 있는가
import assert from "node:assert/strict";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const appDir = `${root}.next/server/app`;
const LOCALES = ["ko", "en", "ja"];
// specify.app 에 실제로 있는 화면. 새 경로를 링크할 때 Specify 저장소의 src/app/[locale] 에서 확인하고 추가한다.
const PRODUCT_PATHS = new Set(["", "signup", "pricing", "privacy", "terms", "refund"]);
const PLACEMENTS = new Set(["docs_header", "docs_page_end", "docs_body", "docs_footer"]);

const contentSlugs = (locale) =>
  readdirSync(`${root}src/content/${locale}`, { recursive: true })
    .map((file) => String(file).replaceAll("\\", "/"))
    .filter((file) => file.endsWith(".mdx"))
    .map((file) => file.slice(0, -".mdx".length));

const pages = new Map();
for (const locale of LOCALES) {
  for (const slug of contentSlugs(locale)) {
    const file = `${appDir}/${locale}/${slug}.html`;
    assert(existsSync(file), `빌드 결과가 없습니다: ${file}`);
    const html = readFileSync(file, "utf8").replace(/<script\b[\s\S]*?<\/script>/g, "");
    pages.set(`/${locale}/${slug}`, {
      locale,
      slug,
      ids: new Set([...html.matchAll(/\sid="([^"]*)"/g)].map((m) => m[1])),
      hrefs: [...html.matchAll(/<a\b[^>]*?\shref="([^"]*)"/g)].map((m) => m[1].replaceAll("&amp;", "&")),
    });
  }
}

const problems = [];
let checked = 0;
for (const [path, page] of pages) {
  const signupPlacements = new Set();
  for (const href of page.hrefs) {
    checked += 1;
    const fail = (reason) => problems.push(`${path}: ${reason} — ${href}`);
    if (href.startsWith("mailto:")) continue;
    const url = new URL(href, `https://docs.specify.app${path}`);

    if (url.hostname === "docs.specify.app") {
      const pathname = decodeURIComponent(url.pathname);
      const target = pages.get(pathname.replace(/\.md$/, ""));
      if (!target && !existsSync(`${root}public${pathname}`)) fail("없는 문서나 파일");
      const id = decodeURIComponent(url.hash.slice(1));
      if (id && target && !target.ids.has(id)) fail("없는 앵커");
      continue;
    }

    if (url.hostname !== "specify.app") continue;
    const segments = url.pathname.split("/").filter(Boolean);
    const linkLocale = LOCALES.includes(segments[0]) ? segments.shift() : null;
    if (linkLocale && linkLocale !== page.locale) fail("다른 언어의 제품 화면");
    if (!PRODUCT_PATHS.has(segments.join("/"))) fail("확인되지 않은 제품 경로");

    const params = Object.fromEntries(url.searchParams);
    const { utm_source, utm_medium, utm_campaign, utm_content, ...rest } = params;
    if (utm_source !== "docs" || utm_medium !== "referral" || !PLACEMENTS.has(utm_campaign)) fail("유입 출처 누락");
    if (utm_content !== (utm_campaign === "docs_footer" ? undefined : page.slug)) fail("문서 slug 불일치");
    if (Object.keys(rest).length > 0 || url.hash) fail("규약 밖의 값");
    if (linkLocale && segments[0] === "signup") signupPlacements.add(utm_campaign);
  }
  for (const placement of ["docs_header", "docs_page_end"]) {
    if (!signupPlacements.has(placement)) problems.push(`${path}: 가입 버튼 없음 (${placement})`);
  }
}

assert.equal(problems.length, 0, `링크 문제 ${problems.length}건\n${[...new Set(problems)].join("\n")}`);
console.log(`문서 ${pages.size}개의 링크 ${checked}개, 가입 버튼, 유입 출처를 확인했습니다.`);
