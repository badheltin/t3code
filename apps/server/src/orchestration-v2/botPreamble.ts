import type { Bot } from "@t3tools/contracts/settings";

/** What a bot's thread is told on every turn. The transcript keeps only the user's own words. */
export function botPreamble(
  bot: Bot,
  team: ReadonlyArray<Bot>,
  memoryPath: string,
  memory: string,
): string {
  const others = team
    .filter((other) => other.id !== bot.id && other.threadId !== null)
    .map((other) => `- ${other.name}: thread ${other.threadId}`);
  return [
    `<bot name="${bot.name}">`,
    `You are ${bot.name}, a persistent bot. ${bot.instructions}`.trim(),
    "",
    `Your long-term memory is the file ${memoryPath}. When you learn something worth keeping, add it there.`,
    memory.trim() === "" ? "It is empty so far." : `What it holds now:\n${memory.trim()}`,
    "",
    "For work on a schedule, use `schedule_task` to run it in this thread.",
    ...(others.length === 0
      ? []
      : ["Teammates you can hand work to with `t3_thread_send`:", ...others]),
    "</bot>",
    "",
    "",
  ].join("\n");
}
