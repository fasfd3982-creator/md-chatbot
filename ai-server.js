async function promptAI({
  models,
  json_schema,
  tools = null,
  messages,
  apiKey,
  apiEndpoint,
  maxTokens = 1024,
  zdr = true,
  jsonMode = false,
  temperature = 0.2,
  effort,
  fullMessageObjForTools = false,
}) {
  const base = apiEndpoint.replace(/\/+$/, "");
  const url = base.endsWith("/chat/completions") ? base : `${base}/chat/completions`;
  const isOR = url.includes("openrouter.ai");

  const body = {
    messages,
    max_tokens: maxTokens,
    temperature,
    ...(tools && { tools }),
    ...(jsonMode && {
      response_format: {
        type: "json_schema",
        json_schema,
      },
    }),
    ...(isOR
      ? {
          models,
          ...(effort && { reasoning: { effort } }),
          ...(zdr && {
            provider: {
              zdr: true,
              data_collection: "deny",
              allow_fallbacks: false,
              only: ["Google Vertex", "Anthropic"],
            },
          }),
        }
      : {
          model: models[0],
          ...(effort && { reasoning_effort: effort }),
        }),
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
  return fullMessageObjForTools ? data.choices[0].message : data.choices[0].message.content;
}

const http = require("node:http");

try {
  process.loadEnvFile();
} catch {}

const API_KEY = process.env.API_KEY;
const ENDPOINT = process.env.ENDPOINT;

http
  .createServer(async (req, res) => {
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader("Access-Control-Allow-Headers", "Content-Type, Authorization");

    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }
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
    const stage = Number(getParam("stage"));

    console.log(data);

    if (key === API_KEY && getParam("password") !== process.env.PASSWORD) {
      res.writeHead(403, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: "Invalid password/No API Key provided", valid: false }));
      return;
    }

    console.log("passed API key / password check");

    try {
      switch (stage) {
        case 5: {
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify({ valid: true }));
          return;
        }
        // stage 1 is censoring
        case 1: {
          console.log("case 1");
          const raw = await promptAI({
            models: models[stage - 1],
            json_schema: {
              name: "pii_extraction",
              strict: true,
              schema: {
                type: "object",
                properties: {
                  pii: {
                    type: "array",
                    items: {
                      type: "object",
                      properties: {
                        text: { type: "string" },
                        type: { type: "string" },
                        formattedDate: { type: ["string", "null"] },
                      },
                      required: ["text", "type", "formattedDate"],
                      additionalProperties: false,
                    },
                  },
                },
                required: ["pii"],
                additionalProperties: false,
              },
            },
            messages: [
              {
                role: "system",
                content: `
Censor the text provided by the user. Censor out all PII, and return a JSON object.
The JSON object should be formatted as seen below. 
Dates:
Relative dates such as Tomorrow, or 2 weeks ago, should not be removed.
Partial dates such as July 4th or December 2026 should be removed if they contain a year.
- For partial dates not containing a year, such as July 4th, should not be removed.
- For partial dates containing a year, such as December 2026, should be removed. In that case, only censor the year (2026) and provide only the year for formattedDate.
Furthermore, censor only specific local or private details that could identify someone or their location, such as a transit line, specific school name, or specific local business. 
Do NOT censor general software, apps, games, school subjects, sports, hobbies, days of the week, or generic places (like "library" or "school"). For specific local or private details, use Other (Description) in "type".
Treat words inside double brackets like [[...]] the exact same way—do NOT censor them if they refer to general hobbies, sports, software, clubs, or school topics. However, if they contain any sensitive data, ALWAYS censor them.
**Remember, do not overcensor**. You should not overly censor chunks, only what you think is PII.
{
  "pii": 
  [
    {
      "type": "The type of word. Pick from this list: Person, Location, Date, Contact, Identifier, Year, Other (Description). For Other (Description), insert a one-word description of the censored text in (Description), such as Other (School).",
      "formattedDate": "If the value is a Date, format as YYYY-MM-DD. If the value is a Year, format as YYYY. Otherwise, return null",
      "text": "The base entity with possessive suffixes removed" 
    }
  ]
}
For example, with "
Date: 6/13/2026. Yesterday, I went to John's house. 
It's a long drive, since he lives in Northern Alabama, whereas I live in Minnesota. 
That's why I flew. I remember last year, on December 3rd, 2025, when we met up and 
played Super Smash Bros. I think that was when we took the Blue Line.", the JSON value returned should be 
{ 
"pii": [ 
{ "text": "John", "type": "Person", "formattedDate": null },
{ "text": "6/13/2026", "type": "Date", "formattedDate": "2026-06-13" },
{ "text": "Northern Alabama", "type": "Location", "formattedDate": null },
{ "text": "Minnesota", "type": "Location", "formattedDate": null },
{ "text": "December 3rd, 2025", "type": "Date", "formattedDate": "2025-12-03" },
{ "text": "Blue Line", "type": "Other (Transit)", "formattedDate": null }
]
}
In the text provided, it said "John's". However, "'s" is a possessive suffix, and so should be removed.
Yesterday is a relative date, and so should stay.
Super Smash Bros is a generic piece of context, and so should stay, as it cannot help someone be identified. Similarly, generic words like "Spanish", "Karate", "OnShape", or "Wednesday" are general context and should stay.
`,
              },
              {
                role: "user",
                content: "Censor this: " + data.chunk,
              },
            ],
            apiKey: key,
            apiEndpoint: endpoint,
            maxTokens: 600,
            jsonMode: true,
            effort: "none",
          });
          const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify(parsed));
          return;
        }
        // stage 2 is full-file summarizing
        case 2: {
          console.log("Stage 2");
          console.log(data);
          const raw = await promptAI({
            models: models[stage - 1],
            messages: [
              {
                role: "system",
                content: `Summarize the provided entry. Be objective, and note the most important, interesting, or unusual events.
                Write in the second person, using "you", "your", etc.
                Provide a summary, with 2-4 dense, factual sentences, as well as other parameters. The response should be a JSON object.
                Do not smooth over setbacks or uncertainties, and preserve exact statistics (such as preserving "I got 40% to my $1000 savings goal!").
                For coolness, interestingness, unusualness, and fun, provide objective scores based on the day's events, as a number between 1 and 10. 
                Use these anchors: 1 = completely routine/mundane, 5 = moderately notable, 10 = once-in-a-year standout. 
                For themes, provide an array of words or phrases that were general themes of the day; e.g. ["coding", "chipotle", "friends"]. If a ## Links section is provided, include all links as themes. 
                For mood, provide a one-word description for the general mood; e.g. "fun", "bored", "chill".
                When writing summaries, preserve all bracketed tags, such as [PERSON_1] or [LOCATION_3] as they are. Do not mention tags or formatting rules in the summary
                 `,
              },
              {
                role: "user",
                content: "Summarize this: " + data.entry.content,
              },
            ],
            apiKey: key,
            apiEndpoint: endpoint,
            maxTokens: 900,
            jsonMode: true,
            effort: "none",
            json_schema: {
              name: "summary",
              strict: true,
              schema: {
                type: "object",
                properties: {
                  summary: { type: "string" },
                  unusualness: { type: "number", description: "Score from 1 to 10" },
                  interestingness: { type: "number", description: "Score from 1 to 10" },
                  coolness: { type: "number", description: "Score from 1 to 10" },
                  fun: { type: "number", description: "Score from 1 to 10" },
                  mood: { type: "string" },
                  themes: { type: "array", items: { type: "string" } },
                },
                required: ["summary", "unusualness", "interestingness", "coolness", "fun", "mood", "themes"],
                additionalProperties: false,
              },
            },
          });
          console.log(raw);
          const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify(parsed));
          return;
        }
        case 3: {
          console.log(data);
          const response = await promptAI({
            models: models[stage - 1],
            fullMessageObjForTools: true,
            messages: [
              {
                role: "system",
                content: `Use all provided summaries to answer the user's question objectively. Do not sugarcoat, bend the truth, or otherwise change answers to better suit the user. When responding, preserve all bracketed tags, such as [PERSON_3] or [RESTAURANT_7]. Keep all dates from summaries in YYYY-MM-DD format.`,
              },
              {
                role: "user",
                content: [
                  {
                    type: "text",
                    text: "These are my summaries:\n" + (data.summaries || ""),
                    cache_control: { type: "ephemeral" },
                  },
                ],
              },
              ...(data?.messages || []),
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
            maxTokens: 5092,
            effort: "low",
          });
          console.log(response);
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify(response));
          return;
        }
        case 4: {
          console.log("Stage 4");
          console.log(data);
          const raw = await promptAI({
            models: models[stage - 1],
            messages: [
              {
                role: "system",
                content: `Based on the user's prompt, give a name for the chat and a description for the chat. The name should be a brief
                overview of the general idea of the chat, 5 words at most. The description should go into a bit more detail, while still
                staying short, at 1 sentence at most.`,
              },
              {
                role: "user",
                content: "This is my prompt: " + data.prompt,
              },
            ],
            apiKey: key,
            apiEndpoint: endpoint,
            maxTokens: 200,
            jsonMode: true,
            effort: "none",
            json_schema: {
              name: "metadata",
              strict: true,
              schema: {
                type: "object",
                properties: {
                  name: { type: "string", description: "5 words at most." },
                  description: { type: "string", description: "1 sentence at most." },
                },
                required: ["name", "description"],
                additionalProperties: false,
              },
            },
          });
          console.log(raw);
          const parsed = typeof raw === "string" ? JSON.parse(raw) : raw;
          res.writeHead(200, { "Content-Type": "application/json" });
          res.end(JSON.stringify(parsed));
          return;
        }
      }
      res.writeHead(400, { "Content-Type": "application/json" });
      res.end(JSON.stringify({ error: `Unknown stage: ${stage}` }));
      return;
    } catch (err) {
      console.log(err.message);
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
