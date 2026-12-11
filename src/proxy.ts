import { NextResponse, type NextRequest } from "next/server";

/**
 * - /admin, /tai-xe: kiểm tra lạc quan cookie phiên để chuyển hướng sớm. Xác thực thật nằm ở
 *   requireAdmin() / requireDriver() trong layout và từng Server Action.
 * - Trang khách: tiếng Việt không có tiền tố (viết lại nội bộ thành /vi/...), tiếng Anh dưới /en/...
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname === "/admin" || pathname.startsWith("/admin/")) {
    if (pathname === "/admin/login" || request.cookies.has("tx_admin")) return NextResponse.next();
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }
  if (pathname === "/tai-xe" || pathname.startsWith("/tai-xe/")) {
    if (pathname === "/tai-xe/dang-nhap" || request.cookies.has("tx_driver")) return NextResponse.next();
    return NextResponse.redirect(new URL("/tai-xe/dang-nhap", request.url));
  }
  if (pathname === "/en" || pathname.startsWith("/en/")) return NextResponse.next();
  // /vi/... là địa chỉ nội bộ: đưa về địa chỉ không tiền tố để không trùng nội dung.
  if (pathname === "/vi" || pathname.startsWith("/vi/")) {
    const url = request.nextUrl.clone();
    url.pathname = pathname.slice(3) || "/";
    return NextResponse.redirect(url, 308);
  }
  const url = request.nextUrl.clone();
  url.pathname = `/vi${pathname === "/" ? "" : pathname}`;
  return NextResponse.rewrite(url);
}

// Bỏ qua tệp tĩnh (có dấu chấm), API và tài nguyên của Next.
export const config = { matcher: ["/((?!_next|api|.*\\..*).*)"] };
