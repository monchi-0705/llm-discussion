import { ChatOpenAI } from "@langchain/openai";
import { ChatGoogleGenerativeAI } from "@langchain/google-genai";
import { ChatAnthropic } from "@langchain/anthropic";
import { LLMName } from "./types";

const MODELS = {
  openai: process.env.OPENAI_MODEL || "gpt-5.4-nano",
  gemini: process.env.GEMINI_MODEL || "gemini-3.1-flash-lite",
  anthropic: process.env.ANTHROPIC_MODEL || "claude-haiku-4-5",
};

export function getChat(llm: LLMName) {
  switch (llm) {
    case "openai":
      return new ChatOpenAI({ model: MODELS.openai, temperature: 0.7 });
    case "gemini":
      return new ChatGoogleGenerativeAI({ model: MODELS.gemini, temperature: 0.7 });
    case "anthropic":
      return new ChatAnthropic({ model: MODELS.anthropic, temperature: 0.7 });
  }
}

export function assertApiKeys(): void {
  const missing: string[] = [];
  if (!process.env.OPENAI_API_KEY) missing.push("OPENAI_API_KEY");
  if (!process.env.GOOGLE_API_KEY) missing.push("GOOGLE_API_KEY");
  if (!process.env.ANTHROPIC_API_KEY) missing.push("ANTHROPIC_API_KEY");
  if (0 < missing.length) {
    throw new Error(
      `以下のAPIキーが設定されていません: ${missing.join(", ")}\n.env ファイルに設定してください（.env.example を参照）`,
    );
  }
}
