async function promptAI({ models, tools = null, messages, apiKey, apiEndpoint, maxTokens = 1024, zdr = true, jsonMode = false, temperature = 0.2 }) {
  const base = apiEndpoint.replace(/\/+$/, "");
  const url = base.endsWith("/chat/completions") ? base : `${base}/chat/completions`;
  const isOR = url.includes("openrouter.ai");

  const body = {
    messages,
    max_tokens: maxTokens,
    temperature,
    ...(tools && { tools }),
    ...(jsonMode && { response_format: { type: "json_object" } }),
    ...(isOR ? { models, ...(zdr && { provider: { zdr: true, data_collection: "deny", allow_fallbacks: false } }) } : { model: models[0] }),
  };

  const res = await fetch(url, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      Authorization: `Bearer ${apiKey}`,
    },
    body: JSON.stringify(body),
  });

  if (!res.ok) throw new Error(`${res.status}: ${await res.text()}`);
  const data = await res.json();
  return data.choices[0].message.content;
}

const http = require("node:http");

try {
  process.loadEnvFile();
} catch {}

const API_KEY = process.env.API_KEY;
const ENDPOINT = process.env.ENDPOINT;

const http = require("node:http");

http
  .createServer(async (req, res) => {
    const url = new URL(req.url, `http://${req.headers.host}`);

    // Access pathname (e.g. "/api") and query params (e.g. "?key=123")
    const path = url.pathname;

    const chunks = [];
    let size = 0;
    const MAX_BYTES = 1e6; // 1 MB

    for await (const chunk of req) {
      size += chunk.length;
      if (size > MAX_BYTES) {
        res.writeHead(413, { "Content-Type": "application/json" });
        res.end(JSON.stringify({ error: "Payload too large" }));
        return;
      }
      chunks.push(chunk);
    }

    const body = Buffer.concat(chunks).toString("utf8");

    let data;
    try {
      data = JSON.parse(body || "{}");
    } catch {
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Invalid JSON" }));
      return;
    }

    // this function and underneath is my own stuff

    function getParam(name) {
      return url.searchParams.get(name);
    }

    const key = getParam("key") || API_KEY;
    const endpoint = getParam("endpoint") || ENDPOINT;
    const models = data.models;
    const stage = getParam("stage");

    if (key === API_KEY && getParam("password") !== process.env.PASSWORD) {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Invalid password/No API Key provided" }));
    }

    try {
      let response;
      switch (stage) {
        // stage 1 is censoring
        case 1: {
          response = await promptAI({
            models,
            messages: [
              {
                role: "system",
                content: `Remove all Personally Identifiable Information from this text. All names, locations, and other information that can identify a person should be removed. Keep generic/unspecific names for context, such as games, public tools, etc. If unsure about whether something counts as generic/unspecific, or if it can compromise privacy, censor it for safety. Return exact substrings as they appear in the text so they can be replaced. Respond in a JSON object. The object should contain one entry, with "pii" as the key and an array of censoring objects. Each object be should formatted like this: {"text": "the name/location/phrase to be censored", "type": "what type of information it is - a name, location, etc. Use only one-word phrases"}. Example: In the sentence 'On Saturday, I went over to John's house. He lives in Northern Alabama. After that, we played Super Smash Bros' should return {"pii": [{"text": "John", "type": "Name"}, {"text": "Northern Alabama", "type": "Location"}]}. John and Northern Alabama are names and locations, so those would be removed. Super Smash Bros is a generic name and provides context without compromising privacy, so it should stay.`,
              },
              {
                role: "user",
                content: "Censor this: " + messages.chunk,
              },
            ],
            apiKey: API_KEY,
            apiEndpoint: ENDPOINT,
            maxTokens: 300,
            jsonMode: true,
          });
          break;
        }
        // stage 2 is full-file summarizing
        case 2: {
          response = await promptAI({ models, messages: data.messages, apiKey: API_KEY, apiEndpoint: ENDPOINT, maxTokens: 300, jsonMode: true });
        }
      }
    } catch {}

    // next 4 lines are AI
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ path, key }));
  })
  .listen(3493);
