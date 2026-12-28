import "server-only";

/** Đổi được để chạy thử với máy chủ giả lập (không tốn tiền). */
const BASE = process.env.OPENROUTER_BASE_URL || "https://openrouter.ai/api/v1";

export class OpenRouterError extends Error {
  constructor(
    message: string,
    public status?: number,
  ) {
    super(message);
  }
}

export type ToolCall = { id: string; type: "function"; function: { name: string; arguments: string } };

/** Tin nhắn theo định dạng OpenAI (OpenRouter dùng chung). */
export type AiMessage =
  | { role: "system" | "user"; content: string }
  | { role: "assistant"; content: string | null; tool_calls?: ToolCall[] }
  | { role: "tool"; tool_call_id: string; content: string };

export type ToolSpec = {
  type: "function";
  function: { name: string; description: string; parameters: Record<string, unknown> };
};

/** Tìm kiếm web do OpenRouter chạy, model chỉ đưa ra câu tìm. Có phí theo lượt tìm, đã gộp trong costUsd. */
export type WebSearch = { maxUses: number; maxResults: number; excludedDomains: string[] };

export type ChatTurn = {
  message: { content: string | null; tool_calls?: ToolCall[] };
  /** Các trang tìm kiếm web đã trả về. */
  sources: { url: string; title: string; content: string }[];
  searches: number;
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
};

/** Một lượt gọi model (có thể trả về yêu cầu gọi công cụ thay vì câu trả lời). */
export async function chatTurn(
  apiKey: string,
  opts: { model: string; messages: AiMessage[]; tools?: ToolSpec[]; webSearch?: WebSearch; maxTokens?: number; temperature?: number; timeoutMs?: number },
): Promise<ChatTurn> {
  const res = await fetch(`${BASE}/chat/completions`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      // OpenRouter hiện tên ứng dụng trong trang thống kê: tách chi phí app đặt xe với chatbot khi dùng chung key.
      "HTTP-Referer": process.env.APP_URL || "http://localhost:3000",
      "X-Title": "Vinaduong Dat Xe",
    },
    body: JSON.stringify({
      model: opts.model,
      messages: opts.messages,
      ...(opts.tools?.length ? { tools: opts.tools, tool_choice: "auto" } : {}),
      ...(opts.webSearch
        ? {
            tools: [
              {
                type: "openrouter:web_search",
                parameters: {
                  engine: "exa", // có phí cố định mỗi lượt và lọc được tên miền
                  max_uses: opts.webSearch.maxUses,
                  max_results: opts.webSearch.maxResults,
                  max_total_results: opts.webSearch.maxUses * opts.webSearch.maxResults,
                  max_characters: 1500,
                  excluded_domains: opts.webSearch.excludedDomains,
                },
              },
            ],
            max_tool_calls: opts.webSearch.maxUses,
          }
        : {}),
      max_tokens: opts.maxTokens ?? 800,
      temperature: opts.temperature ?? 0.3,
      usage: { include: true },
    }),
    signal: AbortSignal.timeout(opts.timeoutMs ?? 45_000),
    cache: "no-store",
  });
  const text = await res.text();
  let json: {
    error?: { message?: string };
    choices?: {
      message: {
        content: string | null;
        tool_calls?: ToolCall[];
        annotations?: { type: string; url_citation?: { url?: string; title?: string; content?: string } }[];
      };
    }[];
    usage?: { prompt_tokens: number; completion_tokens: number; cost?: number; server_tool_use_details?: { web_search_requests?: number } };
  };
  try {
    json = JSON.parse(text);
  } catch {
    throw new OpenRouterError(`OpenRouter trả về dữ liệu không hợp lệ (HTTP ${res.status})`, res.status);
  }
  if (!res.ok || json.error) {
    if (res.status === 401) throw new OpenRouterError("API key OpenRouter không hợp lệ hoặc đã bị thu hồi", 401);
    if (res.status === 402) throw new OpenRouterError("Tài khoản OpenRouter đã hết credit, vui lòng nạp thêm", 402);
    throw new OpenRouterError(`OpenRouter: ${json.error?.message ?? `HTTP ${res.status}`}`, res.status);
  }
  const message = json.choices?.[0]?.message;
  if (!message) throw new OpenRouterError("Model không trả về nội dung");
  return {
    message: { content: message.content ?? null, tool_calls: message.tool_calls?.length ? message.tool_calls : undefined },
    sources: (message.annotations ?? []).flatMap(({ url_citation: c }) => (c?.url ? [{ url: c.url, title: c.title ?? "", content: c.content ?? "" }] : [])),
    searches: json.usage?.server_tool_use_details?.web_search_requests ?? 0,
    tokensIn: json.usage?.prompt_tokens ?? 0,
    tokensOut: json.usage?.completion_tokens ?? 0,
    costUsd: json.usage?.cost ?? 0,
  };
}

export type ImageRatio = "16:9" | "4:3" | "1:1" | "3:4";

/** Tạo một ảnh từ lời mô tả. Trả về ảnh gốc của model, chưa nén. */
export async function generateImage(apiKey: string, opts: { model: string; prompt: string; ratio: ImageRatio }): Promise<{ data: Buffer; costUsd: number }> {
  const res = await fetch(`${BASE}/images`, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${apiKey}`,
      "Content-Type": "application/json",
      "HTTP-Referer": process.env.APP_URL || "http://localhost:3000",
      "X-Title": "Vinaduong Hinh Anh",
    },
    body: JSON.stringify({
      model: opts.model,
      prompt: opts.prompt,
      aspect_ratio: opts.ratio,
      n: 1,
      // Mỗi hãng nhận một tham số riêng: OpenAI theo chất lượng, Google theo độ phân giải.
      ...(opts.model.startsWith("openai/") ? { quality: "medium" } : { resolution: "2K" }),
    }),
    signal: AbortSignal.timeout(150_000),
    cache: "no-store",
  });
  const json = (await res.json().catch(() => null)) as { error?: { message?: string }; data?: { b64_json?: string }[]; usage?: { cost?: number } } | null;
  if (!res.ok || !json || json.error) {
    const msg = json?.error?.message ?? `HTTP ${res.status}`;
    if (res.status === 401) throw new OpenRouterError("API key OpenRouter không hợp lệ hoặc đã bị thu hồi", 401);
    if (res.status === 402) throw new OpenRouterError("Tài khoản OpenRouter đã hết credit, vui lòng nạp thêm", 402);
    if (/not available in your region/i.test(msg)) throw new OpenRouterError("OpenRouter không cho dùng model này từ khu vực của máy chủ", res.status);
    throw new OpenRouterError(`OpenRouter: ${msg}`, res.status);
  }
  const b64 = json.data?.[0]?.b64_json;
  if (!b64) throw new OpenRouterError("Model không trả về ảnh, hãy sửa lời mô tả rồi thử lại");
  return { data: Buffer.from(b64, "base64"), costUsd: json.usage?.cost ?? 0 };
}
