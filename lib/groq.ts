import Groq from "groq-sdk";

// NOTE: llama-3.3-70b-versatile was deprecated by Groq on 2026-06-17.
// openai/gpt-oss-120b is the recommended replacement and is what we use here.
// If you have access to it, qwen/qwen3.6-27b is a cheaper alternative for
// this workload (single JSON object out, no tool use needed).
export const GROQ_MODEL = "openai/gpt-oss-120b";

const groq = new Groq({ apiKey: process.env.GROQ_API_KEY });

export interface ChatMessage {
  role: "system" | "user" | "assistant";
  content: string;
}

/**
 * Calls Groq's chat completion endpoint and forces strict JSON output.
 * The orchestrator (lib/orchestrator.ts) is the only caller — it defines
 * the exact JSON shape it wants in the system prompt.
 */
export async function groqJsonCompletion(
  messages: ChatMessage[],
  opts: { temperature?: number; maxTokens?: number } = {}
): Promise<string> {
  const completion = await groq.chat.completions.create({
    model: GROQ_MODEL,
    messages,
    temperature: opts.temperature ?? 0.6,
    max_tokens: opts.maxTokens ?? 600,
    response_format: { type: "json_object" },
  });

  const content = completion.choices[0]?.message?.content;
  if (!content) throw new Error("Groq returned an empty completion");
  return content;
}
