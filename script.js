//////////////////////
// HELPER FUNCTIONS //
//////////////////////
//#region Helper Functions

async function writeSettings(k, v) {
  if (!k || !v) return;
  if (!output) {
    console.warn("No output directory configured, no data is being saved!");
    return;
  }
  if (!outputContents) outputContents = readDir(output);
  if (v instanceof FileSystemDirectoryHandle) {
    setIdb(k, v);
    return;
  }
  console.log(outputContents.files["SETTINGS.JSON"]);
  const jsonData = JSON.parse(outputContents.files["SETTINGS.JSON"].content);
  if (!jsonData) {
    await writeFile(output, "SETTINGS.JSON", JSON.stringify({ k: v }));
    return;
  }
  jsonData[k] = v;
  writeFile(output, "SETTINGS.JSON", JSON.stringify(jsonData));
}

async function readSettings(k) {
  if (["inputDir", "outputDir"].includes(k)) return await getIdb(k);
  if (typeof outputContents === "undefined") return undefined;
  if (!outputContents.files) return undefined;
  console.log(outputContents.files);
  return JSON.parse(outputContents.files["SETTINGS.JSON"].content)[k];
}

// my own helpers
function get(el) {
  return document.getElementById(el);
}

function make(type) {
  return document.createElement(type);
}

// ai helpers for indexedDB, just for a few settings
// reason for this is that you can't store fileDirectorySystemHandles in JSON files,
// so need to store just those in indexedDB, other things will be in the JSON setting file
const db = (m, k, v) =>
  new Promise((r, j) => {
    const q = indexedDB.open("db", 1);
    q.onupgradeneeded = () => q.result.createObjectStore("s");
    q.onsuccess = () => {
      const t = q.result.transaction("s", m).objectStore("s");
      const x = m === "readwrite" ? t.put(v, k) : t.get(k);
      x.onsuccess = () => r(x.result);
      x.onerror = () => j(x.error);
    };
    q.onerror = () => j(q.error);
  });

// Clean aliases
const setIdb = (k, v) => db("readwrite", k, v);
const getIdb = (k) => db("readonly", k);

//#endregion
/////////////////////
// INITIALIZE VARS //
/////////////////////
//#region Intialize Variables
let inputContents, outputContents;

let input = await readSettings("inputDir");
let output = await readSettings("outputDir");

function updateDirectoryTexts() {
  if (input) {
    get("pickInputFolder").textContent += " (currently " + input.name + ")";
  }
  if (output) {
    get("pickOutputFolder").textContent += " (currently " + output.name + ")";
  }
}

function save() {
  updateDirectoryTexts();
  writeSettings("inputDir", input);
  writeSettings("outputDir", output);
  writeSettings("dayShift", dayShift);
}

inputContents = input ? await readDir(input) : {};
outputContents = output ? await readDir(output) : {};
console.log(input, output);
console.log(inputContents, outputContents);

console.log(await readSettings("dayShift"));
const dayShift = (await readSettings("dayShift")) || Math.floor(45 * 7 * Math.floor(Math.random() * 3 + 1)) + Math.floor(15 * Math.random());

save();

//#endregion
/////////////////////////
// DOM & HTML HANDLERS //
/////////////////////////
//#region DOM & HTML Handlers

const list = get("chat-list");
for (const item of Object.values((await readSettings("chat-list")) || {})) {
  // [ { uuid: ..., display: ... } ... ]
  const d = make("div");
  d.dataset.uuid = item.uuid;
  d.classList.add("chat-list-item");
  list.append(d);
  const h = make("h3");
  h.textContent = item.name;
  d.append(h);
  const p = make("p");
  p.textContent = item.description;
  d.append(p);
}

//#endregion
////////////////////////
// AI & FILE HANDLERS //
////////////////////////
//#region AI & File Handlers

