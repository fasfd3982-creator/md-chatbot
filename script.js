//////////////////////
// HELPER FUNCTIONS //
//////////////////////
//#region Helper Functions

async function writeSettings(k, v, arr = null, d = "SETTINGS.JSON") {
  if ((!k || !v) && !arr) return;
  if (!output) {
    console.warn("No output directory configured, no data is being saved!");
    return;
  }
  if (!outputContents) outputContents = await readDir(output);

  console.log(outputContents.files[d]);
  const jsonData = JSON.parse(outputContents?.files?.[d]?.content ?? "{}");
  if (v instanceof FileSystemDirectoryHandle) {
    setIdb(k, v);
    return;
  }
  if (!jsonData && arr === null) {
    await writeFile(output, d, JSON.stringify({ [k]: v }));
    return;
  }
  if (arr !== null) {
    for (const [k, v] of arr) {
      if (v instanceof FileSystemDirectoryHandle) {
        setIdb(k, v);
        continue;
      }
      jsonData[k] = v;
    }
  }
  if (arr === null) jsonData[k] = v;
  await writeFile(output, d, JSON.stringify(jsonData));
  outputContents.files[d] = { name: d, content: JSON.stringify(jsonData) };
}

async function readSettings(k, d = "SETTINGS.JSON") {
  if (["inputDir", "outputDir"].includes(k)) return await getIdb(k);
  if (typeof outputContents === "undefined") return undefined;
  if (!outputContents.files) return undefined;
  console.log(outputContents.files);
  return JSON.parse(outputContents?.files?.[d]?.content ?? "{}")[k];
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
let hasInit = false;
async function checkInit() {
  if (!output || !input) return;
  hasInit = (await output.queryPermission({ mode: "readwrite" })) === "granted" && (await input.queryPermission({ mode: "read" })) === "granted";
}
async function initFiles() {
  hasInit = (await output.requestPermission({ mode: "readwrite" })) === "granted" && (await input.requestPermission({ mode: "read" })) === "granted";
}

let input = await readSettings("inputDir");
let output = await readSettings("outputDir");

await checkInit();

if (!hasInit) {
  get("initBtn").style.display = "block";
  get("initBtn").addEventListener("click", async () => {
    try {
      input = await readSettings("inputDir");
      output = await readSettings("outputDir");
      await initFiles();
      if (hasInit) {
        get("initBtn").style.display = "none";
        inputContents = input ? await readDir(input) : {};
        outputContents = output ? await readDir(output) : {};
        await save();
      }
    } catch (err) {
      alert("Failed to get folders!" + err.message);
    }
  });
}

let inputContents, outputContents;

// now that initFiles has run, actually declare input and output
input = hasInit ? await readSettings("inputDir") : null;
output = hasInit ? await readSettings("outputDir") : null;

get("pickInputFolder").dataset.originalText = get("pickInputFolder").textContent;
get("pickOutputFolder").dataset.originalText = get("pickOutputFolder").textContent;

function updateDirectoryTexts() {
  if (input) {
    get("pickInputFolder").textContent = get("pickInputFolder").dataset.originalText + " (currently " + input.name + ")";
  }
  if (output) {
    get("pickOutputFolder").textContent = get("pickOutputFolder").dataset.originalText + " (currently " + output.name + ")";
  }
}

async function save() {
  updateDirectoryTexts();
  await writeSettings(null, null, [
    ["inputDir", input],
    ["outputDir", output],
    ["dayShift", dayShift],
    ["lastModifiedUUIDS", lastModifiedUUIDS],
    ["numbers", numbers],
  ]);
  // await writeSettings("outputDir", output);
  // await writeSettings("dayShift", dayShift);
  // await writeSettings("lastModifiedUUIDS", lastModifiedUUIDS);
  // await writeSettings("numbers", numbers);
}

inputContents = input ? await readDir(input) : {};
outputContents = output ? await readDir(output) : {};
console.log(input, output);
console.log(inputContents, outputContents);

const dayShift = (await readSettings("dayShift")) || Math.floor(45 * 7 * Math.floor(Math.random() * 3 + 1)) + Math.floor(15 * Math.random());

const lastModifiedUUIDS = (await readSettings("lastModifiedUUIDS")) ?? {}; // name: { lastModified: 17..., uuid: 34wkj... }

let numbers = (await readSettings("numbers")) ?? {};

await save();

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

const shiftDate = (ymd, delta = 0, offset = dayShift) => {
  console.log(ymd, delta, offset);
  const r = new Date(Date.parse(`${ymd}T12:00:00Z`) + (delta + offset) * 864e5).toISOString().slice(0, 10);
  console.log(r);
  return r;
};
const getDaysDiff = (d1, d2) => Math.round((Date.parse(`${d2}T12:00:00Z`) - Date.parse(`${d1}T12:00:00Z`)) / 864e5);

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
  await save();
}

