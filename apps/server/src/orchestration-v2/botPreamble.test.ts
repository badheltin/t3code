import { ThreadId } from "@t3tools/contracts/baseSchemas";
import { describe, expect, it } from "vite-plus/test";

import { botPreamble } from "./botPreamble.ts";

describe("botPreamble", () => {
  const ana = { id: "a", name: "Ana", instructions: "Writes copy.", threadId: ThreadId.make("t1") };
  const rui = { id: "r", name: "Rui", instructions: "", threadId: ThreadId.make("t2") };

  it("carries identity, memory and teammates, not itself", () => {
    const text = botPreamble(ana, [ana, rui], "/m/a.md", "likes short titles");
    expect(text).toContain("You are Ana");
    expect(text).toContain("likes short titles");
    expect(text).toContain("Rui: thread t2");
    expect(text).not.toContain("Ana: thread");
  });
});