const API_KEY = null;
const API_ENDPOINT = null;
const MODELS_TO_USE = [
  ["google/gemini-2.5-flash-lite", "google/gemini-3.1-flash-lite" /*"liquid/lfm-2.5-24b-a2b", "deepseek/deepseek-v4-flash"*/],
  ["~anthropic/claude-haiku-latest" /*"openai/gpt-6-luna"*/],
  ["~anthropic/claude-sonnet-latest"],
];
const SERVER_URL = "http://localhost:3493";
// this function written by me
function checkType(file) {
  const arr = file.name.split(".");
  return arr[arr.length - 1].toLowerCase();
}
// these few helper functions written by ai (except for some bits)
async function readDir(dir) {
  let files = {};
  for await (const entry of dir.values()) {
    if (entry.kind === "file") {
      const file = await entry.getFile();
      // this line written by me (underneath )
      if (["md", "json", "html", "css", "txt", "js"].includes(checkType(file)))
        files[file.name] = {
          name: file.name,
          content: await file.text(),
          lastModified: file.lastModified,
        };
    } else {
      // this bit also me
      files[entry.name] = await readDir(entry);
    }
  }
  return { name: dir.name, files };
}

async function writeFile(dir, name, content) {
  const fileHandle = await dir.getFileHandle(name, { create: true });
  const writable = await fileHandle.createWritable();
  await writable.write(content);
  await writable.close();
}

// end ai section

function flattenDir(dir) {
  const files = dir?.files || {};
  const f = [];
  for (const item of Object.values(files)) {
    if (item.files) {
      f.push(...flattenDir(item));
    } else {
      f.push(item);
    }
  }
  return f;
}