async function pickOutputFolder() {
  output = await window.showDirectoryPicker({ mode: "readwrite" });
  outputContents = output ? await readDir(output) : {};
  console.log(output, outputContents);
  await save();
}

function shuffle(arr) {
  for (let i = arr.length - 1; i > 0; i--) {
    const newSpot = Math.floor(Math.random() * (i + 1));
    [arr[newSpot], arr[i]] = [arr[i], arr[newSpot]];
  }
  return arr;
}

/////// STAGE 1 - CENSORING ///////

let chunksCensored = 0;

let newFiles = {};

let uuidMap = (await readSettings("uuidMap")) ?? {};

async function censorChunk(c, totalChunks, totalFiles) {
  let newFiles = {};

  const updateDisplay = (i, current = chunksCensored, total = totalChunks, fileCount = totalFiles) => {
    get("censoringStatus").textContent = current + " / " + total + " chunks censored (" + fileCount + " total files)";
  };
  try {
    const raw = await server({ chunk: c.chunk, models: MODELS_TO_USE }, 1);
    chunksCensored += 1;
    let piis = (raw.pii || []).sort((a, b) => b.text.length - a.text.length);
    let censoredChunk = c.chunk;
    const i = c.i;
    const date = c.name.slice(0, 10);
    for (const pii of piis) {
      // so what you want to do - for each type of PII, assign each unique text for it a number
      let number = 1;
      if (!pii.type) pii.type = "UNSPECIFIED_TYPE";
      if (pii.type.toUpperCase().includes("OTHER (")) pii.type = pii.type.toUpperCase().replace("OTHER (", "").replace(")", "");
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
          censoredChunk = censoredChunk.replace(regex, shiftDate(date, getDaysDiff(date, pii.formattedDate)));
        } catch {
          censoredChunk = censoredChunk.replace(regex, `[${pii.type.toUpperCase()}_${number}]`);
        }
      } else {
        censoredChunk = censoredChunk.replace(regex, `[${pii.type.toUpperCase()}_${number}]`);
      }
    }
    if (!newFiles[c.name]) newFiles[c.name] = [];
    newFiles[c.name][i + 1] = censoredChunk;
    newFiles[c.name][0] = date + "," + c.lastModified + "," + c.uuid;
    updateDisplay();
  } catch (err) {
    //chunksCensored -= 1;
    console.log(err.message);
  }

  return newFiles;
}

async function censorBatch(newFiles, cSet, totalChunks, totalFiles) {
  const promises = [];
  for (const c of cSet) {
    promises.push(censorChunk(c, totalChunks, totalFiles));
  }
  const returns = await Promise.all(promises);
  await save();
  // now we have an array of all of the newFiles, so we have to combine them and combine them into the original newFiles as well
  let newNewFiles = structuredClone(newFiles);
  for (const nf of returns) {
    for (const [k, v] of Object.entries(nf)) {
      if (newNewFiles[k]) {
        let mergedArray = [];
        for (const j in newNewFiles[k]) {
          mergedArray[j] = newNewFiles[k][j];
        }
        for (const j in v) {
          mergedArray[j] = v[j];
        }
        newNewFiles[k] = mergedArray;
        continue;
      }
      newNewFiles[k] = v;
    }
  }
  return newNewFiles;
}

