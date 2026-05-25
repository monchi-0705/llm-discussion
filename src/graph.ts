import { Annotation, StateGraph, START, END } from "@langchain/langgraph";
import { HumanMessage, SystemMessage } from "@langchain/core/messages";
import { LLMName, Role, Utterance, RoleAssignment } from "./types";
import { getChat } from "./agents";
import {
  assignRoles,
  randomSpeakingOrder,
  findModerator,
  LLM_DISPLAY,
  ROLE_DISPLAY,
  ROLE_INSTRUCTIONS,
} from "./roles";

export const MAX_ROUNDS = 5;

const StateAnnotation = Annotation.Root({
  topic: Annotation<string>(),
  round: Annotation<number>({
    reducer: (_, next) => next,
    default: () => 0,
  }),
  history: Annotation<Utterance[]>({
    reducer: (curr, next) => [...curr, ...next],
    default: () => [],
  }),
  roleAssignment: Annotation<RoleAssignment>({
    reducer: (_, next) => next,
    default: () => ({ openai: "moderator", gemini: "critic", anthropic: "ideator" }),
  }),
  speakingOrder: Annotation<LLMName[]>({
    reducer: (_, next) => next,
    default: () => [],
  }),
  currentSpeakerIndex: Annotation<number>({
    reducer: (_, next) => next,
    default: () => 0,
  }),
  consensusReached: Annotation<boolean>({
    reducer: (_, next) => next,
    default: () => false,
  }),
  finalConclusion: Annotation<string | null>({
    reducer: (_, next) => next,
    default: () => null,
  }),
});

type State = typeof StateAnnotation.State;

function formatHistory(history: Utterance[]): string {
  if (history.length === 0) return "（まだ発言はありません）";
  return history
    .map(
      (u) =>
        `[ラウンド${u.round}] ${LLM_DISPLAY[u.llm]}（${ROLE_DISPLAY[u.role]}）:\n${u.content}`,
    )
    .join("\n\n");
}

function extractText(content: unknown): string {
  if (typeof content === "string") return content;
  if (Array.isArray(content)) {
    return content
      .map((c) => (typeof c === "string" ? c : (c as { text?: string }).text ?? ""))
      .join("");
  }
  return String(content);
}

async function startRound(state: State): Promise<Partial<State>> {
  const nextRound = state.round + 1;
  const roleAssignment = assignRoles();
  const speakingOrder = randomSpeakingOrder();

  console.log(`\n========== ラウンド ${nextRound} ==========`);
  console.log("ロール割り当て:");
  (Object.keys(roleAssignment) as LLMName[]).forEach((llm) => {
    console.log(`  ${LLM_DISPLAY[llm]}: ${ROLE_DISPLAY[roleAssignment[llm]]}`);
  });
  console.log(`発言順: ${speakingOrder.map((l) => LLM_DISPLAY[l]).join(" → ")}\n`);

  return {
    round: nextRound,
    roleAssignment,
    speakingOrder,
    currentSpeakerIndex: 0,
  };
}

async function speak(state: State): Promise<Partial<State>> {
  const llm = state.speakingOrder[state.currentSpeakerIndex];
  const role = state.roleAssignment[llm];
  const chat = getChat(llm);

  const systemPrompt = `${ROLE_INSTRUCTIONS[role]}

【議題】
${state.topic}

【これまでの議論】
${formatHistory(state.history)}

【発言ガイド】
- 200〜400字程度で日本語で発言してください
- 役割（${ROLE_DISPLAY[role]}）に忠実に振る舞ってください
- 他参加者の発言を踏まえて議論を進めてください`;

  const response = await chat.invoke([
    new SystemMessage(systemPrompt),
    new HumanMessage("あなたの番です。発言してください。"),
  ]);

  const content = extractText(response.content).trim();

  console.log(`--- ${LLM_DISPLAY[llm]}（${ROLE_DISPLAY[role]}）---`);
  console.log(content);
  console.log();

  const utterance: Utterance = {
    round: state.round,
    llm,
    role,
    content,
  };

  return {
    history: [utterance],
    currentSpeakerIndex: state.currentSpeakerIndex + 1,
  };
}

