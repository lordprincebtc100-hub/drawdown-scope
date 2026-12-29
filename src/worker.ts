import { operationalReport, type ReserveScenario } from "./engine.js";
export type RequestData = { text: string; parameter: number; reserve?: ReserveScenario };
export type Reply = { report: ReturnType<typeof operationalReport> } | { error: string };
export function handle({ text, parameter, reserve }: RequestData): Reply {
  try {
    return { report: operationalReport(text, parameter, reserve) };
  } catch (e) {
    return {
      error:
        e instanceof SyntaxError
          ? "Invalid JSON. Check brackets and commas."
          : e instanceof Error
            ? e.message
            : "Analysis failed",
    };
  }
}
self.onmessage = (event: MessageEvent<RequestData>) =>
  self.postMessage(handle(event.data));