async function censor() {
  let chunks = [];
  inputContents = await readDir(input);
  outputContents = await readDir(output);
  console.log("running", inputContents, input);
  const files = flattenDir(inputContents);
  const rewriteOnlyNew = confirm("Censor only new files? If canceled, all files will be re-censored");

  const settingsFileData = (await readSettings("files")) ?? {};
  // this will be stored as { name: { name, uuid, lastModified } }
  for (let i = files.length - 1; i >= 0; i--) {
    const f = files[i];
    if (!lastModifiedUUIDS[f.name]) {
      // the file name isn't stored in lastModifiedUUIDS
      lastModifiedUUIDS[f.name] = { uuid: crypto.randomUUID() }; // write it in, with a random UUID
      continue;
    }
    const uuid = lastModifiedUUIDS[f.name].uuid;
    // since it passed the check, that means it does exist in lastModifiedUUIDS. Now, check if it exists on disk
    if (!outputContents.files?.[uuid + ".md"]) continue;
    // it also exists on disk. Finally, check if it has changed
    if (f.lastModified === settingsFileData[f.name]?.lastModified && rewriteOnlyNew) files.splice(i, 1);
  }
  await save();
  for (const file of files) {
    const content = chunkMDFile(file.content);
    for (let i = 0; i < content.length; i++) {
      const c = content[i];
      chunks.push({ name: file.name, lastModified: file.lastModified, chunk: c, i, uuid: lastModifiedUUIDS[file.name].uuid });
    }
  }
  chunks = shuffle(chunks);
  newFiles = {};
  // this helper function is ai
  const shiftDate = (ymd, delta = 0, offset = dayShift) => {
    console.log(ymd, delta, offset);
    const r = new Date(Date.parse(`${ymd}T12:00:00Z`) + (delta + offset) * 864e5).toISOString().slice(0, 10);
    console.log(r);
    return r;
  };

  const totalChunks = chunks.length;
  const totalFiles = files.length;

  chunksCensored = 0;

  const batchSize = 5;
  for (let r = 0; r < chunks.length; r += batchSize) {
    const cSet = chunks.slice(r, r + batchSize);
    newFiles = await censorBatch(newFiles, cSet, totalChunks, totalFiles);
  }

  console.log(chunks);

  const formattedFiles = [];
  const fData = (await readSettings("files")) ?? {};
  for (const [name, chunks] of Object.entries(newFiles)) {
    const split = chunks[0].split(",");
    const uuid = split[2];
    console.log(uuid, split);
    const d = shiftDate(split[0], 0);
    chunks[0] = d + "," + split[1] + "," + split[2];

    formattedFiles.push({ content: chunks.slice(1).join("\n\n"), date: d, uuid });
    fData[name] = { name, uuid, lastModified: Number(split[1]), date: d };
    uuidMap[uuid] = { name, date: d };
  }
  await writeSettings("files", fData);
  await writeSettings("uuidMap", uuidMap);
  console.log(formattedFiles);

  for (const file of formattedFiles) {
    await writeFile(output, file.uuid + ".md", file.content);
  }
}

/////// STAGE 2 - SUMMARIZING ///////

const forbiddenEntries = ["SETTINGS.JSON", "SUMMARIES.JSON"];

async function summarizeFile(file, date, name) {
  if (!name) {
    console.warn("No name!");
    return;
  }
  if (forbiddenEntries.includes(name)) return;
  const response = await server({ entry: file, models: MODELS_TO_USE }, 2);
  response.date = date;
  return response;
}

async function summarizeBatch(fileSet) {
  const promises = [];
  for (const f of fileSet) {
    promises.push(summarizeFile(f.content, f.date, f.name));
  }
  return await Promise.allSettled(promises);
}

async function summarizeAll() {
  console.log("summarizing");
  inputContents = await readDir(input);
  outputContents = await readDir(output);
  const files = shuffle(
    Object.values(outputContents.files)
      .filter((v) => !forbiddenEntries.includes(v.name))
      .filter((v) => {
        return inputContents.files[uuidMap[v.name.replace(".md", "")].name];
      }),
  );
  const batchSize = 5;
  let summaries = [];
  console.log(files.length, files);
  for (let i = 0; i < files.length; i += batchSize) {
    const batch = files.slice(i, i + batchSize).map((f) => ({ content: f.content, name: f.name, date: uuidMap[f.name.replace(".md", "")].date }));
    console.log(files + " and " + batch);
    for (let f of batch) {
      f = { content: f, date: uuidMap[f.name.replace(".md", "")].date };
    }
    const raw = await summarizeBatch(batch);

    for (let r of raw) {
      r = r.value;
      const formatted = `${shiftDate(r.date, 0)} | ${r.mood} | ${r.interestingness} ${r.coolness} ${r.unusualness} ${r.fun} | ${r.themes.join(" ")} | ${r.summary.replaceAll("|", "-")}`;
      summaries.push({ content: formatted, date: r.date.replace(".md", "") });
    }
  }
  console.log("end loop");
  console.log(summaries);
  // now summaries is an object like this [ "date | ...", ... ]
  summaries = summaries.sort((a, b) => Date.parse(a.date) - Date.parse(b.date)).map((v) => v.content);
  console.log("new summaries");
  console.log(summaries);
  writeFile(output, "SUMMARIES.JSON", JSON.stringify({ summaries }));
}

