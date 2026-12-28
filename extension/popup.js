const DEFAULT_SITE = "https://thuexe.vinaduong.com";
const $ = (id) => document.getElementById(id);

function status(text, error = false) {
  $("status").textContent = text;
  $("status").className = error ? "error" : "";
}

async function render() {
  const { token, site = DEFAULT_SITE, history = [] } = await chrome.storage.local.get(["token", "site", "history"]);
  $("connect").site.value = site;
  $("connect").token.placeholder = token ? "Đã lưu, dán mã mới để đổi" : "khach_...";
  $("connect").token.required = !token;
  $("send").hidden = !token;
  $("settings").open = !token;
  status(token ? "Bôi đen bài trên trang, bấm chuột phải rồi chọn Gửi cho bot." : "Dán mã kết nối lấy ở trang quản trị, mục Tìm khách, Cài đặt.");
  $("recent").hidden = !history.length;
  $("history").replaceChildren(
    ...history.map((h) => {
      const li = document.createElement("li");
      li.className = h.ok ? "" : "error";
      const msg = document.createElement("span");
      msg.textContent = h.message;
      const text = document.createElement("small");
      text.textContent = `${new Date(h.at).toLocaleTimeString("vi-VN", { hour: "2-digit", minute: "2-digit" })} · ${h.text}`;
      li.append(msg, text);
      return li;
    }),
  );
}

$("connect").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const site = new URL(form.site.value).origin;
  if (site !== DEFAULT_SITE && !(await chrome.permissions.request({ origins: [`${site.replace(/:\d+$/, "")}/*`] }).catch(() => false))) {
    return status("Tiện ích chỉ dùng với website của HTX", true);
  }
  const token = form.token.value.trim() || (await chrome.storage.local.get("token")).token;
  status("Đang kiểm tra...");
  try {
    const res = await fetch(`${site}/api/khach`, { headers: { Authorization: `Bearer ${token}` }, credentials: "omit" });
    if (!res.ok) return status("Mã kết nối không đúng hoặc đã bị ngắt", true);
  } catch {
    return status("Không kết nối được với website", true);
  }
  await chrome.storage.local.set({ token, site });
  form.token.value = "";
  await render();
  status("Đã kết nối.");
});

$("send").addEventListener("submit", async (e) => {
  e.preventDefault();
  const form = e.target;
  const button = form.querySelector("button");
  button.disabled = true;
  status("AI đang đọc bài...");
  const result = await chrome.runtime.sendMessage({ type: "send", post: { content: form.content.value.slice(0, 20000), url: form.url.value, title: "" } });
  button.disabled = false;
  if (result.ok) form.reset();
  await render();
  status(result.message, !result.ok);
});

void chrome.action.setBadgeText({ text: "" });
void render();
