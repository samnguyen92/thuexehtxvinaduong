import { NextResponse, type NextRequest } from "next/server";

/**
 * Kiểm tra lạc quan: chỉ xem có cookie phiên hay không để chuyển hướng sớm.
 * Xác thực thật nằm ở requireAdmin() / requireDriver() trong layout và từng Server Action.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;
  if (pathname.startsWith("/admin")) {
    if (pathname === "/admin/login" || request.cookies.has("tx_admin")) return NextResponse.next();
    return NextResponse.redirect(new URL("/admin/login", request.url));
  }
  if (pathname === "/tai-xe/dang-nhap" || request.cookies.has("tx_driver")) return NextResponse.next();
  return NextResponse.redirect(new URL("/tai-xe/dang-nhap", request.url));
}

export const config = { matcher: ["/admin", "/admin/:path*", "/tai-xe", "/tai-xe/:path*"] };
