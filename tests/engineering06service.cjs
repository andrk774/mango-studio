// No network listener or external model. Feed the actual service handler and
// intercept its provider transport to compare the exact previewed JSON.
const assert = require("node:assert/strict");
const { Readable } = require("node:stream");
const { createHash } = require("node:crypto");
const Graph = require("../flow/graph");
const { handle, build, compilerEnv } = require("../tools/serve.cjs");

async function post(url, body, expectedStatus = 200) {
  const host = "127.0.0.1:" + (process.env.MANGO_PORT || 8790);
  const req = Object.assign(
    Readable.from([Buffer.from(JSON.stringify(body))]),
    {
      url,
      method: "POST",
      headers: {
        host,
        origin: "http://" + host,
        "content-type": "application/json",
      },
    },
  );
  let status, result;
  await handle(req, {
    writeHead(code) {
      status = code;
    },
    end(text) {
      result = JSON.parse(text);
    },
  });
  assert.equal(status, expectedStatus);
  return result;
}

async function run() {
  const cli = {
    Path: "/fixture/bin",
    HOME: "/fixture",
    ARDUINO_DIRECTORIES_DATA: "/fixture/tools",
    ARDUINO_DIRECTORIES_USER: "/fixture/libs",
  };
  assert.deepEqual(
    compilerEnv({
      ...cli,
      GEMINI_API_KEY: "fixture",
      SSH_PRIVATE_KEY_B64: "fixture",
      OTHER_SERVICE_SECRET: "fixture",
      ARDUINO_NETWORK_PROXY: "fixture",
    }),
    cli,
  );
  // Test credentials are a local placeholder and never reach a provider.
  const body = { text: "pressure", photo: "data:image/png;base64,AQID" };
  let calls = 0;
  global.fetch = async (url, options) => {
    calls++;
    assert.equal(options.redirect, "error");
    const sent = JSON.parse(options.body);
    if (url === "http://127.0.0.1:11434/api/generate") {
      assert.equal(sent.prompt, "local example");
      assert.equal(sent.model, "fixture-model");
      assert.equal(sent.photo, undefined);
      return { ok: true, json: async () => ({ response: "local result" }) };
    }
    assert.equal(
      url,
      "https://generativelanguage.googleapis.com/v1beta/models/fixture:generateContent",
    );
    assert.deepEqual(sent, Graph.cloudBody(body.text, body.photo));
    return {
      ok: true,
      json: async () => ({
        usageMetadata: { totalTokenCount: 300 },
        candidates: [
          {
            content: {
              parts: [
                {
                  text: JSON.stringify({
                    advice: "fixture",
                    chain: ["pressure", "debug"],
                  }),
                },
              ],
            },
          },
        ],
      }),
    };
  };
  process.env.GEMINI_API_KEY = "mock-for-intercepted-transport";
  process.env.GEMINI_MODEL = "fixture";
  process.env.MANGO_OLLAMA_MODEL = "fixture-model";
  await post("/assistant", { text: "password=fixture" }, 400);
  assert.equal(calls, 0);
  const generated = await post("/assistant", body);
  assert.equal(generated.tokens, 300);
  assert.equal(generated.graph.nodes[0].type, "pressure");
  assert.equal(
    (await post("/local-text", { text: "local example" })).advice,
    "local result",
  );
  assert.equal(calls, 2);
  global.fetch = async () => {
    throw Error("fixture-private-transport");
  };
  for (const url of ["/assistant", "/local-text"]) {
    const reply = await post(url, body, 400);
    assert(!reply.error.includes("fixture-private-transport"));
  }
  global.fetch = async () => ({
    ok: true,
    json: async () => {
      throw Error("fixture-private-response");
    },
  });
  for (const url of ["/assistant", "/local-text"]) {
    const reply = await post(url, body, 400);
    assert(!reply.error.includes("fixture-private-response"));
  }
  global.fetch = async () => ({
    ok: true,
    json: async () => ({
      candidates: [
        { content: { parts: [{ text: "fixture-private-response" }] } },
      ],
    }),
  });
  assert.equal((await post("/assistant", body, 400)).error, "Gemini JSON");
  console.log(
    "Assistant · provider data matches preview and local text stays on loopback",
  );
  if (!process.env.BUILD_CHECK) return;
  const graph = Graph.make("dev", ["expander", "expOut"]);
  graph.nodes[1].value = 15;
  graph.reportVersion = true;
  const result = await build(graph);
  const image = Buffer.from(result.data, "base64"),
    app = Buffer.from(result.ota, "base64");
  const hash = (algorithm, v) => createHash(algorithm).update(v).digest("hex");
  assert.ok(image.length > app.length && app.length > 0);
  assert.equal(hash("sha256", image), result.manifest.sha256);
  assert.equal(hash("sha256", app), result.manifest.appSha256);
  assert.equal(hash("md5", image), result.romChecksum);
  assert.ok(result.manifest.code.includes(Graph.programId(graph)));
  assert.ok(result.memory.flash > 0 && result.memory.ram > 0);
  console.log(
    "ESP32 · MCP23017, UART revision, manifest, full image and OTA image OK",
  );
}
run().catch((e) => {
  console.error(e);
  process.exitCode = 1;
});
