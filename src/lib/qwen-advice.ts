import "server-only";

import { adviceSystemPrompt, parseAiAdvice, type AiAdviceRequest } from "./ai-advice";

export class QwenAdviceError extends Error {
  constructor(message: string, public status = 502) { super(message); }
}

export async function requestQwenAdvice(input: AiAdviceRequest, context: unknown, signal: AbortSignal, correctionRequested = false) {
  const apiKey = process.env.QWEN_API_KEY?.trim();
  const model = process.env.QWEN_MODEL?.trim();
  const base = process.env.QWEN_BASE_URL?.trim();
  if (!apiKey || !model || !base) throw new QwenAdviceError("Layanan AI belum dikonfigurasi pada server.", 503);
  const endpoint = new URL(`${base.replace(/\/+$/, "")}/chat/completions`);
  if (endpoint.protocol !== "https:" || endpoint.username || endpoint.password || endpoint.search || endpoint.hash) throw new QwenAdviceError("Konfigurasi layanan AI pada server belum valid.", 503);
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: `Bearer ${apiKey}`, "Content-Type": "application/json" },
    body: JSON.stringify({
      model, stream: false, reasoning_effort: "low", max_tokens: 1600,
      messages: [{ role: "system", content: adviceSystemPrompt + (correctionRequested ? '\nPengguna telah menekan Bantuan AI untuk memperbaiki field aktif. Berikan correction.value yang bisa langsung dipasang pada field tersebut, bukan hanya langkah dalam teks. Isi correction dengan nilai pengganti valid yang mempertahankan maksud input. Jika tidak ada perubahan field yang valid, gunakan correction:null dan jelaskan kendalanya secara spesifik pada summary.explanation.' : "") }, { role: "user", content: JSON.stringify({ request: input, resources: context, correctionRequested }) }],
    }),
    cache: "no-store", redirect: "error", signal,
  });
  if (!response.ok) {
    if (response.status === 429) throw new QwenAdviceError("Batas permintaan layanan AI tercapai. Coba lagi sebentar.", 429);
    if (response.status === 401 || response.status === 403) throw new QwenAdviceError("Autentikasi layanan AI gagal. Periksa pengaturan Qwen pada server.");
    throw new QwenAdviceError("Layanan AI belum dapat menghasilkan saran. Coba lagi.");
  }
  const payload = await response.json();
  const content: unknown = payload.choices?.[0]?.message?.content;
  if (typeof content !== "string" || content.length > 20000 || payload.choices?.[0]?.finish_reason === "length") throw new QwenAdviceError("Respons AI tidak lengkap. Coba lagi.");
  try {
    const result = parseAiAdvice(JSON.parse(content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "")));
    // Never send a credential back to the browser, even if an upstream service echoes one.
    if (JSON.stringify(result).includes(apiKey)) throw new Error("Invalid response");
    return result;
  } catch { throw new QwenAdviceError("Format respons AI belum valid. Coba lagi."); }
}