async function moderatorCheck(state: State): Promise<Partial<State>> {
  const moderator = findModerator(state.roleAssignment);
  const chat = getChat(moderator);

  const systemPrompt = `あなたは議論の「司会役」です。以下の議論を踏まえ、参加者が実質的な合意に達したか判定してください。

【議題】
${state.topic}

【議論の全履歴】
${formatHistory(state.history)}

【判定基準】
- 主要な論点で意見が一致している
- 明確な結論が見えている
- 重大な反対意見・未解決の論点が残っていない

回答は厳密に以下のJSON形式のみで返してください（前後に説明文を付けない）:
{"consensus": true | false, "reason": "判定理由を1〜2文で"}`;

  const response = await chat.invoke([
    new SystemMessage(systemPrompt),
    new HumanMessage("合意に達しましたか？JSONで回答してください。"),
  ]);

  const content = extractText(response.content);

  let consensus = false;
  let reason = "";
  const match = content.match(/\{[\s\S]*\}/);
  if (match) {
    try {
      const parsed = JSON.parse(match[0]) as { consensus?: boolean; reason?: string };
      consensus = parsed.consensus === true;
      reason = parsed.reason ?? "";
    } catch {
      consensus = /["']?consensus["']?\s*:\s*true/i.test(content);
    }
  }

  console.log(
    `[合意判定 by ${LLM_DISPLAY[moderator]}（司会役）] ${consensus ? "✓ 合意に達した" : "✗ 未達"}${reason ? ` — ${reason}` : ""}\n`,
  );

  return { consensusReached: consensus };
}

async function conclude(state: State): Promise<Partial<State>> {
  const moderator = findModerator(state.roleAssignment);
  const chat = getChat(moderator);

  const reachedNote = state.consensusReached
    ? "参加者は合意に達しました。"
    : `最大ラウンド数（${MAX_ROUNDS}）に到達したため議論を終了します。完全合意には至らなかった点も含めてまとめてください。`;

  const systemPrompt = `あなたは議論の司会役です。${reachedNote}
これまでの議論を踏まえ、最終的な結論を日本語で300〜500字程度にまとめてください。

【議題】
${state.topic}

【議論の全履歴】
${formatHistory(state.history)}

【出力フォーマット】
- 結論（要点を箇条書きで3〜5項目）
- 補足（必要に応じて1〜2文）`;

  const response = await chat.invoke([
    new SystemMessage(systemPrompt),
    new HumanMessage("最終的な結論をまとめてください。"),
  ]);

  const content = extractText(response.content).trim();

  console.log("========== 最終結論 ==========");
  console.log(content);
  console.log();

  return { finalConclusion: content };
}

function routeAfterSpeak(state: State): "speak" | "moderatorCheck" {
  if (state.currentSpeakerIndex < state.speakingOrder.length) {
    return "speak";
  }
  return "moderatorCheck";
}

function routeAfterCheck(state: State): "startRound" | "conclude" {
  if (state.consensusReached || state.round >= MAX_ROUNDS) {
    return "conclude";
  }
  return "startRound";
}

export function buildGraph() {
  const workflow = new StateGraph(StateAnnotation)
    .addNode("startRound", startRound)
    .addNode("speak", speak)
    .addNode("moderatorCheck", moderatorCheck)
    .addNode("conclude", conclude)
    .addEdge(START, "startRound")
    .addEdge("startRound", "speak")
    .addConditionalEdges("speak", routeAfterSpeak, {
      speak: "speak",
      moderatorCheck: "moderatorCheck",
    })
    .addConditionalEdges("moderatorCheck", routeAfterCheck, {
      startRound: "startRound",
      conclude: "conclude",
    })
    .addEdge("conclude", END);

  return workflow.compile();
}
