import { operationalReport } from "./engine.js";
export function handle({ text, parameter, reserve }) {
    try {
        return { report: operationalReport(text, parameter, reserve) };
    }
    catch (e) {
        return {
            error: e instanceof SyntaxError
                ? "Invalid JSON. Check brackets and commas."
                : e instanceof Error
                    ? e.message
                    : "Analysis failed",
        };
    }
}
self.onmessage = (event) => self.postMessage(handle(event.data));