async function runStages1And2() {
  await censor();
  console.log("censored");
  await summarizeAll();
  console.log("summarized");
  get("censorFiles").textContent = "Done!";
  get("censorFiles").style.backgroundColor = "green";
  setTimeout(() => {
    get("censorFiles").textContent = "Scan, Censor, and Summarize";
    get("censorFiles").style.background = getStyle("--accent");
  }, 2500);
}

//#endregion
//////////////////////////
// HTML & CHAT HANDLERS //
//////////////////////////
//#region HTML & Chat Handlers

let sidebarOpen = true;

function updateSidebar() {
  sidebarOpen = !sidebarOpen;
  get("text-main").style.gridTemplateColumns = sidebarOpen ? "10% 90%" : "2% 98%";
  get("updateSidebarBtn").textContent = sidebarOpen ? "<" : ">";
}

function getStyle(name, el = document.documentElement) {
  return getComputedStyle(el)
    .getPropertyValue(name.startsWith("--") ? name : "--" + name)
    .trim();
}

function setStyle(name, value, el = document.documentElement) {
  el.style.setProperty(name.startsWith("--") ? name : "--" + name, value);
}

function showPopup(name) {
  if (!name) return;
  get(name + "Popup").style.display = "flex";
}

function hidePopups() {
  for (const popup of document.querySelector(".popup")) {
    popup.style.display = "none";
  }
}

async function setTheme(theme) {
  // these themes were made by AI, because i have no skill in picking colors
  const themes = {
    "Slate Charcoal": { name: "Slate Charcoal", bg: "#121214", main: "#1e1e22", hover: "#2a2a30", accent: "#3b82f6", sub: "#9ca3af", text: "#f3f4f6", border: "#2a2a30" },
    "Velvet Dusk": { name: "Velvet Dusk", bg: "#13111c", main: "#1f1b2e", hover: "#2c2640", accent: "#a855f7", sub: "#a59eb8", text: "#f5f3ff", border: "#2c2640" },
    "Deep Abyss": { name: "Deep Abyss", bg: "#0b111a", main: "#141e2e", hover: "#1e2c42", accent: "#38bdf8", sub: "#8ca0b8", text: "#f0f6fc", border: "#1e2c42" },
    "Ember Charcoal": { name: "Ember Charcoal", bg: "#141211", main: "#211d1b", hover: "#2e2825", accent: "#f59e0b", sub: "#a69b95", text: "#faf7f5", border: "#2e2825" },
    "Crisp Paper": { name: "Crisp Paper", bg: "#f4f5f7", main: "#ffffff", hover: "#e9ecf0", accent: "#2563eb", sub: "#64748b", text: "#111827", border: "#e9ecf0" },
  };
  // bg
  // main
  // hover
  // accent
  // sub
  // text
  // border
  const selected = themes[theme];
  if (!selected) return;
  currentTheme = selected.name;
  await writeSettings("theme", currentTheme);
  for (const [k, v] of Object.entries(selected).filter((v) => v[0] !== "name")) {
    setStyle(k, v);
  }
}

let currentTheme = await readSettings("theme");
setTheme(currentTheme ?? "Velvet Dusk");

//#endregion
////////////////////
// Init Functions //
////////////////////
//#region Init Functions

function setupEventListeners() {
  const eventListeners = [
    { id: "pickInputFolder", f: pickInputFolder },
    { id: "pickOutputFolder", f: pickOutputFolder },
    { id: "censorFiles", f: runStages1And2 },
    { id: "updateSidebarBtn", f: updateSidebar },
    { id: "themePopup", f: showPopup, p: ["theme"] },
  ];

  for (const e of eventListeners) {
    if (!get(e.id) || typeof e.f !== "function") continue;
    get(e.id).addEventListener(e?.t || "click", () => {
      e.f(...e.p);
    });
    console.log("added ", e.f.name, "to", e.id);
  }
}

setupEventListeners();

//#endregion
