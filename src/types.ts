export type LLMName = "openai" | "gemini" | "anthropic";
export type Role = "moderator" | "critic" | "ideator";

export interface Utterance {
  round: number;
  llm: LLMName;
  role: Role;
  content: string;
}

export type RoleAssignment = Record<LLMName, Role>;
