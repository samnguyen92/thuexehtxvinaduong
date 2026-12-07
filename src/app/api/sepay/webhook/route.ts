import { NextResponse } from "next/server";
import { checkSepayAuth, handleSepayTransaction, type SepayTransaction } from "@/lib/sepay";
import { getSetting, patchSetting } from "@/lib/settings";

/** Sepay gọi khi có tiền vào tài khoản HTX. Trả 2xx để Sepay không gửi lại. */
export async function POST(req: Request) {
  const sepay = await getSetting("sepay");
  if (!sepay.apiKey) return NextResponse.json({ success: false, error: "Chưa cấu hình Sepay" }, { status: 503 });
  if (!checkSepayAuth(req.headers.get("authorization"), sepay.apiKey)) {
    return NextResponse.json({ success: false }, { status: 401 });
  }
  let body: SepayTransaction;
  try {
    body = (await req.json()) as SepayTransaction;
  } catch {
    return NextResponse.json({ success: false, error: "JSON không hợp lệ" }, { status: 400 });
  }
  const result = await handleSepayTransaction(body);
  await patchSetting("sepay", { lastWebhookAt: Date.now() });
  return NextResponse.json({ success: true, result });
}
