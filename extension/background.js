// Chỉ gửi đoạn chữ người dùng tự bôi đen, khi họ bấm "Gửi cho bot". Không đọc trang, không đọc cookie.
const MENU = "gui-cho-bot";
const DEFAULT_SITE = "https://thuexe.vinaduong.com";

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.create({ id: MENU, title: "Gửi cho bot", contexts: ["selection"] });
});

chrome.contextMenus.onClicked.addListener((info, tab) => {
  if (info.menuItemId === MENU) void send({ content: info.selectionText ?? "", url: info.pageUrl ?? "", title: (tab?.title ?? "").slice(0, 300) });
});

// Cửa sổ của tiện ích gửi bài dán tay.
chrome.runtime.onMessage.addListener((msg, _sender, reply) => {
  if (msg?.type !== "send") return;
  send(msg.post).then(reply);
  return true;
});

async function send(post) {
  await chrome.action.setBadgeBackgroundColor({ color: "#71717a" });
  await chrome.action.setBadgeText({ text: "…" });
  const result = await request(post);
  const { history = [] } = await chrome.storage.local.get("history");
  await chrome.storage.local.set({ history: [{ at: Date.now(), text: post.content.slice(0, 120), ...result }, ...history].slice(0, 10) });
  await chrome.action.setBadgeBackgroundColor({ color: result.ok ? "#16a34a" : "#dc2626" });
  await chrome.action.setBadgeText({ text: result.ok ? "✓" : "!" });
  chrome.notifications.create({ type: "basic", iconUrl: "icon-128.png", title: result.ok ? "Đã gửi cho bot" : "Chưa gửi được", message: result.message });
  return result;
}

async function request(post) {
  const { site = DEFAULT_SITE, token } = await chrome.storage.local.get(["site", "token"]);
  if (!token) return { ok: false, message: "Bấm biểu tượng tiện ích và dán mã kết nối trước" };
  try {
    const res = await fetch(`${site}/api/khach`, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
      body: JSON.stringify(post),
      credentials: "omit",
      signal: AbortSignal.timeout(60_000),
    });
    const json = await res.json();
    return { ok: Boolean(json.ok), tier: json.tier ?? null, message: json.message ?? json.error ?? "Máy chủ không trả lời" };
  } catch {
    return { ok: false, message: "Không kết nối được với website, thử lại sau" };
  }
}
