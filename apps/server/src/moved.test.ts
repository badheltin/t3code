// @ts-nocheck -- throwaway e2e proof, #60650
import { it } from "vite-plus/test"; import { all } from "./e2eMoved.ts";
it("a moved copy stays readable while its machine is off", all, 1_500_000);
