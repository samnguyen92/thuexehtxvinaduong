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

export type ChatTurn = {
  message: { content: string | null; tool_calls?: ToolCall[] };
  tokensIn: number;
  tokensOut: number;
  costUsd: number;
};

/** Một lượt gọi model (có thể trả về yêu cầu gọi công cụ thay vì câu trả lời). */
export async function chatTurn(
  apiKey: string,
  opts: { model: string; messages: AiMessage[]; tools?: ToolSpec[]; maxTokens?: number; temperature?: number },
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
      max_tokens: opts.maxTokens ?? 800,
      temperature: opts.temperature ?? 0.3,
      usage: { include: true },
    }),
    signal: AbortSignal.timeout(45_000),
    cache: "no-store",
  });
  const text = await res.text();
  let json: {
    error?: { message?: string };
    choices?: { message: { content: string | null; tool_calls?: ToolCall[] } }[];
    usage?: { prompt_tokens: number; completion_tokens: number; cost?: number };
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
    tokensIn: json.usage?.prompt_tokens ?? 0,
    tokensOut: json.usage?.completion_tokens ?? 0,
    costUsd: json.usage?.cost ?? 0,
  };
}
