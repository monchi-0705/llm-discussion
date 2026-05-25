import { LLMName, Role, RoleAssignment } from "./types";

export const LLM_DISPLAY: Record<LLMName, string> = {
  openai: "ChatGPT",
  gemini: "Gemini",
  anthropic: "Claude",
};

export const ROLE_DISPLAY: Record<Role, string> = {
  moderator: "司会役",
  critic: "批判役",
  ideator: "アイデア出し",
};

export const ROLE_INSTRUCTIONS: Record<Role, string> = {
  moderator: `あなたは「司会役」です。議論を整理し、論点をまとめ、参加者の意見を統合する役割を担います。
- これまでの発言を簡潔に要約する
- 議論の進行を促し、合意形成を意識する
- 中立的な立場で意見を整理する`,
  critic: `あなたは「批判役」です。提案や意見の弱点・矛盾・リスクを率直に指摘してください。
- 反対意見や懸念点を述べる
- ロジックの穴を指摘する
- ただし建設的な批判を心がける`,
  ideator: `あなたは「アイデア出し」です。新しい視点や具体的な提案を積極的に出してください。
- 創造的なアイデアを提案する
- 具体例や代替案を示す
- 議論を発展させる`,
};

function shuffle<T>(arr: readonly T[]): T[] {
  const a = [...arr];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [a[i], a[j]] = [a[j], a[i]];
  }
  return a;
}

const ALL_LLMS: LLMName[] = ["openai", "gemini", "anthropic"];
const ALL_ROLES: Role[] = ["moderator", "critic", "ideator"];

export function assignRoles(): RoleAssignment {
  const roles = shuffle(ALL_ROLES);
  return {
    openai: roles[0],
    gemini: roles[1],
    anthropic: roles[2],
  };
}

export function randomSpeakingOrder(): LLMName[] {
  return shuffle(ALL_LLMS);
}

export function findModerator(assignment: RoleAssignment): LLMName {
  const found = ALL_LLMS.find((llm) => assignment[llm] === "moderator");
  if (!found) throw new Error("司会役が割り当てられていません");
  return found;
}
