import { NextResponse } from "next/server";
import { getCurrentAdmin } from "@/lib/auth";
import { exchangeCode, getOaInfo, getZalo, oauthState, updateZalo } from "@/lib/zalo/client";

/** Zalo chuyển hướng về đây sau khi admin cấp quyền cho ứng dụng truy cập OA. */
export async function GET(request: Request) {
  const back = (msg: string, ok = false) =>
    NextResponse.redirect(`${process.env.APP_URL}/admin/zalo?${ok ? "ok" : "error"}=${encodeURIComponent(msg)}`);

  if (!(await getCurrentAdmin())) return back("Bạn cần đăng nhập trang quản trị");
  const url = new URL(request.url);
  const code = url.searchParams.get("code");
  if (!code) return back("Zalo không trả về mã cấp quyền");

  const z = await getZalo();
  if (!z.pendingCodeVerifier || url.searchParams.get("state") !== oauthState(z.pendingCodeVerifier)) {
    return back("Phiên kết nối đã hết hạn, hãy bấm Kết nối với Zalo lại");
  }
  try {
    const t = await exchangeCode(z, code);
    const oa = await getOaInfo(t.accessToken).catch(() => null);
    await updateZalo({
      ...t,
      pendingCodeVerifier: "",
      oaId: oa?.oa_id ?? url.searchParams.get("oa_id") ?? z.oaId,
      oaName: oa?.name ?? z.oaName,
      lastError: "",
    });
    return back(`Đã kết nối Zalo OA${oa?.name ? ` "${oa.name}"` : ""}`, true);
  } catch (e) {
    const msg = e instanceof Error ? e.message : "Lỗi không xác định";
    await updateZalo({ lastError: msg, lastErrorAt: Date.now() });
    return back(msg);
  }
}
