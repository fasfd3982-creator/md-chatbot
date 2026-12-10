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
    ...(isOR
      ? {
          models,
          ...(zdr && {
            provider: {
              zdr: true,
              data_collection: "deny",
              allow_fallbacks: false,
              only: ["Google Vertex", "Anthropic"], // Strictly first-party Vertex + Anthropic ZDR only!
            },
          }),
        }
      : { model: models[0] }),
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
      const v = url.searchParams.get(name);
      if (v !== "null" || !v) return v;
    }

    const key = getParam("key") === "null" ? API_KEY : getParam("key") || API_KEY;
    const endpoint = getParam("endpoint") === "null" ? ENDPOINT : getParam("endpoint") || ENDPOINT;
    const models = data.models;
    const stage = getParam("stage");

    if (key === API_KEY && getParam("password") !== process.env.PASSWORD) {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Invalid password/No API Key provided" }));
      return;
    }

    try {
      let response;
      switch (stage) {
        // stage 1 is censoring
        case 1: {
          response = await promptAI({
            models: models[stage - 1],
            messages: [
              {
                role: "system",
                content: `Remove all Personally Identifiable Information from this text. All names, locations, and other information that can identify a person should be removed. Keep generic/unspecific names for context, such as games, public tools, etc. If unsure about whether something counts as generic/unspecific, or if it can compromise privacy, censor it for safety. Return all dates as well, as an object containing the date, however it exists in the text. For dates, also calculate the amount of days between the day the text was written (provided) and the date, and add a "daysFromEntry" parameter. Do not censor/flag any names of days, such as "monday". Return exact substrings as they appear in the text so they can be replaced. Respond in a JSON object. The object should contain one entry, with "pii" as the key and an array of censoring objects. Each object should be formatted like this: {"text": "the name/location/phrase to be censored", "type": "what type of information it is - a name, location, etc. Use only one-word phrases"}. Example: In the sentence 'The date is 12/06/2026. On Saturday, I went over to John's house. He lives in Northern Alabama. After that, we played Super Smash Bros. Yesterday was December 5, 2026.' should return {"pii": [{"text": "John", "type": "Name"}, {"text": "Northern Alabama", "type": "Location"}, {"text": "12/06/2026", "type": "Date", "daysFromEntry": "0"}, {"text": "December 5, 2026", "type": "Date", "daysFromEntry": "-1"}]}. John and Northern Alabama are names and locations, so those would be removed. 12/06/2026 and December 5, 2026 are dates, and so should be removed. 12/06/2026 is the date of writing, and so is 0 days from entry. December 5, 2026 is one day before the day of writing, and so days from entry is -1. Saturday is the name of a day, and thus should stay. Super Smash Bros is a generic name and provides context without compromising privacy, so it should stay.`,
              },
              {
                role: "user",
                content: "Censor this: " + data.chunk,
              },
            ],
            apiKey: key,
            apiEndpoint: endpoint,
            maxTokens: 300,
            jsonMode: true,
          });
          break;
        }
        // stage 2 is full-file summarizing
        case 2: {
          response = await promptAI({
            models: models[stage - 1],
            messages: [
              {
                role: "system",
                content: `Summarize the provided entry. Be objective, and note all matters of importance, interesting things, or unusual things. Provide a 2-4 sentence summary, as well as other parameters. The response should be a JSON object, formatted like this: {"summary": "text", "unusualness": 6, "interestingness": 3, "coolness": 2, "fun": 7, "themes": ["theme 1", "theme 2"], "mood": "oneword"}. For coolness, interestingness, unusualness, and fun, provide objective entries based on the day's events, as a number between 1 and 10. For themes, provide an array of words or phrases that were general themes of the day; e.g. ["coding", "chipotle", "friends"]. If a ## Links section is provided, include all links as themes. For mood, provide a one-word description for the general mood; e.g. "fun", "bored", "chill". When writing summaries, preserve all bracketed tags, such as [PERSON_1] or [LOCATION_3] as they are. `,
              },
              {
                role: "user",
                content: "Summarize this: " + data.entry,
              },
            ],
            apiKey: key,
            apiEndpoint: endpoint,
            maxTokens: 750,
            jsonMode: true,
          });
          break;
        }
        case 3: {
          response = await promptAI({
            models: models[stage - 1],
            messages: data.messages || [
              {
                role: "system",
                content: `Use all provided summaries to answer the user's question objectively. Do not sugarcoat, bend the truth, or otherwise change answers to better suit the user. When responding, preserve all bracketed tags, such as [PERSON_3] or [RESTAURANT_7].`,
              },
              {
                role: "user",
                content: "This is my question: " + data.prompt + ". Use these summaries: " + data.summaries,
              },
            ],
            tools: [
              {
                type: "function",
                function: {
                  name: "get_entry",
                  description: "Get the full text for an entry, instead of the summary. Do not use unnecessarily.",
                  strict: true,
                  parameters: {
                    type: "object",
                    properties: {
                      date: {
                        type: "string",
                        description: "Date of the entry. Must be formatted as YYYY-MM-DD.",
                      },
                    },
                    required: ["date"],
                    additionalProperties: false,
                  },
                },
              },
            ],
            apiKey: key,
            apiEndpoint: endpoint,
            maxTokens: 2048,
          });
        }
      }
      res.writeHead(200, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ response }));
      return;
    } catch (err) {
      res.writeHead(500, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: err.message }));
      return;
    }

    // next 4 lines are AI
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ path, key }));
  })
  .listen(3493, "0.0.0.0", () => {
    console.log("listening on port 3493");
  });
