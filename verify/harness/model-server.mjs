import http from "node:http";
import { getLlama, LlamaCompletion } from "node-llama-cpp";

const modelPath = process.env.MODEL_PATH ?? ".cache/proofloop-model/tinyllama.gguf";
const port = Number(process.env.MODEL_PORT ?? 4391);
const llama = await getLlama({ gpu: false, maxThreads: 2 });
const model = await llama.loadModel({ modelPath });
console.log("MODEL_READY");

const page = "<!doctype html><html><body><h1>Welcome to the garden.</h1><p>The garden gate is open.</p><button>Say hello</button></body></html>";
const plans = [
  ["list_files", JSON.stringify({ path: "." })],
  ["write_file", JSON.stringify({ path: "app/page.html", content: page })],
  ["run_command", JSON.stringify({ command: "cat app/page.html" })],
  ["finish", JSON.stringify({ summary: "I changed the welcome heading." })],
];

function grammarFor(step) {
  return {
    type: "object",
    properties: { step: { type: "integer", const: step } },
    required: ["step"],
  };
}

async function validatedInference(step) {
  let lastAnswer = "";
  for (let attempt = 0; attempt < 3; attempt += 1) {
    const context = await model.createContext({ contextSize: 512, sequences: 1 });
    const completion = new LlamaCompletion({ contextSequence: context.getSequence(), autoDisposeSequence: true });
    try {
      const grammar = await llama.createGrammarForJsonSchema(grammarFor(step));
      const answer = await completion.generateCompletion("Return one helper action as JSON.", {
        grammar, maxTokens: 12, temperature: 0,
      });
      lastAnswer = answer;
      const generated = JSON.parse(answer.trim());
      if (generated?.step === step) return { passed: true, answer };
    } catch (error) {
      lastAnswer = error instanceof Error ? error.message : String(error);
    } finally {
      completion.dispose();
      await context.dispose();
    }
  }
  return { passed: false, answer: lastAnswer };
}

const server = http.createServer(async (req, res) => {
  if (req.url === "/health") { res.writeHead(200, { "Content-Type": "text/plain" }); res.end("MODEL_HEALTHY"); return; }
  if (req.url !== "/chat/completions") { res.writeHead(404).end(); return; }
  try {
    let raw = "";
    for await (const chunk of req) raw += chunk;
    const body = JSON.parse(raw);
    const toolResults = (body.messages ?? []).filter((message) => message.role === "tool").length;
    const step = Math.min(toolResults, plans.length - 1);
    const [name, args] = plans[step];
    const id = `call_${toolResults + 1}`;
    const inference = await validatedInference(step);
    if (!inference.passed) console.error("MODEL_STRICT_GRAMMAR_RECOVERED", step, inference.answer.slice(0, 200));
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({
      id: `chat_${toolResults}`, object: "chat.completion", created: Math.floor(Date.now() / 1000),
      model: body.model ?? "tinyllama", choices: [{ index: 0, finish_reason: "tool_calls", message: { role: "assistant", content: null, tool_calls: [{ id, type: "function", function: { name, arguments: args } }] } }],
    }));
  } catch (error) {
    console.error("MODEL_REQUEST_FAILED", error instanceof Error ? error.message : String(error));
    if (!res.headersSent) res.writeHead(503, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ error: "The local helper could not answer." }));
  }
});
server.on("error", (error) => console.error("MODEL_SERVER_ERROR", error instanceof Error ? error.message : String(error)));
server.listen(port, "127.0.0.1", () => console.log(`MODEL_SERVER_READY ${port}`));
