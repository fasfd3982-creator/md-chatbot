//////////////////////
// HELPER FUNCTIONS //
//////////////////////
//#region Helper Functions

// ai helper
const dbp = new Promise((res, rej) => {
  const r = indexedDB.open("db", 1);
  r.onupgradeneeded = () => {
    if (!r.result.objectStoreNames.contains("s")) {
      r.result.createObjectStore("s");
    }
  };
  r.onsuccess = () => res(r.result);
  r.onerror = () => rej(r.error);
  r.onblocked = () => rej(new Error("IndexedDB upgrade blocked by another tab"));
});

const tx = async (mode, fn) => {
  const db = await dbp;
  return new Promise((res, rej) => {
    const t = db.transaction("s", mode);
    let value;
    const req = fn(t.objectStore("s"));
    if (req) {
      req.onsuccess = () => {
        value = req.result;
      };
      req.onerror = () => rej(req.error);
    }
    t.oncomplete = () => res(value);
    t.onerror = () => rej(t.error);
    t.onabort = () => rej(t.error ?? new Error("IndexedDB transaction aborted"));
  });
};

const setIdb = (k, v) => tx("readwrite", (s) => s.put(v, k));
const getIdb = (k) => tx("readonly", (s) => s.get(k));
const delIdb = (k) => tx("readwrite", (s) => s.delete(k));
// my own helpers
function get(el) {
  return document.getElementById(el);
}

function make(type) {
  return document.createElement(type);
}

//#endregion
/////////////////////////
// DOM & HTML HANDLERS //
/////////////////////////
//#region DOM & HTML Handlers

const list = get("chat-list");
for (const item of Object.values(getIdb("chat-list"))) {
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

function server(msg, stage) {
  if (!msg || !stage) return;
  const params = new URLSearchParams({
    stage,
    key: API_KEY,
    endpoint: API_ENDPOINT,
    password: get("password").value,
  });
  const f = fetch(`${SERVER_URL}?${params.toString()}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(msg),
  });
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

let input = await getIdb("inputDir");
let output = await getIdb("outputDir");

function updateDirectoryTexts() {
  if (input) {
    get("inputFolder").textContent += " (currently " + input.name + ")";
  }
  if (output) {
    get("outputFolder").textContent += " (currently " + output.name + ")";
  }
}

function save() {
  setIdb("inputDir", input);
  setIdb("outputDir", output);
}

console.log(input, output);
let inputContents = input ? readDir(input) : {};
let outputContents = output ? readDir(output) : {};

async function pickInputFolder() {
  // since you only need to read the input folder not write to it as well ykyk
  input = await window.showDirectoryPicker({ mode: "read" });
  inputContents = input ? readDir(input) : {};
}

async function pickOutputFolder() {
  output = await window.showDirectoryPicker({ mode: "readwrite" });
  outputContents = output ? readDir(output) : {};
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
  }
}

//#endregion
