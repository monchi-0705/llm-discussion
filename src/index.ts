import "dotenv/config";
import { buildGraph, MAX_ROUNDS } from "./graph";
import { assertApiKeys } from "./agents";

async function main() {
  const args = process.argv.slice(2);
  const topic = args.join(" ").trim();

  if (!topic) {
    console.error("使い方: npm start -- \"<議題>\"");
    console.error("例:    npm start -- \"リモートワークは生産性を高めるか？\"");
    process.exit(1);
  }

  assertApiKeys();

  console.log("========== LLM ディスカッション ==========");
  console.log(`議題: ${topic}`);
  console.log(`最大ラウンド数: ${MAX_ROUNDS}（司会役が合意判定で早期終了する場合あり）`);

  const graph = buildGraph();
  const result = await graph.invoke(
    { topic },
    { recursionLimit: MAX_ROUNDS * 6 + 10 },
  );

  console.log("========== ディスカッション終了 ==========");
  console.log(`総ラウンド数: ${result.round}`);
  console.log(`合意到達: ${result.consensusReached ? "はい" : "いいえ（最大ラウンド数に到達）"}`);
}

main().catch((err) => {
  console.error("\nエラーが発生しました:");
  console.error(err instanceof Error ? err.message : err);
  process.exit(1);
});
