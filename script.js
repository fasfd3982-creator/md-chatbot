import dompurify from "https://cdn.jsdelivr.net/npm/dompurify@3.5.1/+esm";
import { marked } from "https://cdn.jsdelivr.net/npm/marked@18.4.2/+esm";

//////////////////////
// HELPER FUNCTIONS //
//////////////////////
//#region Helper Functions

// this is my own helper
function log(obj) {
  for (const [k, v] of Object.entries(obj)) {
    console.log(k);
    console.log(v);
    console.log("\n");
  }
}

async function writeSettings(k, v, arr = null, d = "SETTINGS.JSON") {
  if ((!k || !v) && !arr) return;
  if (!output) {
    console.warn("No output directory configured, no data is being saved!");
    return;
  }
  if (!outputContents?.files) outputContents = await readDir(output);

  console.log(outputContents.files[d]);
  const burnerJSONData = JSON.parse(outputContents?.files?.[d]?.content ?? "{}");
  const jsonData = structuredClone(burnerJSONData);
  if (v instanceof FileSystemDirectoryHandle) {
    setIdb(k, v);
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
  if (!output) return undefined;
  if (!outputContents?.files) outputContents = await readDir(output);
  if (typeof outputContents === "undefined") return undefined;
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
        function update(reference, n) {
          if (!n || typeof n !== "object") return;
          for (const k of Object.keys(n)) {
            reference[k] = structuredClone(n[k]);
          }
        }
        get("initBtn").style.display = "none";
        inputContents = input ? await readDir(input) : {};
        outputContents = output ? await readDir(output) : {};
        dayShift = (await readSettings("dayShift")) ?? dayShift;
        update(lastModifiedUUIDS, await readSettings("lastModifiedUUIDS"));
        update(numbers, await readSettings("numbers"));
        update(uuidMap, await readSettings("uuidMap"));
        setTheme((await readSettings("theme")) ?? "Velvet Dusk");
        await initChats();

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

let dayShift = (await readSettings("dayShift")) || Math.floor(45 * 7 * Math.floor(Math.random() * 3 + 1)) + Math.floor(15 * Math.random());

const lastModifiedUUIDS = (await readSettings("lastModifiedUUIDS")) ?? {}; // name: { lastModified: 17..., uuid: 34wkj... }

let numbers = (await readSettings("numbers")) ?? {};
let uuidMap = (await readSettings("uuidMap")) ?? {};

await save();

//#endregion

////////////////////////
// AI & FILE HANDLERS //
////////////////////////
//#region AI & File Handlers

const API_KEY = null;
const API_ENDPOINT = null;
const MODELS_TO_USE = [
  ["google/gemini-3.1-flash-lite" /*"liquid/lfm-2.5-24b-a2b", "deepseek/deepseek-v4-flash"*/],
  ["~anthropic/claude-haiku-latest" /*"openai/gpt-6-luna"*/],
  ["~anthropic/claude-sonnet-latest"],
  ["~anthropic/claude-haiku-latest"],
];
const SERVER_URL = "https://vnicforgames.taile431ac.ts.net/"; //"http://localhost:3493";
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

function flattenDir(dir, ignoreFolders = [], ignoreFiles = []) {
  const files = dir?.files || {};
  const f = [];
  for (const item of Object.values(files)) {
    if (item.files) {
      if (!ignoreFolders.includes(item.name)) f.push(...flattenDir(item, ignoreFolders, ignoreFiles));
    } else if (!ignoreFiles.includes(item.name)) {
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
  if (!hasInit) await checkInit();
}

async function pickOutputFolder() {
  output = await window.showDirectoryPicker({ mode: "readwrite" });
  outputContents = output ? await readDir(output) : {};
  console.log(output, outputContents);
  await save();
  if (!hasInit) await checkInit();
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

async function censorChunk(c) {
  try {
    const raw = await server({ chunk: c.chunk, models: MODELS_TO_USE }, 1);
    let piis = (raw.pii || []).sort((a, b) => b.text.length - a.text.length);
    return { piis, chunk: c };
  } catch (err) {
    //chunksCensored -= 1;
    console.log(err.message);
  }

  return { piis: [], chunk: c };
}

async function censorBatch(newFiles, cSet, totalChunks, totalFiles) {
  const promises = [];
  const updateDisplay = (i, current = chunksCensored, total = totalChunks, fileCount = totalFiles) => {
    get("censoringStatus").textContent = current + " / " + total + " chunks censored (" + fileCount + " total files)";
  };
  for (const c of cSet) {
    promises.push(censorChunk(c, totalChunks, totalFiles));
  }
  const returns = await Promise.all(promises);
  // this is now the array of all pii, needs to be censored one at a time
  // reason to keep it as nested arrays is so you can iterate through each chunk, update the display and have its own chunk properties, and then go through all of its pii

  for (const chunk of returns) {
    const c = structuredClone(chunk.chunk);
    let censoredChunk = c.chunk;
    const i = c.i;
    const date = c.name.slice(0, 10);
    for (const pii of chunk.piis) {
      // so what you want to do - for each type of PII, assign each unique text for it a number
      let number = 1;
      if (!pii.type) pii.type = "UNSPECIFIED_TYPE";
      if (pii.type.toUpperCase().includes("OTHER (")) pii.type = pii.type.toUpperCase().replace("OTHER (", "").replace(")", "");
      if (!numbers[pii.type.toUpperCase()]) {
        numbers[pii.type.toUpperCase()] = [{ name: pii.text.toUpperCase(), number: 1, original: pii.text }];
      } else {
        let found = false;
        for (const item of numbers[pii.type.toUpperCase()]) {
          number += 1;
          if (item.name === pii.text.toUpperCase()) {
            number = item.number;
            found = true;
            break;
          }
        }

        if (!found) {
          number = numbers[pii.type.toUpperCase()].length + 1;
          numbers[pii.type.toUpperCase()].push({ name: pii.text.toUpperCase(), number, original: pii.text });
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
    chunksCensored += 1;
    updateDisplay();
  }

  await save();
  return newFiles;

  // IK this code doesn't run, left it in incase I need it, but I think it's fine as above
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

  if (!rewriteOnlyNew) numbers = {};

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
      if (forbiddenEntries.includes(file.name)) continue;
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
const forbiddenFolders = ["chats"];

let filesSummarized = 0;
let totalFiles = 0;

async function summarizeFile(file, date, name) {
  if (!name) {
    console.warn("No name!");
    return;
  }
  if (forbiddenEntries.includes(name)) return;
  const response = await server({ entry: file, models: MODELS_TO_USE }, 2);
  response.date = date;
  filesSummarized += 1;
  get("censoringStatus").textContent = filesSummarized + " / " + totalFiles + " files summarized";
  return response;
}

let lastModifiedSummaries = (await readSettings("lastModifiedSummaries")) ?? {};

async function summarizeBatch(fileSet, summarizeAll = false) {
  console.log("from summarizeBatch");
  console.log(fileSet);
  const promises = [];
  for (const f of fileSet) {
    if (f.lastModified !== lastModifiedSummaries[f.name] || summarizeAll) promises.push(summarizeFile(f.content, f.date, f.name));
    lastModifiedSummaries[f.name] = f.lastModified;
  }
  return await Promise.allSettled(promises);
}

console.warn(uuidMap, inputContents.files);

async function summarizeAll() {
  filesSummarized = 0;
  console.log("summarizing");
  inputContents = await readDir(input);
  outputContents = await readDir(output);
  const flatFilesForFilter = flattenDir(inputContents, forbiddenFolders, forbiddenEntries); // tongue twister!
  const files = shuffle(
    Object.values(outputContents.files)
      .filter((v) => !forbiddenEntries.includes(v.name))
      .filter((v) => !v.files)
      .filter((v) => {
        const mName = uuidMap[v.name.replace(".md", "")]?.name;
        if (!mName) return false;
        return flatFilesForFilter.some((v) => v.name === mName);
      }),
  );
  const batchSize = 5;
  let summariesArr = JSON.parse(outputContents?.files?.["SUMMARIES.JSON"]?.content ?? "{}")?.summaries ?? [];
  let summaries = {};

  for (const l of summariesArr) {
    const d = l.slice(0, 10);
    summaries[d] = { content: l, date: d };
  }

  console.log(files.length, files);
  totalFiles = files.length;
  lastModifiedSummaries = (await readSettings("lastModifiedSummaries")) ?? {};
  const summarizeAll = !confirm("Summarize only new files? If canceled, all files will be summarized");

  for (let i = 0; i < files.length; i += batchSize) {
    const batch = files.slice(i, i + batchSize).map((f) => ({ content: f.content, name: f.name, date: uuidMap[f.name.replace(".md", "")].date, lastModified: f.lastModified }));
    console.log(files + " and " + batch);
    for (let i in batch) {
      const f = batch[i];
      batch[i] = { content: f, date: uuidMap[f.name.replace(".md", "")].date, name: f.name.replace(".md", ""), lastModified: f.lastModified };
    }
    const raw = await summarizeBatch(batch, summarizeAll);
    console.log(raw, batch);

    for (let r of raw) {
      console.log(r);
      r = r.value;
      const formatted = `${r.date} | ${r.mood} | ${r.interestingness} ${r.coolness} ${r.unusualness} ${r.fun} | ${r.themes.join(" ")} | ${r.summary.replaceAll("|", "-")}`;
      summaries[r.date] = { content: formatted, date: r.date.replace(".md", "") };
    }
  }
  await writeSettings("lastModifiedSummaries", lastModifiedSummaries);
  console.log("end loop");
  summaries = Object.values(summaries);
  console.log(summaries);
  // now summaries is an object like this [ "date | ...", ... ]
  summaries = summaries.sort((a, b) => Date.parse(a.date) - Date.parse(b.date)).map((v) => v.content);
  console.log("new summaries");
  console.log(summaries);
  writeFile(output, "SUMMARIES.JSON", JSON.stringify({ summaries }));
}

async function censorAllHandler() {
  await censor();
  console.log("censored");

  get("censorFiles").textContent = "Done!";
  get("censorFiles").style.backgroundColor = "green";
  setTimeout(() => {
    get("censorFiles").textContent = "Censor files";
    get("censorFiles").style.background = getStyle("--main");
  }, 2500);
}

async function summarizeAllHandler() {
  await summarizeAll();
  console.log("summarized");

  get("summarizeFiles").textContent = "Done!";
  get("summarizeFiles").style.backgroundColor = "green";
  setTimeout(() => {
    get("summarizeFiles").textContent = "Summarize Files";
    get("summarizeFiles").style.background = getStyle("--main");
  }, 2500);
}

async function runStages1And2() {
  await censor();
  console.log("censored");
  await summarizeAll();
  console.log("summarized");
  get("censorAndSummarizeFiles").textContent = "Done!";
  get("censorAndSummarizeFiles").style.backgroundColor = "green";
  setTimeout(() => {
    get("censorAndSummarizeFiles").textContent = "Censor & Summarize Files";
    get("censorAndSummarizeFiles").style.background = getStyle("--accent");
  }, 2500);
}

//#endregion

//////////////////////////
// HTML & CHAT HANDLERS //
//////////////////////////
//#region HTML & Chat Handlers

function renderMD(content) {
  return dompurify.sanitize(marked.parse(content));
}

let sidebarOpen = true;

function updateSidebar() {
  sidebarOpen = !sidebarOpen;
  get("text-main").style.gridTemplateColumns = sidebarOpen ? "10% 90%" : "100px calc(100% - 100px)";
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

function closePopup() {
  for (const popup of document.querySelectorAll(".popup")) {
    popup.style.display = "none";
  }
}

// prettier-ignore
const themes = {
  // this list of colors is ai generated, because I can't create good color palletes for the life of me
  // however, the descriptions are entirely written by me
  "Slate Charcoal": { description: "Dark tones with a cool blue accent.", name: "Slate Charcoal", short: "slate", bg: "#121214", main: "#1e1e22", submain: "#27272c", hover: "#2a2a30", accent: "#3b82f6", accentHover: "#2563eb", sub: "#9ca3af", text: "#f3f4f6", border: "#2a2a30" },
  "Velvet Dusk": { description: "Purple tints with a light magenta accent.", name: "Velvet Dusk", short: "velvet", bg: "#13111c", main: "#1f1b2e", submain: "#28233b", hover: "#2c2640", accent: "#a855f7", accentHover: "#9333ea", sub: "#a59eb8", text: "#f5f3ff", border: "#2c2640" },
  "Deep Abyss": { description: "Blue-themed background, with lighter, standout accents.", name: "Deep Abyss", short: "abyss", bg: "#0b111a", main: "#141e2e", submain: "#1b283d", hover: "#1e2c42", accent: "#38bdf8", accentHover: "#0ea5e9", sub: "#8ca0b8", text: "#f0f6fc", border: "#1e2c42" },
  "Ember Charcoal": { description: "Tinted theme with bright orange accents.", name: "Ember Charcoal", short: "ember", bg: "#141211", main: "#211d1b", submain: "#2b2522", hover: "#2e2825", accent: "#f59e0b", accentHover: "#d97706", sub: "#a69b95", text: "#faf7f5", border: "#2e2825" },
  "Crisp Paper": { description: "Light paper theme, with bright white colors.", name: "Crisp Paper", short: "paper", bg: "#f1f5f9", main: "#ffffff", submain: "#f8fafc", hover: "#e2e8f0", accent: "#7dd3fc", accentHover: "#38bdf8", sub: "#475569", text: "#111827", border: "#cbd5e1" },
};

// bg
// main
// hover
// accent
// accentHover
// sub
// text
// border

async function setTheme(theme) {
  // bg
  // main
  // hover
  // accent
  // accentHover
  // sub
  // text
  // border
  const selected = themes[theme];
  if (!selected) return;
  currentTheme = selected.name;
  await writeSettings("theme", currentTheme);
  for (const [k, v] of Object.entries(selected).filter((v) => v[1].startsWith("#"))) {
    setStyle(k, v);
  }
}

function generateThemePopup() {
  const parent = get("themePopup");
  parent.innerHTML = "";
  parent.classList.add("flex", "column");
  let content = `
  <h1 style="font-size: 2rem;">Select a Theme</h1>
  <div id="themePopupPreviewDiv" style="display: grid; grid-template-columns: repeat(3, 1fr); gap: 20px;"></div>
  <button data-popup-name="theme" class="closePopupButton" style="margin: 20px;">Close</button>
  `;

  const cardTemplate = `
  <style>
    #themePreview[SHORTNAME]Normal:hover {
      scale: 1.1;
      background-color: [HOVER] !important;
    }
    .themePreview[SHORTNAME]Accent:hover {
      scale: 1.1;
      background-color: [ACCENTHOVER] !important;
    }
  </style>
  <div id="card-[NAME]" style="background-color: [BG]; border: 2px solid [BORDER]; padding: 10px; border-radius: 15px;" class="flex column">
    <h2 style="color: [TEXT];background-color: [MAIN]; padding: 10px; border-radius: 10px;">[NAME]</h2>
    <p style="color: [SUB];background-color: [MAIN]; padding: 10px; border-radius: 10px;">[DESC]</p>
    <div class="flex row" style="background-color: [MAIN]; border: 2px solid [BORDER]; border-radius: 5px; padding: 12px;">
      <button style="background-color: [MAIN]; border: 2px solid [BORDER]; color: [SUB];" id="themePreview[SHORTNAME]Normal">Normal Button</button>
      <button style="background-color: [ACCENT]; border: 2px solid [BORDER]; color: [TEXT];" class="themePreview[SHORTNAME]Accent">Special Button</button>
    </div>
    <button data-theme-name="[NAME]" style="background-color: [ACCENT]; border: 2px solid [BORDER]; color: [TEXT];" class="themePreview[SHORTNAME]Accent setThemeButton">Pick this theme?</button>
  </div>
  `;

  parent.innerHTML = content;

  let previewHTML = "";

  for (const theme of Object.values(themes)) {
    const vars = [
      { k: "[SHORTNAME]", v: "short" },
      { k: "[HOVER]", v: "hover" },
      { k: "[ACCENTHOVER]", v: "accentHover" },
      { k: "[NAME]", v: "name" },
      { k: "[BG]", v: "bg" },
      { k: "[BORDER]", v: "border" },
      { k: "[TEXT]", v: "text" },
      { k: "[SUB]", v: "sub" },
      { k: "[ACCENT]", v: "accent" },
      { k: "[MAIN]", v: "main" },
      { k: "[DESC]", v: "description" },
    ];
    let template = cardTemplate;
    for (const v of vars) {
      template = template.replaceAll(v.k, theme[v.v]);
    }
    previewHTML += template;
  }

  get("themePopupPreviewDiv").innerHTML = previewHTML;

  for (const b of document.querySelectorAll(".setThemeButton")) {
    b.addEventListener("click", () => {
      setTheme(b.dataset.themeName);
    });
  }
}

generateThemePopup();

for (const p of document.querySelectorAll(".popup")) {
  p.style.display = "none";
}

for (const b of document.querySelectorAll(".closePopupButton")) {
  b.addEventListener("click", () => {
    closePopup(b.dataset.popupName);
  });
}

let currentTheme;
currentTheme = await readSettings("theme");
setTheme(currentTheme ?? "Velvet Dusk");

let chatFolder = null;
let chatMap = {};

async function saveChats() {
  console.log("save chats");
  for (const v of Object.values(chatMap)) {
    console.log(v);
    writeFile(chatFolder, v.uuid + ".JSON", JSON.stringify(v));
  }
}

async function initChats() {
  chatFolder = await output.getDirectoryHandle("chats", { create: true });
  archiveFolder = await output.getDirectoryHandle("archive", { create: true });
  let chatFolderContents = await readDir(chatFolder);
  console.log(chatFolderContents);
  for (const file of Object.values(chatFolderContents.files)) {
    const data = JSON.parse(file.content);
    console.log(data);
    chatMap[data.uuid] = { uuid: data.uuid, name: data.name, description: data.description, content: data.content };
  }
  console.log(chatMap);
  const list = get("chat-list");

  const newChatMain = make("div");
  newChatMain.id = "chat-list-item-newChat";
  newChatMain.classList.add("chat-list-item");
  list.append(newChatMain);
  const hforChat = make("h3");
  hforChat.textContent = "New Chat";
  newChatMain.append(hforChat);
  const p = make("p");
  p.textContent = "Create a new chat about your summaries";
  newChatMain.append(p);
  newChatMain.addEventListener("click", () => {
    switchChat("newChat");
  });

  newChatMain.classList.add("active");

  const actualNewChatMain = make("div");
  const h1ForNewChat = make("h1");
  h1ForNewChat.textContent = "Make a new chat";
  const pForNewChat = make("p");
  pForNewChat.textContent = `Create a new chat with your Stage 3 model (currently ${MODELS_TO_USE[2][0]}). All of your summaries are automatically added.`;
  actualNewChatMain.append(h1ForNewChat, pForNewChat);
  actualNewChatMain.id = "chat-page-newChat";
  actualNewChatMain.classList.add("chat-page", "flex", "column");
  actualNewChatMain.dataset.uuid = "newChat";
  get("chat-main").append(actualNewChatMain);

  for (const item of Object.values(chatMap)) {
    createSidebarChatItem(item.uuid);

    createChatDiv(item.uuid);
  }
  switchChat("newChat");
  initRightClickMenusForChatSidebarItems();
}

if (hasInit) initChats();

function createSidebarChatItem(uuid) {
  const list = get("chat-list");
  const item = structuredClone(chatMap[uuid]); // this is here so I don't have to replace all instances of item.uuid with uuid, since this code was moved from above
  if (item.uuid === "newChat") return;
  const d = make("div");
  d.dataset.uuid = item.uuid;
  d.id = "chat-list-item-" + item.uuid;
  d.classList.add("chat-list-item");
  list.append(d);
  const h = make("h3");
  h.textContent = item.name;
  h.id = "chat-title-" + uuid;
  d.append(h);
  const p = make("p");
  p.textContent = item.description;
  p.id = "chat-description-" + uuid;
  d.append(p);
  d.addEventListener("click", () => {
    switchChat(item.uuid);
  });
  createRightClickMenuForSidebarItem(d);
}

function scrollToBottomInChatPage() {
  get("chat-main").scrollTop = get("chat-main").scrollHeight;
}

function createChatDiv(uuid) {
  if (!uuid) return;
  const cd = make("div");
  cd.id = "chat-page-" + uuid;
  scrollToBottomInChatPage();
  cd.classList.add("chat-page", "flex", "column");
  cd.dataset.uuid = uuid;
  get("chat-main").append(cd);
  renderChat(uuid);
}

function renderChat(uuid) {
  const content = chatMap[uuid].content;
  let html = "";
  const userMsgTemplate = `
  <div class="userMsgContainer">
    <p class="userMsg">[CONTENT]</p>
  </div>`;
  const aiMsgTemplate = `
  <div class="aiMsgContainer">
    <div class="aiMsg">[CONTENT]</div>
  </div>`;
  for (const msg of content) {
    if (!msg.content) continue;
    if (msg.role === "user") {
      html += userMsgTemplate.replace("[CONTENT]", msg.content);
    } else if (msg.role === "assistant" || msg.role === "system") {
      let aiContent = aiMsgTemplate.replace("[CONTENT]", renderMD(msg.content));
      console.log("old ai content", aiContent);
      for (const [type, items] of Object.entries(numbers)) {
        for (const data of items) {
          aiContent = aiContent.replaceAll(`[${type}_${data.number}]`, data.original);
        }
      }

      console.log("new ai content", aiContent);
      html += aiContent;
    }
  }

  // regex is mine, the (match) function is ai
  html = html.replaceAll(/\b\d{4}-\d{2}-\d{2}\b/g, (match) => {
    return `<span class="interactiveDateLink interactiveDateLinkFor${uuid}" data-uuid="${uuid}" data-date="${shiftDate(match, 0, -dayShift)}">${shiftDate(match, 0, -dayShift)}</span>`;
  });
  get("chat-page-" + uuid).innerHTML = html;
  scrollToBottomInChatPage();

  document.querySelectorAll(".interactiveDateLink").forEach((v) => {
    v.addEventListener("click", (e) => {
      const date = e.currentTarget.dataset.date;
      const file = flattenDir(inputContents).find((f) => f.name === date + ".md");
      if (!file) return;
      showPopup("interactiveEntry");
      get("interactiveEntryContent").innerHTML = renderMD(file?.content?.replace('---\nreviewed: "true"\n---', ""));
      get("interactiveEntryTitle").textContent = date;
    });
  });
}

let activeChat = "newChat";

for (const c of document.querySelectorAll(".chat-page")) {
  console.log(c);
  if (c.dataset.uuid === activeChat) continue;
  c.style.display = "none";
}

function switchChat(uuid) {
  activeChat = uuid;
  for (const c of document.querySelectorAll(".chat-page")) {
    console.log(c);
    c.style.display = "none";
  }
  console.log(uuid, "chat-page-" + uuid, get("chat-page-" + uuid));
  get("chat-page-" + uuid).style.display = "flex";
  for (const t of document.querySelectorAll(".chat-list-item")) {
    t.classList.remove("active");
  }
  get("chat-list-item-" + uuid).classList.add("active");
  scrollToBottomInChatPage();
}

// logic is mine, promise handling (new Promise stuff and the event listener) is AI
function waitForClick(buttons) {
  const controller = new AbortController();
  const arr = [];
  buttons.forEach((v) => {
    arr.push(
      new Promise((resolve) => {
        v.addEventListener(
          "click",
          (e) => {
            controller.abort();
            resolve(e);
          },
          { signal: controller.signal },
        );
      }),
    );
  });
  return Promise.race(arr);
}

async function readEntry(shiftedDate, requiresApproval = false) {
  outputContents = await readDir(output);
  const date = shiftDate(shiftedDate, 0, -dayShift);
  let uuid = null;
  for (const [thisUUID, info] of Object.entries(uuidMap)) {
    if (info.date === shiftedDate) uuid = thisUUID;
  }

  if (!uuid) return { allowed: false, content: "Not found" };
  const content = outputContents.files?.[uuid + ".md"]?.content;
  if (!content) return { allowed: false, content: "Not found" };

  if (requiresApproval) {
    const allowed = await getApprovalForEntry(date, content);
    if (allowed) return { allowed: true, content };
    return { allowed: false, content: "Not Allowed" };
  }
  return { allowed: true, content };
}

async function getApprovalForEntry(unshiftedDate, content) {
  showPopup("approval");
  get("approvalPopupContent").innerHTML = renderMD(content);
  get("approvalPopupDate").textContent = unshiftedDate;
  const approveBtn = get("approvalPopupApproveBtn");
  const rejectBtn = get("approvalPopupRejectBtn");
  const choice = await waitForClick([approveBtn, rejectBtn]);
  closePopup();
  if (choice.currentTarget === approveBtn) return true;
  return false;
}

async function handleToolCalls(toolCalls) {
  const arr = [];
  for (const toolCall of toolCalls) {
    switch (toolCall.function.name) {
      case "get_entry": {
        const date = JSON.parse(toolCall.function.arguments)?.date;
        if (!date) {
          arr.push({ role: "tool", tool_call_id: toolCall.id, content: "Malformed date!" });
          continue;
        }
        arr.push({ role: "tool", tool_call_id: toolCall.id, content: (await readEntry(date, true)).content });
      }
    }
  }
  return arr;
}

async function sendMessage() {
  const input = get("chat-input");
  const msg = input.value;
  input.value = "";

  const getSummaries = async () => {
    return ((await readSettings("summaries", "SUMMARIES.JSON")) ?? []).join("\n");
  };

  if (activeChat === "newChat") {
    const uuid = crypto.randomUUID();
    chatMap[uuid] = {
      uuid,
      name: "New Chat",
      description: "Description here!",
      content: [
        {
          role: "user",
          content: msg,
        },
      ],
    };
    activeChat = uuid;
    console.log(await readSettings("summaries", "SUMMARIES.JSON"));
    const resAwait = server({ models: MODELS_TO_USE, messages: [{ role: "user", content: msg }], summaries: await getSummaries() }, 3);
    const nameDescAwait = server({ models: MODELS_TO_USE, prompt: msg }, 4);
    chatMap[uuid].content.push({ role: "assistant", content: "Thinking..." });
    createChatDiv(uuid);
    createSidebarChatItem(uuid);
    switchChat(uuid);
    const res = await resAwait;
    const nameDesc = await nameDescAwait;
    chatMap[uuid].name = nameDesc.name;
    chatMap[uuid].description = nameDesc.description;
    get("chat-title-" + uuid).textContent = chatMap[uuid].name;
    get("chat-description-" + uuid).textContent = chatMap[uuid].description;
    if (res.tool_calls) {
      chatMap[uuid].content.pop(); // remove the Thinking... thing
      chatMap[uuid].content.push({ role: "assistant", content: res.content, tool_calls: res.tool_calls });
      chatMap[uuid].content.push(...(await handleToolCalls(res.tool_calls))); // push all data from the tool calls, and if rejected push nothing, obv
      const newResAwait = server({ models: MODELS_TO_USE, messages: chatMap[uuid].content, summaries: await getSummaries() }, 3);
      chatMap[uuid].content.push({ role: "assistant", content: "Thinking..." }); // new Thinking...
      renderChat(uuid);
      scrollToBottomInChatPage();

      const newRes = await newResAwait;
      chatMap[uuid].content.pop(); // remove Thinking... again
      chatMap[uuid].content.push({ role: "assistant", content: newRes.content });
    } else {
      chatMap[uuid].content[1] = { role: "assistant", content: res.content };
    }

    await saveChats();
    renderChat(uuid);
    scrollToBottomInChatPage();
  } else {
    chatMap[activeChat].content.push({ role: "user", content: msg });
    const resAwait = server({ models: MODELS_TO_USE, messages: chatMap[activeChat].content, summaries: await getSummaries() }, 3);
    chatMap[activeChat].content.push({ role: "assistant", content: "Thinking..." });
    renderChat(activeChat);
    scrollToBottomInChatPage();

    const res = await resAwait;
    if (res.tool_calls) {
      chatMap[activeChat].content.pop(); // remove the Thinking... thing
      chatMap[activeChat].content.push({ role: "assistant", content: res.content, tool_calls: res.tool_calls });
      chatMap[activeChat].content.push(...(await handleToolCalls(res.tool_calls))); // push all data from the tool calls, and if rejected push nothing, obv
      const newResAwait = server({ models: MODELS_TO_USE, messages: chatMap[activeChat].content, summaries: await getSummaries() }, 3);
      chatMap[activeChat].content.push({ role: "assistant", content: "Thinking..." }); // new Thinking...
      renderChat(activeChat);
      scrollToBottomInChatPage();

      const newRes = await newResAwait;
      chatMap[activeChat].content.pop(); // remove Thinking... again
      chatMap[activeChat].content.push({ role: "assistant", content: newRes.content });
    } else {
      chatMap[activeChat].content[chatMap[activeChat].content.length - 1] = { role: "assistant", content: res.content };
    }
    await saveChats();
    renderChat(activeChat);
    scrollToBottomInChatPage();
  }
}

// the basic logic for making it appear is AI
const chatOptionsMenu = document.getElementById("chatOptionsMenu");
let clicked = null;

function initRightClickMenusForChatSidebarItems() {
  document.querySelectorAll(".chat-list-item").forEach((element) => {
    createRightClickMenuForSidebarItem(element);
  });
}

function createRightClickMenuForSidebarItem(element) {
  element.oncontextmenu = (e) => {
    // this is all my logic now
    clicked = e.currentTarget;
    const info = chatMap?.[clicked.dataset.uuid];
    if (!info) return;
    get("chatOptionsName").textContent = info.name;

    // these next 4 lines are also ai
    e.preventDefault();
    chatOptionsMenu.style.display = "block";
    chatOptionsMenu.style.left = e.clientX + "px";
    chatOptionsMenu.style.top = e.clientY + "px";
  };
}

let archiveFolder = null;

get("archiveChatBtn").addEventListener("click", async (e) => {
  e.stopPropagation();
  if (!clicked || !hasInit || !archiveFolder || !chatFolder) return;
  if (clicked.dataset.uuid === "newChat") return;
  const handle = await chatFolder.getFileHandle(clicked.dataset.uuid + ".JSON");
  if (!handle) return;
  await handle.move(archiveFolder);
  outputContents = await readDir(output);
  chatOptionsMenu.style.display = "none";
  delete chatMap[clicked.dataset.uuid];
  clicked.remove();
  get("chat-page-" + clicked.dataset.uuid)?.remove();
  if (clicked.dataset.uuid === activeChat) switchChat("newChat");
  console.log("removed");
  clicked = null;
});

document.onclick = () => {
  chatOptionsMenu.style.display = "none";
  clicked = null;
  console.log("cleared click");
};

async function renderArchivePopup() {
  const archiveContents = await readDir(archiveFolder);
  const container = get("archivePopupChatContainer");
  container.innerHTML = "";
  container.style.display = "flex";
  container.classList.add("flex", "column");
  if (Object.entries(archiveContents.files).length <= 0 || !archiveFolder) {
    container.innerHTML = "<h4>No chats archived!</h4>";
  }

  console.log(archiveContents);

  for (const file of Object.values(archiveContents.files)) {
    console.log(file);
    const content = JSON.parse(file.content);
    console.log(content);
    const name = content.name ?? "No name";
    const desc = content.description ?? "No description";
    const uuid = content.uuid;
    container.insertAdjacentHTML(
      "beforeend",
      `<div id="archivePopupChatDivFor${uuid}" style="width: 50vw; padding: 10px;" class="archivePopupChatDiv"><h2>${name}</h2><p>${desc}</p><button id="buttonToUnarchive${uuid}">Restore</button></div>`,
    );
    const btn = get("buttonToUnarchive" + uuid);
    btn.addEventListener("click", async () => {
      const handle = await archiveFolder.getFileHandle(uuid + ".JSON");
      if (!handle) return;
      await handle.move(chatFolder);
      outputContents = await readDir(output);
      chatMap[uuid] = { uuid, name, description: desc, content: content.content };
      createSidebarChatItem(uuid);
      createChatDiv(uuid);
      get("archivePopupChatDivFor" + uuid).remove();
    });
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
    { id: "censorFiles", f: censorAllHandler },
    { id: "summarizeFiles", f: summarizeAllHandler },
    { id: "censorAndSummarizeFiles", f: runStages1And2 },
    { id: "updateSidebarBtn", f: updateSidebar },
    { id: "changeTheme", f: showPopup, p: ["theme"] },
    { id: "sendMessage", f: sendMessage },
    {
      id: "chat-input",
      t: "keydown",
      f: (e) => {
        if (e.key !== "Enter") return;
        if (e.shiftKey) return;
        e.preventDefault();
        sendMessage();
      },
    },
    {
      id: "openArchivePopup",
      f: () => {
        renderArchivePopup();
        showPopup("archive");
      },
    },
    { id: "closeArchivePopup", f: closePopup },
    { id: "password", f: checkPassword, t: "input" },
    { id: "closeInteractiveEntryPopup", f: closePopup },
  ];

  for (const e of eventListeners) {
    if (!get(e.id) || typeof e.f !== "function") continue;
    get(e.id).addEventListener(
      e?.t || "click",
      e.p
        ? () => {
            e.f(...e.p);
          }
        : e.f,
    );
    console.log("added ", e.f.name, "to", e.id);
  }
}

setupEventListeners();

async function checkPassword() {
  try {
    const res = await server({ models: MODELS_TO_USE }, 5);
    console.log(res);
    get("passwordLabel").style.color = "red";
    get("passwordLabel").textContent = "Password (invalid): ";
    if (res.valid) {
      get("passwordLabel").style.color = "green";
      get("passwordLabel").textContent = "Password (valid): ";
    }
    await writeSettings("password", get("password").value);
    return res.valid ?? false;
  } catch (err) {
    alert("Error on password check: ", err.message);
  }
}

get("password").value = (await readSettings("password")) ?? "";
console.log("checking password");
console.log(await checkPassword());

//#endregion