async function server(msg, stage) {
  console.log(msg, stage);
  if (!msg || !stage) return;
  const params = new URLSearchParams({
    stage,
    key: API_KEY,
    endpoint: API_ENDPOINT,
    password: get("password").value,
  });
  msg.models = MODELS_TO_USE;
  const f = await fetch(`${SERVER_URL}?${params.toString()}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(msg),
  });
  const res = await f.json();
  console.log("response", res);
  return res;
}

function chunkMDFile(file) {
  // break on paragraph breaks, and max of 1000 chars
  const chunks = file
    .replace(/\r\n/g, "\n")
    .split("\n\n")
    .map((p) => {
      return p.trim();
    })
    .filter(Boolean);
  let properchunks = [];
  while (chunks.length > 0) {
    const chunk = chunks.shift();
    if (chunk.length > 1000) {
      let bestIdx = -1;
      const midpoint = Math.round(chunk.length / 2);
      for (let idx = Math.round(chunk.length / 8); idx < chunk.length; idx++) {
        // this whitespace test was given to me by ai
        if (/\s/.test(chunk[idx])) {
          if (Math.abs(midpoint - bestIdx) > Math.abs(midpoint - idx)) {
            bestIdx = idx;
          }
        }
        if (Math.abs(midpoint - bestIdx) < Math.abs(midpoint - idx) || idx > Math.round((chunk.length * 7) / 8)) {
          break;
        }
      }
      // need to slice at at least chunk.length / 8 so you don't cut too much
      // but if you don't slice with no bestIdx it'll just stay the same
      // and never change, since it'll keep getting sliced at idx 0
      if (bestIdx === -1) {
        const c1 = chunk.slice(0, Math.round(chunk.length / 8)).trim();
        const c2 = chunk.slice(Math.round(chunk.length / 8)).trim();
        chunks.push(c1);
        chunks.push(c2);
      } else {
        const c1 = chunk.slice(0, bestIdx).trim();
        const c2 = chunk.slice(bestIdx).trim();
        chunks.push(c1);
        chunks.push(c2);
      }
    } else {
      properchunks.push(chunk);
    }
  }
  return properchunks;
}

async function pickInputFolder() {
  // since you only need to read the input folder not write to it as well ykyk
  input = await window.showDirectoryPicker({ mode: "read" });
  inputContents = input ? await readDir(input) : {};
  console.log(input, inputContents);
  save();
}

async function pickOutputFolder() {
  output = await window.showDirectoryPicker({ mode: "readwrite" });
  outputContents = output ? await readDir(output) : {};
  console.log(output, outputContents);
  save();
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const newSpot = Math.floor(Math.random() * (i + 1));
    [arr[newSpot], arr[i]] = [arr[i], arr[newSpot]];
  }
  return arr;
}

async function censor() {
  let chunks = [];
  inputContents = await readDir(input);
  console.log("running", inputContents, input);
  const files = flattenDir(inputContents);
  for (const file of files) {
    const content = chunkMDFile(file.content);
    for (let i = 0; i < content.length; i++) {
      const c = content[i];
      chunks.push({ name: file.name, lastModified: file.lastModified, chunk: c, i });
    }
  }
  const rewriteAll = confirm("Re-censor all files? If canceled, only updated/new ones will be censored");
  if (!rewriteAll) {
    for (const f of files) {
    }
  }
  chunks = shuffle(chunks);
  const newFiles = {};
  // this helper function is ai
  const shiftDate = (ymd, delta = 0, offset = dayShift) => {
    console.log(ymd, delta, offset);
    const r = new Date(Date.parse(`${ymd}T12:00:00Z`) + (delta + offset) * 864e5).toISOString().slice(0, 10);
    console.log(r);
    return r;
  };
  const getDaysDiff = (ymd) => {
    return Math.round((Date.parse(`${ymd}T12:00:00Z`) - Date.now()) / 864e5);
  };
  const numbers = {};

  const updateDisplay = (current = chunksCensored, total = totalChunks, fileCount = totalFiles) => {
    get("censoringStatus").textContent = current + " / " + total + " chunks censored (" + fileCount + " total files)";
  };

  const totalChunks = chunks.length;
  const totalFiles = files.length;

  let chunksCensored = 0;

  for (const c of chunks) {
    try {
      chunksCensored += 1;
      const raw = await server({ chunk: c.chunk, models: MODELS_TO_USE }, 1);
      let piis = (raw.pii || []).sort((a, b) => b.text.length - a.text.length);
      let censoredChunk = c.chunk;
      const i = c.i;
      const date = c.name.slice(0, 10);
      for (const pii of piis) {
        // so what you want to do - for each type of PII, assign each unique text for it a number
        let number = 1;
        if (!pii.type) pii.type = "UNSPECIFIED_TYPE";
        if (pii.type.toUpperCase().includes("OTHER")) pii.type.replace("OTHER (", "").replace(")", "");
        if (!numbers[pii.type.toUpperCase()]) {
          numbers[pii.type.toUpperCase()] = [{ name: pii.text.toUpperCase(), number: 1 }];
        } else {
          let found = false;
          for (const item of numbers[pii.type.toUpperCase()]) {
            number += 1;
            if (item.name === pii.text.toUpperCase()) {
              number = item.number;
              found = true;
            }
          }

          if (!found) {
            number = numbers[pii.type.toUpperCase()].length + 1;
            numbers[pii.type.toUpperCase()].push({ name: pii.text.toUpperCase(), number });
          }
        }
        // this regex logic is ai
        const escaped = pii.text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        const prefix = /^\w/.test(pii.text) ? "(?<!\\w)" : "";
        const suffix = /\w$/.test(pii.text) ? "(?!\\w)" : "";
        const regex = new RegExp(`${prefix}${escaped}${suffix}`, "gi");

        if (pii.type.toLowerCase() === "date" && pii.formattedDate) {
          try {
            censoredChunk = censoredChunk.replace(regex, shiftDate(date, getDaysDiff(pii.formattedDate)));
          } catch {
            censoredChunk = censoredChunk.replace(regex, `[${pii.type.toUpperCase()}_${number}]`);
          }
        } else {
          censoredChunk = censoredChunk.replace(regex, `[${pii.type.toUpperCase()}_${number}]`);
        }
      }
      if (!newFiles[c.name]) newFiles[c.name] = [];
      newFiles[c.name][i + 1] = censoredChunk;
      newFiles[c.name][0] = date + "," + c.lastModified;
      updateDisplay();
    } catch (err) {
      chunksCensored -= 1;
      console.log(err.message);
    }
  }

  const formattedFiles = [];
  for (const chunks of Object.values(newFiles)) {
    const d = shiftDate(chunks[0].split(",")[0], 0);
    chunks[0] = d + "," + chunks[0].split(",")[1];
    formattedFiles.push({ content: chunks.join("\n\n"), date: d });
  }

  for (const file of formattedFiles) {
    await writeFile(output, file.date + ".md", file.content);
  }
}

//#endregion
////////////////////
// Init Functions //
////////////////////
//#region Init Functions

function setupEventListeners() {
  const eventListeners = [
    { id: "pickInputFolder", f: pickInputFolder },
    { id: "pickOutputFolder", f: pickOutputFolder },
    { id: "censorFiles", f: censor },
  ];

  for (const e of eventListeners) {
    if (!get(e.id) || typeof e.f !== "function") continue;
    get(e.id).addEventListener(e?.t || "click", e.f);
    console.log("added ", e.f, "to", e.id);
  }
}

setupEventListeners();

//#endregion
