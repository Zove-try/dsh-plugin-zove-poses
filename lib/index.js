
// dsh-plugin-zove-poses —— 姿势库 + 本地 ComfyUI 出图（M1）
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import os from "node:os";
import { execFile, execFileSync, spawn } from "node:child_process";
import { promisify } from "node:util";
const pexec = promisify(execFile);
import { fileURLToPath } from "node:url";

export const name = "zove-poses";
export const inject = ["webServer"];

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const PKG_ROOT = path.join(__dirname, "..");
const DATA_DIR = path.join(PKG_ROOT, "data");
const LAUNCHER = process.env.ZOVE_LAUNCHER || ""; // 可选：指向 launcher_config.json；留空则只认设置里的安装目录

// ---- 配置（持久化在 ~/.dsh/zove-poses/config.json）----
const CFG_DIR = process.env.ZOVE_CFG_DIR || path.join(os.homedir(), ".dsh", "zove-poses");
const CFG_BAK = path.join(CFG_DIR, "config.bak.json");
const CFG_FILE = path.join(CFG_DIR, "config.json");
const DEFAULT_LIB = path.join(CFG_DIR, "library");
const REMOTE_BASES = [
  "https://cdn.jsdelivr.net/gh/anhao/ai-pose-gallery-zh@main/img/",
  "https://raw.githubusercontent.com/anhao/ai-pose-gallery-zh/main/img/",
];
function loadCfg() {
  try { return JSON.parse(fs.readFileSync(CFG_FILE, "utf8")); } catch { return {}; }
}
function saveCfg(patch) {
  const cur = loadCfg();
  const next = { ...cur, ...patch };
  fs.mkdirSync(CFG_DIR, { recursive: true });
  try { if (fs.existsSync(CFG_FILE)) fs.copyFileSync(CFG_FILE, CFG_BAK); } catch {}
  fs.writeFileSync(CFG_FILE, JSON.stringify(next, null, 1));
  return next;
}
const SOUND_MAP = { chime3: "chime3.wav", ding2: "ding2.wav", alert: "alert.wav" };
function cfg() {
  const c = loadCfg();
  return {
    comfyPort: Number(c.comfyPort || 8188),
    source: c.source === "local" ? "local" : "remote",
    libraryDir: c.libraryDir || DEFAULT_LIB,
    comfyPath: c.comfyPath || "",
    fastStart: c.fastStart !== false,
    saveDir: c.saveDir || "",
    saveAuto: c.saveAuto !== false,
    allowCache: c.allowCache !== false,
    soundOn: c.soundOn !== false,
    soundTone: (c.soundTone === "custom" && c.soundCustom && fs.existsSync(path.join(CFG_DIR, "sounds", String(c.soundCustom)))) ? "custom" : (SOUND_MAP[c.soundTone] ? c.soundTone : "chime3"),
    soundCustom: c.soundCustom || "",
    soundVol: Number(c.soundVol || 0.8),
    allowSensitive: c.allowSensitive === true,   // 额外内容：默认关闭，仅本地图库模式可由用户确认后开启
    disclaimer: !!c.disclaimer,
  };
}
function galImg(id) { return path.join(cfg().libraryDir, "img", id + ".png"); }
function remoteUrl(id) { return REMOTE_BASES[0] + encodeURIComponent(id) + ".png"; }
async function ensureImage(id) {
  const dst = galImg(id);
  if (fs.existsSync(dst)) return dst;
  fs.mkdirSync(path.dirname(dst), { recursive: true });
  for (const base of REMOTE_BASES) {
    try {
      const r = await fetch(base + encodeURIComponent(id) + ".png");
      if (!r.ok) continue;
      const buf = Buffer.from(await r.arrayBuffer());
      if (buf.length < 1000) continue;
      fs.writeFileSync(dst, buf);
      return dst;
    } catch {}
  }
  return null;
}

function readLauncher() {
  try {
    const cfg = JSON.parse(fs.readFileSync(LAUNCHER, "utf8"));
    const cur = (cfg.path_configs || [])[cfg.current_config_index ?? 0] || {};
    return {
      comfyui_path: cur.comfyui_path || "",
      python_path: cur.python_path || "",
      port: cfg.enable_custom_port && cfg.custom_port ? Number(cfg.custom_port) : 8188,
    };
  } catch { return null; }
}

function comfyBase() {
  const c = cfg();
  if (c.comfyPort) return "http://127.0.0.1:" + c.comfyPort;
  const l = readLauncher();
  return "http://127.0.0.1:" + (l?.port ?? 8188);
}

function comfyInputDir() {
  const c = cfg();
  const l = readLauncher();
  const root = c.comfyPath || (l && l.comfyui_path) || "";
  return root ? path.join(root, "input") : "";
}

// 通过 ComfyUI 自己的上传接口写文件：不需要知道磁盘路径
async function uploadToComfy(buf, filename) {
  try {
    const fd = new FormData();
    fd.append("image", new Blob([buf], { type: "image/png" }), filename);
    fd.append("overwrite", "true");
    const r = await fetch(comfyBase() + "/upload/image", { method: "POST", body: fd, signal: AbortSignal.timeout(30000) });
    if (!r.ok) return null;
    const j = await r.json().catch(() => null);
    return j && j.name ? j.name : null;
  } catch { return null; }
}

// 写进 input：本地路径可用就直写，否则走 /upload/image
async function putInputFile(buf, filename) {
  const dir = comfyInputDir();
  if (dir) {
    try {
      fs.mkdirSync(dir, { recursive: true });
      fs.writeFileSync(path.join(dir, filename), buf);
      return filename;
    } catch {}
  }
  return await uploadToComfy(buf, filename);
}

let POSES = null;
function poses() {
  if (POSES) return POSES;
  const p = path.join(DATA_DIR, "pose-zh.json");
  POSES = JSON.parse(fs.readFileSync(p, "utf8").replace(/^\uFEFF/, ""));
  return POSES;
}

// 每次读盘：改提示词不用重启 DSH
function prompts() {
  const p = path.join(DATA_DIR, "prompts", "prompt-map.json");
  return JSON.parse(fs.readFileSync(p, "utf8").replace(/^\uFEFF/, ""));
}

let modelCache = { at: 0, names: null };
async function resolveModelNames() {
  if (modelCache.names && Date.now() - modelCache.at < 60000) return modelCache.names;
  const pick = async (node, field, regex) => {
    try {
      const r = await fetch(comfyBase() + "/object_info/" + node, { signal: AbortSignal.timeout(5000) });
      if (!r.ok) return null;
      const j = await r.json();
      const opts = j[node]?.input?.required?.[field]?.[0];
      if (!Array.isArray(opts)) return null;
      const hit = opts.find((x) => regex.test(String(x)));
      return hit || null;
    } catch { return null; }
  };
  const names = {
    unet: await pick("UNETLoader", "unet_name", /qwen_image_2\.1_turbo.*\.(safetensors|gguf|sft)$/i),
    clip: (await pick("CLIPLoader", "clip_name", /qwen3vl_8b.*\.(safetensors|gguf|sft)$/i)) || (await pick("CLIPLoader", "clip_name", /qwen3\.5_9b.*qwen_image.*2\.1.*\.(safetensors|gguf|sft)$/i)),
    vae: await pick("VAELoader", "vae_name", /qwen_image_2\.1_vae.*\.(safetensors|gguf|sft)$/i),
  };
  modelCache = { at: Date.now(), names };
  return names;
}

function compose(cfg) {
  const W = {};
  const add = (id, class_type, inputs, title) => { W[id] = { inputs, class_type, _meta: { title: title || class_type } }; return id; };
  add("1", "UNETLoader", { unet_name: cfg.models?.unet || "qwen\\qwen_image_2.1_turbo_int8_convrot.safetensors", weight_dtype: "default" }, "UNet");
  add("2", "CLIPLoader", { clip_name: cfg.models?.clip || "qwen3vl_8b_int8_convrot.safetensors", type: "qwen_image", device: "default" }, "CLIP");
  add("3", "VAELoader", { vae_name: cfg.models?.vae || "qwen_image_2.1_vae_bf16.safetensors" }, "VAE");
  const imageInputs = {};
  let nid = 100;
  (cfg.refs || []).forEach((r, i) => {
    const load = String(nid++), scale = String(nid++);
    add(load, "LoadImage", { image: r.file }, "图" + (i + 1));
    add(scale, "ImageScaleToTotalPixels", { upscale_method: "lanczos", megapixels: r.megapixels ?? 0.8, resolution_steps: 1, image: [load, 0] }, "缩放" + (i + 1));
    imageInputs["images.image_" + (i + 1)] = [scale, 0];
  });
  add("10", "TextEncodeQwenImage21", {
    prompt: cfg.prompt || "",
    negative_prompt: cfg.negative || "",
    resolution: cfg.resolution ?? 1536,
    clip: ["2", 0],
    ...imageInputs,
    vae: ["3", 0],
  }, "文本编码");
  const seed = (cfg.seed ?? -1) < 0 ? Math.floor(Math.random() * 1e12) : cfg.seed;
  add("11", "RandomNoise", { noise_seed: seed }, "噪声");
  add("12", "CFGGuider", { cfg: 1, model: ["1", 0], positive: ["10", 0], negative: ["10", 1] }, "CFG");
  add("13", "KSamplerSelect", { sampler_name: "euler" }, "采样器");
  add("14", "ManualSigmas", { sigmas: "1.0, 0.978453, 0.95418, 0.926626, 0.89508, 0.845148, 0.704534, 0.414568, 0.0" }, "8步");
  let latentRef = ["10", 2];
  if (cfg.width && cfg.height) {
    const w = Math.max(64, Math.round(Number(cfg.width) / 32) * 32);
    const h = Math.max(64, Math.round(Number(cfg.height) / 32) * 32);
    add("18", "EmptyLatentImage", { width: w, height: h, batch_size: 1 }, "空白Latent " + w + "x" + h);
    latentRef = ["18", 0];
  }
  add("15", "SamplerCustomAdvanced", { noise: ["11", 0], guider: ["12", 0], sampler: ["13", 0], sigmas: ["14", 0], latent_image: latentRef }, "采样");
  add("16", "VAEDecode", { samples: ["15", 0], vae: ["3", 0] }, "解码");
  add("17", "SaveImage", { filename_prefix: cfg.prefix || "zove_pose", images: ["16", 0] }, "保存");
  return W;
}

async function json(res, code, obj) {
  const body = JSON.stringify(obj);
  res.writeHead(code, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
  res.end(body);
}

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let size = 0;
    req.on("data", (c) => { size += c.length; if (size > 60 * 1024 * 1024) { reject(new Error("body too large")); req.destroy(); } chunks.push(c); });
    req.on("end", () => resolve(Buffer.concat(chunks).toString("utf8")));
    req.on("error", reject);
  });
}

const UI_PATH = path.join(__dirname, "ui.html");
const readHTML = () => fs.readFileSync(UI_PATH, "utf8");


// ---- 进度：服务端直连 ComfyUI WebSocket，前端轮询 ----
const progressState = { pid: null, value: 0, max: 0, node: null, ts: 0, connected: false, error: null };
let wsConn = null, wsPort = 0, wsRetry = 0;

function connectProgressWS(port) {
  if (typeof WebSocket === "undefined") { progressState.error = "当前 Node 不支持 WebSocket"; return; }
  if (wsConn && wsPort === port) return;
  try { if (wsConn) wsConn.close(); } catch {}
  wsPort = port;
  try {
    wsConn = new WebSocket("ws://127.0.0.1:" + port + "/ws?clientId=zove-plugin");
    wsConn.onopen = () => { progressState.connected = true; progressState.error = null; wsRetry = 0; };
    wsConn.onclose = () => {
      progressState.connected = false; wsConn = null;
      if (wsRetry < 20) { wsRetry++; setTimeout(() => connectProgressWS(wsPort), 3000); }
    };
    wsConn.onerror = () => {};
    wsConn.onmessage = (ev) => {
      if (typeof ev.data !== "string") return;
      let m; try { m = JSON.parse(ev.data); } catch { return; }
      const d = m.data || {};
      if (m.type === "progress_state" && d.nodes) {
        let run = null, done = null;
        for (const k of Object.keys(d.nodes)) {
          const n = d.nodes[k];
          if (!n || !(n.max > 0)) continue;
          if (n.state === "running" || n.state === "started") run = n;
          else if (n.state === "finished") done = n;
        }
        const n = run || done;
        if (n) {
          progressState.pid = d.prompt_id || progressState.pid;
          progressState.value = n.value || 0;
          progressState.max = n.max || 0;
          progressState.node = n.node_id || null;
          progressState.ts = Date.now();
        }
      } else if (m.type === "executing" && d.node === null) {
        progressState.pid = null; progressState.value = 0; progressState.max = 0; progressState.ts = Date.now();
      }
    };
  } catch (e) { progressState.error = String(e); }
}

const COMFY_PID_FILE = path.join(CFG_DIR, "comfy.pid.json");
let watchdogProc = null;

function spawnWatchdog(comfyPid) {
  try {
    killWatchdog();
    const script = path.join(PKG_ROOT, "tools", "comfy-watchdog.mjs");
    if (!fs.existsSync(script)) return;
    const child = spawn(process.execPath, [script, String(process.pid), String(comfyPid), COMFY_PID_FILE], {
      detached: true, stdio: "ignore", windowsHide: true,
    });
    child.unref();
    watchdogProc = { pid: child.pid };
  } catch {}
}
function killWatchdog() {
  try { if (watchdogProc && watchdogProc.pid) pexec("taskkill", ["/PID", String(watchdogProc.pid), "/T", "/F"], { timeout: 5000, windowsHide: true }).catch(() => {}); } catch {}
  watchdogProc = null;
}
// DSH 退出（正常退出 / 窗口关闭）时同步收掉本插件启动的 ComfyUI
function registerExitHook() {
  const killSync = () => {
    try {
      if (!comfyProc || !comfyProc.pid) return;
      if (process.platform === "win32") {
        execFileSync("taskkill", ["/PID", String(comfyProc.pid), "/T", "/F"], { stdio: "ignore", timeout: 8000 });
      } else { try { process.kill(comfyProc.pid); } catch {} }
      try { fs.rmSync(COMFY_PID_FILE, { force: true }); } catch {}
    } catch {}
  };
  process.once("exit", killSync);
  for (const sig of ["SIGINT", "SIGTERM", "SIGHUP"]) {
    try { process.once(sig, () => { killSync(); }); } catch {}
  }
}

const downloadState = { running: false, done: 0, total: 0, failed: 0, startedAt: 0, finishedAt: 0, error: null };

async function startDownload() {
  if (downloadState.running) return;
  const c = cfg();
  const imgDir = path.join(c.libraryDir, "img");
  fs.mkdirSync(imgDir, { recursive: true });
  const list = poses().map((p) => p.id).filter(Boolean);
  downloadState.running = true; downloadState.done = 0; downloadState.failed = 0;
  downloadState.total = list.length; downloadState.startedAt = Date.now(); downloadState.finishedAt = 0; downloadState.error = null;
  const CONC = 8;
  let idx = 0;
  async function worker() {
    while (idx < list.length) {
      const id = list[idx++];
      const dst = path.join(imgDir, id + ".png");
      if (fs.existsSync(dst) && fs.statSync(dst).size > 1000) { downloadState.done++; continue; }
      let ok = false;
      for (const base of REMOTE_BASES) {
        try {
          const r = await fetch(base + encodeURIComponent(id) + ".png");
          if (!r.ok) continue;
          const buf = Buffer.from(await r.arrayBuffer());
          if (buf.length < 1000) continue;
          fs.writeFileSync(dst, buf);
          ok = true; break;
        } catch {}
      }
      if (ok) downloadState.done++; else downloadState.failed++;
    }
  }
  try {
    await Promise.all(Array.from({ length: CONC }, worker));
  } catch (e) { downloadState.error = String(e); }
  downloadState.running = false;
  downloadState.finishedAt = Date.now();
}

export function apply(ctx) {
  registerExitHook();
  const r = (p, handler) => ctx.effect(() => ctx.webServer.register({ kind: "exact", path: p, handler }), "zove-poses: " + p);

  r("/plugins/zove-poses/", (_req, res) => {
    try {
      const html = readHTML();
      const ver = crypto.createHash("md5").update(html).digest("hex").slice(0, 10);
      const out = html.replace("</head>", '<meta name="zove-ui-ver" content="' + ver + '"></head>');
      res.writeHead(200, { "content-type": "text/html; charset=utf-8", "cache-control": "no-store" });
      res.end(out);
    } catch (e) { res.writeHead(500); res.end(String(e)); }
  });

  r("/plugins/zove-poses/api/ui-ver", (_req, res) => {
    try {
      const v = crypto.createHash("md5").update(readHTML()).digest("hex").slice(0, 10);
      res.writeHead(200, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" });
      res.end(JSON.stringify({ v }));
    } catch (e) { res.writeHead(500); res.end("{}"); }
  });

  r("/plugins/zove-poses/api/config", async (req, res) => {
    if (req.method === "POST") {
      try {
        const body = JSON.parse(await readBody(req));
        const patch = {};
        if (body.comfyPort !== undefined) patch.comfyPort = Number(body.comfyPort) || 8188;
        if (body.source === "local" || body.source === "remote") patch.source = body.source;
        if (typeof body.libraryDir === "string" && body.libraryDir.trim()) patch.libraryDir = body.libraryDir.trim();
        if (typeof body.comfyPath === "string") patch.comfyPath = body.comfyPath.trim();
        if (typeof body.fastStart === "boolean") patch.fastStart = body.fastStart;
        if (typeof body.saveDir === "string") {
          const sd = body.saveDir.trim();
          if (/[\?\uFFFD]/.test(sd)) return await json(res, 400, { error: "保存路径包含乱码字符（?），请点「浏览…」重新选择一次目录" });
          patch.saveDir = sd;
        }
        if (typeof body.saveAuto === "boolean") patch.saveAuto = body.saveAuto;
        if (typeof body.allowCache === "boolean") patch.allowCache = body.allowCache;
        if (typeof body.soundOn === "boolean") patch.soundOn = body.soundOn;
        if (typeof body.soundTone === "string" && (SOUND_MAP[body.soundTone] || body.soundTone === "custom")) patch.soundTone = body.soundTone;
        if (typeof body.soundVol === "number") patch.soundVol = Math.max(0.05, Math.min(1, body.soundVol));
        if (typeof body.allowSensitive === "boolean") patch.allowSensitive = body.allowSensitive;
        if (patch.source === "remote") patch.allowSensitive = false;   // 在线模式永不加载额外内容
        if (body.disclaimer === true) patch.disclaimer = true;
        await json(res, 200, { ok: true, config: saveCfg(patch) });
      } catch (e) { await json(res, 500, { error: String(e) }); }
      return;
    }
    const c = cfg();
    let count = 0;
    try { count = fs.readdirSync(path.join(c.libraryDir, "img")).filter(f => f.endsWith(".png")).length; } catch {}
    await json(res, 200, { ...c, localCount: count, remoteBase: REMOTE_BASES[0], firstRun: !fs.existsSync(CFG_FILE) });
  });


  // 自动识别正在运行的 ComfyUI

  // 本地硬件检测（需用户同意后才调用）

  const savedSet = new Set();
  const movedSet = new Set();          // 已被移动到保存目录的输出文件名
  function findInSaveDir(file) {
    try {
      const c = cfg();
      if (!c.saveDir) return null;
      const p1 = path.join(c.saveDir, file);
      if (fs.existsSync(p1)) return p1;
      const base = file.replace(/(\.[^.]+)$/, "");
      const hit = fs.readdirSync(c.saveDir).find((n) => n === file || n.startsWith(base + "_"));
      return hit ? path.join(c.saveDir, hit) : null;
    } catch { return null; }
  }

  function saveToDir(file, type) {
    const c = cfg();
    if (!c.saveDir || c.saveAuto === false) return null;
    try {
      const l = readLauncher();
      const root = c.comfyPath || (l && l.comfyui_path) || "";
      if (!root) return null;
      const src = path.join(root, type === "input" ? "input" : "output", file);
      if (!fs.existsSync(src)) return null;
      const key = c.saveDir + "|" + file;
      if (savedSet.has(key)) return null;
      fs.mkdirSync(c.saveDir, { recursive: true });
      let dst = path.join(c.saveDir, file);
      if (fs.existsSync(dst)) dst = path.join(c.saveDir, file.replace(/(\.[^.]+)$/, "_" + Date.now() + "$1"));
      try {
        fs.renameSync(src, dst);              // 同盘：直接剪切，瞬时完成
      } catch {
        fs.copyFileSync(src, dst);            // 跨盘：复制后删源
        try { fs.unlinkSync(src); } catch {}
      }
      movedSet.add(file);
      savedSet.add(key);
      return dst;
    } catch { return null; }
  }


  // 选目录：支持直接选整合包根目录，自动找到里面的 ComfyUI
  r("/plugins/zove-poses/api/pickcomfy", async (req, res) => {
    try {
      const ps = [
        "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; $OutputEncoding=[System.Text.Encoding]::UTF8; Add-Type -AssemblyName System.Windows.Forms | Out-Null",
        "$d = New-Object System.Windows.Forms.FolderBrowserDialog",
        "$d.Description = '选择整合包目录或 ComfyUI 目录'",
        "$f = New-Object System.Windows.Forms.Form",
        "$f.TopMost = $true",
        "if($d.ShowDialog($f) -eq [System.Windows.Forms.DialogResult]::OK){ $d.SelectedPath } else { '' }",
      ].join("; ");
      let picked = await new Promise((resolve) => {
        pexec("powershell", ["-NoProfile", "-STA", "-Command", ps], { timeout: 180000, windowsHide: false }, (err, stdout) => resolve(err ? "" : String(stdout || "").trim()));
      });
      if (!picked) return json(res, 200, { ok: false, cancelled: true });

      // 1) 选的这层就是 ComfyUI（有 main.py 或 nodes.py）
      const isComfyDir = (p) => fs.existsSync(path.join(p, "main.py")) || fs.existsSync(path.join(p, "nodes.py"));
      let found = null;
      if (isComfyDir(picked)) found = picked;
      // 2) 往下找最多 3 层，命中名字叫 ComfyUI 的目录
      if (!found) {
        const queue = [{ dir: picked, depth: 0 }];
        while (queue.length && !found) {
          const cur = queue.shift();
          let entries = [];
          try { entries = fs.readdirSync(cur.dir, { withFileTypes: true }); } catch { continue; }
          for (const e of entries) {
            if (!e.isDirectory()) continue;
            const full = path.join(cur.dir, e.name);
            if (/^comfyui/i.test(e.name) && isComfyDir(full)) { found = full; break; }
            if (cur.depth < 3 && !/^(models|output|input|custom_nodes|python|\.git|__pycache__)$/i.test(e.name)) {
              queue.push({ dir: full, depth: cur.depth + 1 });
            }
          }
        }
      }
      if (!found) return json(res, 200, { ok: false, error: "这个目录里没找到 ComfyUI（需要包含 main.py）。选整合包根目录或 ComfyUI 目录都可以。", picked });

      const c = loadCfg();
      c.comfyPath = found;
      fs.mkdirSync(CFG_DIR, { recursive: true });
      fs.writeFileSync(CFG_FILE, JSON.stringify(c, null, 1));
      await json(res, 200, { ok: true, comfyPath: found, picked });
    } catch (e) { await json(res, 500, { error: String(e) }); }
  });

  // 选目录（本机弹系统文件夹选择框）
  r("/plugins/zove-poses/api/pickdir", async (req, res) => {
    try {
      const ps = [
        "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; $OutputEncoding=[System.Text.Encoding]::UTF8; Add-Type -AssemblyName System.Windows.Forms | Out-Null",
        "$d = New-Object System.Windows.Forms.FolderBrowserDialog",
        "$d.Description = '选择生成图片的保存目录'",
        "$f = New-Object System.Windows.Forms.Form",
        "$f.TopMost = $true",
        "if($d.ShowDialog($f) -eq [System.Windows.Forms.DialogResult]::OK){ $d.SelectedPath } else { '' }",
      ].join("; ");
      const out = await new Promise((resolve) => {
        pexec("powershell", ["-NoProfile", "-STA", "-Command", ps], { timeout: 120000, windowsHide: false }, (err, stdout) => resolve(err ? "" : String(stdout || "").trim()));
      });
      if (!out) return json(res, 200, { ok: false, cancelled: true });
      await json(res, 200, { ok: true, path: out });
    } catch (e) { await json(res, 500, { error: String(e) }); }
  });


  // 一键诊断：给 DeepSeek 排查用的结构化报告
  r("/plugins/zove-poses/api/diagnose", async (req, res) => {
    try {
      const c = cfg();
      const l = readLauncher();
      const root = c.comfyPath || (l && l.comfyui_path) || "";
      let up = false, ver = null;
      try {
        const r = await fetch(comfyBase() + "/system_stats", { signal: AbortSignal.timeout(3000) });
        up = r.ok;
        if (up) { const j = await r.json(); ver = j?.system?.comfyui_version || null; }
      } catch {}
      const models = [];
      if (root) {
        const find = (dir, re) => {
          const stack = [path.join(root, "models", dir)];
          while (stack.length) {
            const cur = stack.pop();
            let es = [];
            try { es = fs.readdirSync(cur, { withFileTypes: true }); } catch { continue; }
            for (const e of es) {
              const full = path.join(cur, e.name);
              if (e.isDirectory()) { stack.push(full); continue; }
              if (re.test(e.name)) { let mb = 0; try { mb = Math.round(fs.statSync(full).size / 1048576); } catch {} models.push({ dir, file: path.relative(path.join(root, "models"), full), mb }); }
            }
          }
        };
        find("diffusion_models", /qwen_image_2\.1_turbo.*\.safetensors$/i);
        find("text_encoders", /(qwen3vl_8b|qwen3\.5_9b.*qwen_image).*\.safetensors$/i);
        find("vae", /qwen_image_2\.1_vae.*\.safetensors$/i);
      }
      const tail = comfyLog.slice(-80).join("\n");
      await json(res, 200, {
        ok: true, comfyPath: root, comfyUp: up, comfyVersion: ver, port: c.comfyPort,
        fastStart: c.fastStart !== false, models,
        lastError: globalThis.__zoveLastError || null,
        sound: { on: c.soundOn !== false, tone: c.soundTone, pageAliveAgeMs: lastAlive ? Date.now() - lastAlive : null, watching: watchPids.size, log: soundLog.slice(-5) },
        logTail: tail || "(没有本插件启动的 ComfyUI 日志；如果你是手动启动的，请把 ComfyUI 窗口里的报错贴过来)"
      });
    } catch (e) { await json(res, 500, { error: String(e) }); }
  });



  // ---- 自定义姿势 ----
  const CUSTOM_DIR = path.join(CFG_DIR, "custom");
  const CUSTOM_META = path.join(CUSTOM_DIR, "poses.json");
  function customLoad() {
    try { return JSON.parse(fs.readFileSync(CUSTOM_META, "utf8")); } catch { return []; }
  }
  function customSave(list) {
    fs.mkdirSync(CUSTOM_DIR, { recursive: true });
    fs.writeFileSync(CUSTOM_META, JSON.stringify(list, null, 1));
  }
  function customFind(id) { return customLoad().find((x) => x.id === id) || null; }
  const DEFAULT_CUSTOM_PROMPT = "把<image2>的角色摆成<image1>的姿势：身体姿态、四肢角度与镜头视角都沿用<image1>；脸、发型、服装、配饰、身材比例与画风全部沿用<image2>；<image1>的线条与画风不采用；纯色平整背景[浅灰]，无地面无投影，画面里只有她一个人。";

  r("/plugins/zove-poses/api/custom", async (req, res) => {
    const list = customLoad().map((x) => ({
      id: x.id, name: x.name, created: x.created, prompt: x.prompt || DEFAULT_CUSTOM_PROMPT,
      thumb: "/plugins/zove-poses/api/custom/img?id=" + encodeURIComponent(x.id),
    }));
    await json(res, 200, { items: list, defaultPrompt: DEFAULT_CUSTOM_PROMPT });
  });

  r("/plugins/zove-poses/api/custom/img", async (req, res) => {
    const id = new URL(req.url, "http://x").searchParams.get("id") || "";
    const c = customFind(id);
    if (!c) { res.writeHead(404); res.end(); return; }
    const f = path.join(CUSTOM_DIR, c.file);
    if (!fs.existsSync(f)) { res.writeHead(404); res.end(); return; }
    res.writeHead(200, { "content-type": "image/png", "cache-control": "max-age=3600" });
    res.end(fs.readFileSync(f));
  });

  r("/plugins/zove-poses/api/custom/save", async (req, res) => {
    try {
      const body = JSON.parse(await readBody(req));
      const inputFile = String(body.poseFile || "");
      const name = String(body.name || "").trim() || ("自定义姿势 " + customLoad().length);
      const prompt = String(body.prompt || "").trim() || DEFAULT_CUSTOM_PROMPT;
      if (!inputFile) return json(res, 400, { error: "缺少姿势图" });
      const src = path.join(comfyInputDir(), inputFile);
      if (!fs.existsSync(src)) return json(res, 400, { error: "姿势图不在 ComfyUI 的 input 目录里" });
      fs.mkdirSync(CUSTOM_DIR, { recursive: true });
      const id = "custom_" + Date.now();
      const file = id + ".png";
      fs.copyFileSync(src, path.join(CUSTOM_DIR, file));
      const list = customLoad();
      list.push({ id, name, file, prompt, created: new Date().toISOString() });
      customSave(list);
      await json(res, 200, { ok: true, item: { id, name, prompt } });
    } catch (e) { await json(res, 400, { error: String(e) }); }
  });

  r("/plugins/zove-poses/api/custom/update", async (req, res) => {
    try {
      const body = JSON.parse(await readBody(req));
      const id = String(body.id || "");
      const list = customLoad();
      const hit = list.find((x) => x.id === id);
      if (!hit) return json(res, 404, { error: "没有这个自定义姿势" });
      if (typeof body.name === "string" && body.name.trim()) hit.name = body.name.trim();
      if (typeof body.prompt === "string" && body.prompt.trim()) hit.prompt = body.prompt.trim();
      customSave(list);
      await json(res, 200, { ok: true, item: hit });
    } catch (e) { await json(res, 400, { error: String(e) }); }
  });

  r("/plugins/zove-poses/api/custom/delete", async (req, res) => {
    try {
      const body = JSON.parse(await readBody(req));
      const id = String(body.id || "");
      const list = customLoad();
      const hit = list.find((x) => x.id === id);
      if (!hit) return json(res, 404, { error: "没有这个自定义姿势" });
      try { fs.rmSync(path.join(CUSTOM_DIR, hit.file), { force: true }); } catch {}
      customSave(list.filter((x) => x.id !== id));
      await json(res, 200, { ok: true });
    } catch (e) { await json(res, 400, { error: String(e) }); }
  });


  // ---- 完成提示音：由服务端播放，页面被切走/关闭也能响 ----
  const SOUND_DIR = path.join(PKG_ROOT, "data", "sounds");
  let lastAlive = 0;          // 页面最近一次心跳时间
  const soundLog = [];        // 最近播放记录（诊断用）
  const chimedPids = new Set(); // 服务端已经替这个任务响过的提示音
  const watchPids = new Map(); // prompt_id -> 提交时间

  function playSoundFile(name, vol) {
    const c = cfg();
    let file = path.join(SOUND_DIR, SOUND_MAP[name] || SOUND_MAP.chime3);
    if (name === "custom" || (name === undefined && c.soundTone === "custom")) {
      const custom = c.soundCustom ? path.join(CFG_DIR, "sounds", String(c.soundCustom)) : "";
      file = custom && fs.existsSync(custom) ? custom : path.join(SOUND_DIR, SOUND_MAP.chime3);
    }
    if (!fs.existsSync(file)) return;
    const v = Math.max(0.05, Math.min(1, Number(vol) || 0.8));
    const ps = "Add-Type -AssemblyName presentationCore; $p = New-Object System.Windows.Media.MediaPlayer; " +
      "$p.Open([uri]'" + file.replace(/'/g, "''") + "'); $p.Volume = " + v.toFixed(2) + "; $p.Play(); Start-Sleep -Milliseconds 1500; $p.Close()";
    soundLog.push({ at: Date.now(), tone: name, vol: v });
    if (soundLog.length > 10) soundLog.shift();
    try {
      pexec("powershell", ["-NoProfile", "-WindowStyle", "Hidden", "-Command", ps],
        { timeout: 8000, windowsHide: true, stdio: "ignore" }, () => {});
    } catch {}
  }

  r("/plugins/zove-poses/api/alive", async (req, res) => {
    lastAlive = Date.now();
    await json(res, 200, { ok: true });
  });

  r("/plugins/zove-poses/api/sound-custom", async (req, res) => {
    try {
      if (req.method === "DELETE") {
        const c = cfg();
        if (c.soundCustom) { try { fs.rmSync(path.join(CFG_DIR, "sounds", String(c.soundCustom)), { force: true }); } catch {} }
        saveCfg({ soundCustom: "", soundTone: "chime3" });
        return await json(res, 200, { ok: true, cleared: true });
      }
      const body = JSON.parse(await readBody(req));
      const dataUrl = String(body.dataUrl || "");
      const m = /^data:audio\/([a-zA-Z0-9.+-]+);base64,(.+)$/i.exec(dataUrl);
      if (!m) return json(res, 400, { error: "音频格式不支持" });
      const ext = m[1].toLowerCase().replace("mpeg", "mp3").replace("x-wav", "wav").replace("wave", "wav");
      const buf = Buffer.from(m[2], "base64");
      if (buf.length > 3 * 1024 * 1024) return json(res, 400, { error: "音频太大（限 3MB）" });
      const dir = path.join(CFG_DIR, "sounds");
      fs.mkdirSync(dir, { recursive: true });
      const name = "custom." + (ext === "mpeg" ? "mp3" : ext);
      fs.writeFileSync(path.join(dir, name), buf);
      saveCfg({ soundCustom: name, soundTone: "custom" });
      await json(res, 200, { ok: true, file: name });
    } catch (e) { await json(res, 400, { error: String(e) }); }
  });

  r("/plugins/zove-poses/api/sound-test", async (req, res) => {
    const c = cfg();
    playSoundFile(c.soundTone, c.soundVol);
    await json(res, 200, { ok: true });
  });

  function watchGeneration(pid) {
    watchPids.set(pid, Date.now());
  }
  setInterval(async () => {
    if (!watchPids.size) return;
    for (const [pid, ts] of Array.from(watchPids.entries())) {
      try {
        const h = await (await fetch(comfyBase() + "/history/" + pid, { signal: AbortSignal.timeout(4000) })).json();
        const e = h[pid];
        if (!e) {
          if (Date.now() - ts > 20 * 60 * 1000) watchPids.delete(pid);
          continue;
        }
        const st = e.status && e.status.status_str;
        watchPids.delete(pid);
        if (st !== "success") continue;
        const c = cfg();
        if (c.soundOn === false) continue;
        // 页面还活着就让它自己响，避免重复
        if (Date.now() - lastAlive < 6000) continue;
        playSoundFile(c.soundTone, c.soundVol);
        chimedPids.add(pid);
        if (chimedPids.size > 200) { const first = chimedPids.values().next().value; chimedPids.delete(first); }
      } catch { /* 忽略 */ }
    }
  }, 2000);

  // ---- 版本检查与更新 ----
  const REPO = "Zove-try/dsh-plugin-zove-poses";
  const RAW = "https://api.github.com/repos/" + REPO + "/contents/";   // raw.githubusercontent 在部分网络下被墙，改用 API
  const GH_HEADERS = { "user-agent": "dsh-plugin-zove-poses", accept: "application/vnd.github.raw" };
  async function ghFetch(file, timeout) {
    return await fetch(RAW + file + "?ref=main", { headers: GH_HEADERS, signal: AbortSignal.timeout(timeout || 15000), cache: "no-store" });
  }
  let verCache = { at: 0, remote: null };
  function localVersion() {
    try { return JSON.parse(fs.readFileSync(path.join(PKG_ROOT, "package.json"), "utf8")).version || "0.0.0"; } catch { return "0.0.0"; }
  }
  function cmpVer(a, b) {
    const pa = String(a).split(/[.\-+]/).map((x) => parseInt(x, 10) || 0);
    const pb = String(b).split(/[.\-+]/).map((x) => parseInt(x, 10) || 0);
    for (let i = 0; i < Math.max(pa.length, pb.length); i++) {
      const x = pa[i] || 0, y = pb[i] || 0;
      if (x !== y) return x > y ? 1 : -1;
    }
    return 0;
  }
  async function remoteVersion(force) {
    if (!force && verCache.remote && Date.now() - verCache.at < 30 * 60 * 1000) return verCache.remote;
    try {
      const r = await ghFetch("package.json", 12000);
      if (!r.ok) return null;
      const j = JSON.parse(await r.text());
      verCache = { at: Date.now(), remote: { version: j.version || "0.0.0" } };
      return verCache.remote;
    } catch { return null; }
  }
  r("/plugins/zove-poses/api/version", async (req, res) => {
    const local = localVersion();
    const remote = await remoteVersion(false);
    const hasUpdate = !!remote && cmpVer(remote.version, local) > 0;
    await json(res, 200, { local, remote: remote ? remote.version : null, hasUpdate, repo: "https://github.com/" + REPO });
  });

  r("/plugins/zove-poses/api/update", async (req, res) => {
    try {
      // 更新只覆盖插件自身文件；用户配置与自定义姿势不在包内，绝不动
      try { if (fs.existsSync(CFG_FILE)) fs.copyFileSync(CFG_FILE, CFG_BAK); } catch {}
      const files = ["package.json", "cordis.patch.yml", "lib/index.js", "lib/ui.html", "lib/client.js", "data/pose-zh.json", "data/prompts/prompt-map.json"];
      const changed = [];
      for (const f of files) {
        const r = await ghFetch(f, 30000);
        if (!r.ok) continue;
        const buf = Buffer.from(await r.arrayBuffer());
        const dst = path.join(PKG_ROOT, f);
        let same = false;
        try { same = fs.readFileSync(dst).equals(buf); } catch {}
        if (same) continue;
        fs.mkdirSync(path.dirname(dst), { recursive: true });
        fs.writeFileSync(dst, buf);
        changed.push(f);
      }
      const needsRestart = changed.some((f) => f === "lib/index.js" || f === "package.json");
      verCache = { at: 0, remote: null };
      await json(res, 200, { ok: true, changed, needsRestart, version: localVersion() });
    } catch (e) { await json(res, 500, { error: String(e) }); }
  });

  // DeepSeek 提示词优化
  function deepseekKey() {
    if (process.env.DEEPSEEK_API_KEY) return process.env.DEEPSEEK_API_KEY.trim();
    const c = cfg();
    if (c.apiKey) return String(c.apiKey).trim();
    try {
      const raw = fs.readFileSync(path.join(os.homedir(), ".dsh", ".credentials.yaml"), "utf8");
      const m = /DEEPSEEK_API_KEY:\s*(\S+)/.exec(raw);
      if (m) return m[1].trim();
    } catch {}
    return "";
  }
  const OPT_MODEL = "deepseek-flash";   // DeepSeek-V4.1-Flash：固定使用，避免误调其它更贵的模型
  const OPT_SYSTEM = [
    "你是 Qwen-Image 2.1（千问图像编辑模型）的中文提示词工程师。",
    "用户会给你一段口述需求和他上传的参考图数量，你把它改写成一条可直接提交给模型的提示词。",
    "硬性要求：",
    "1. 只输出改写后的提示词正文，不要解释、不要加引号、不要 Markdown。",
    "2. 参考图按上传顺序编号，必须用 <image1>、<image2>… 指代；不要新增用户没上传的编号。",
    "3. 说清每张图承担什么（例如 <image1> 提供姿势、<image2> 提供角色长相与服装、<image3> 提供背景），并说明哪些元素沿用哪张图。",
    "4. 覆盖：主体与姿势、服装/配饰、镜头与构图、背景与光影、画风；皮肤与衣物要写成连续的整体（不要出现球关节、接缝）。",
    "5. 用肯定句描述“应该是什么”，少用否定句；否定句在 cfg=1 的 turbo 模型里几乎无效。",
    "6. 长度 150–400 字，单段中文，不要分点不要换行。",
    "7. 如果用户上传的多张图其实是同一个角色的不同角度/不同片段（常见于三视图、多角度参考），要先把它们在提示词里统一成一个角色：写明这是同一个人的多角度参考，取各图共识的外貌、发型与服装细节，不要写成两个不同的人，也不要分别描述成两组角色。",
    "8. 如果某张图明显只是提供背景或姿势，就单独说明它负责什么，不要把它的人物特征混进主体。",
  ].join("\n");

  r("/plugins/zove-poses/api/optimize", async (req, res) => {
    try {
      const body = JSON.parse((await readBody(req)) || "{}");
      const prompt = String(body.prompt || "").trim();
      const n = Math.max(1, Math.min(16, Number(body.imageCount) || 1));
      if (!prompt) return json(res, 400, { error: "提示词为空" });
      const key = deepseekKey();
      if (!key) return json(res, 400, { error: "没找到 DeepSeek API Key（设置里可填，或让 DSH 登录状态提供）" });
      const prev = String(body.previous || "").trim();
      const fb = String(body.feedback || "").trim();
      let userMsg = "参考图数量：" + n + " 张。\n用户的需求：" + prompt;
      if (prev) {
        userMsg += "\n\n当前这版提示词：\n" + prev;
        if (fb) userMsg += "\n\n用户的修改意见（按这个改，保留上一版里没被要求改的部分）：\n" + fb;
        else userMsg += "\n\n请在此基础上继续打磨，使描述更准确、更利于出图。";
      }
      // 可选：把出图结果一起发给模型看
      let imageParts = [];
      let totalBytes = 0;   // 总量控制，避免一次塞太多图被模型拒
      const files = Array.isArray(body.imageFiles) ? body.imageFiles.slice(0, 8) : (body.imageFile ? [{ filename: body.imageFile, type: body.imageType }] : []);
      for (const f of files) {
        try {
          const url = comfyBase() + "/view?filename=" + encodeURIComponent(f.filename) + "&subfolder=&type=" + encodeURIComponent(f.type || "output");
          const ir = await fetch(url, { signal: AbortSignal.timeout(20000) });
          if (!ir.ok) continue;
          const buf = Buffer.from(await ir.arrayBuffer());
          if (buf.length > 12 * 1024 * 1024) continue;
          if (totalBytes + buf.length > 18 * 1024 * 1024) continue;
          totalBytes += buf.length;
          const ct = ir.headers.get("content-type") || "image/png";
          imageParts.push({ type: "image_url", image_url: { url: "data:" + ct + ";base64," + buf.toString("base64") } });
        } catch {}
      }
      if (files.length) {
        userMsg += "\n\n随消息附上了 " + files.length + " 张图，按顺序分别是：" +
          files.map((f, i) => (i + 1) + ". " + (f.role || "参考图")).join("；") +
          "。请逐张看清楚，再指出当前提示词与实际画面的差距。";
      }
      let imagePart = imageParts[0] || null;
      const userContent = imageParts.length
        ? [{ type: "text", text: userMsg + (body.feedback ? "\n\n用户对这张出图结果的意见：\n" + body.feedback : "\n\n请根据这些参考图的实际内容，找出与需求不符之处，并给出改进后的提示词。") }].concat(imageParts)
        : userMsg;
      const payload = {
        model: OPT_MODEL,
        messages: [
          { role: "system", content: OPT_SYSTEM },
          { role: "user", content: userContent },
        ],
        temperature: 0.6,
        max_tokens: 2000,
      };
      const resp = await fetch("https://api.deepseek.com/chat/completions", {
        method: "POST",
        headers: { "content-type": "application/json", authorization: "Bearer " + key },
        body: JSON.stringify(payload),
        signal: AbortSignal.timeout(90000),
      });
      const j = await resp.json().catch(() => ({}));
      if (!resp.ok) return json(res, 502, { error: "DeepSeek 返回错误", detail: JSON.stringify(j).slice(0, 300) });
      let text = j.choices?.[0]?.message?.content?.trim() || "";
      if (!text) {
        const rc = String(j.choices?.[0]?.message?.reasoning_content || "").trim();
        if (rc) text = rc.split("\n").filter((s) => s.trim()).slice(-12).join("\n");
      }
      if (!text) return json(res, 502, { error: "DeepSeek 没有返回内容" });
      await json(res, 200, { ok: true, text, model: j.model || OPT_MODEL });
    } catch (e) { await json(res, 500, { error: String(e) }); }
  });

  r("/plugins/zove-poses/api/hw", async (req, res) => {
    const info = { gpu: null, vramGB: 0, ramGB: Math.round(os.totalmem() / 1073741824), driver: null, error: null };
    try {
      const { stdout } = await pexec("nvidia-smi", ["--query-gpu=name,memory.total,driver_version", "--format=csv,noheader,nounits"], { timeout: 5000, windowsHide: true });
      const line = String(stdout || "").trim().split(/\r?\n/)[0] || "";
      const parts = line.split(",").map((s) => s.trim());
      if (parts.length >= 2) {
        info.gpu = parts[0];
        info.vramGB = Math.round((Number(parts[1]) / 1024) * 10) / 10;
        info.driver = parts[2] || null;
      }
    } catch (e) {
      info.error = "nvidia-smi 不可用（可能是 AMD/Intel 显卡或未装驱动）";
      try {
        const { stdout: ps } = await pexec("powershell", ["-NoProfile", "-Command",
          "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; $OutputEncoding=[System.Text.Encoding]::UTF8; Get-CimInstance Win32_VideoController | Select-Object -First 1 -ExpandProperty Name"], { timeout: 5000, windowsHide: true });
        const nm = String(ps || "").trim();
        if (nm) info.gpu = nm;
      } catch {}
    }

    let series = null;
    if (info.gpu) {
      const m = /RTX\s*(\d{4})/i.exec(info.gpu);
      if (m) series = Math.floor(Number(m[1]) / 1000); // 3060 -> 3, 2060 -> 2
    }
    const v = info.vramGB;
    let level = "unknown";
    if (!info.gpu) level = "unknown";
    else if (v < 6) level = "unsupported";
    else if (v < 8) level = "minimum";
    else if (v < 12) level = "ok";
    else if (v < 15.5) level = "good";
    else level = "recommended";

    const maps = {
      unsupported: { res: 768, text: "显存不足 6GB：不建议跑，容易爆显存或极慢" },
      minimum: { res: 768, text: "6GB 级别可用：用 768 档，约 30 秒一张（3060 6G 笔记本实测）" },
      ok: { res: 1024, text: "8GB 级别可用：建议 1024 档，够用" },
      good: { res: 1280, text: "12GB 级别：建议 1280 档" },
      recommended: { res: 1536, text: "16GB 及以上：可以上 1536 或 2048 档" },
      unknown: { res: 1024, text: "未能识别显卡，无法给出建议" },
    };
    const pick = maps[level];
    await json(res, 200, { ...info, series, level, recommendedRes: pick.res, advice: pick.text });
  });


  // 在资源管理器里打开目录
  r("/plugins/zove-poses/api/openfolder", async (req, res) => {
    try {
      const u = new URL(req.url, "http://x");
      const which = u.searchParams.get("which") || "models";
      const fileName = u.searchParams.get("file") || "";
      const c = cfg();
      const l = readLauncher();
      const comfyRoot = c.comfyPath || (l && l.comfyui_path) || "";
      let dir = null;
      let selectFile = "";

      if (which === "output") {
        // 结果可能已被移动到自定义保存目录：优先去那里，并选中该文件
        const inSave = fileName ? findInSaveDir(fileName) : null;
        if (inSave) {
          dir = path.dirname(inSave);
          selectFile = inSave;
        } else if (c.saveDir && fs.existsSync(c.saveDir)) {
          dir = c.saveDir;
        } else if (comfyRoot) {
          dir = path.join(comfyRoot, "output");
        }
      } else if (which === "library") {
        dir = c.libraryDir;
      } else if (which === "save") {
        dir = c.saveDir || null;
      } else if (which === "comfy") {
        dir = comfyRoot || null;
      } else if (which === "models") {
        dir = comfyRoot ? path.join(comfyRoot, "models") : null;
      }

      if (!dir || !fs.existsSync(dir)) { await json(res, 404, { error: "目录不存在", dir }); return; }
      const args = selectFile && fs.existsSync(selectFile) ? ["/select,", selectFile] : [dir];
      await pexec("explorer.exe", args, { timeout: 4000, windowsHide: false }).catch(() => {});
      await json(res, 200, { ok: true, dir, selected: selectFile || null });
    } catch (e) { await json(res, 500, { error: String(e) }); }
  });

  r("/plugins/zove-poses/api/detect", async (req, res) => {
    const ports = [8188, 8189, 8187, 8190, 7860, 5000, 5001];
    let found = null;
    for (const p of ports) {
      try {
        const ac = new AbortController();
        const t = setTimeout(() => ac.abort(), 600);
        const r = await fetch("http://127.0.0.1:" + p + "/system_stats", { signal: ac.signal });
        clearTimeout(t);
        if (r.ok) {
          const j = await r.json().catch(() => ({}));
          found = { port: p, version: j.system?.comfyui_version || null, via: "port-scan" };
          break;
        }
      } catch {}
    }
    let procInfo = null;
    if (process.platform === "win32") {
      try {
        const { stdout } = await pexec("powershell", [
          "-NoProfile", "-Command",
          "[Console]::OutputEncoding=[System.Text.Encoding]::UTF8; $OutputEncoding=[System.Text.Encoding]::UTF8; Get-CimInstance Win32_Process | Where-Object { $_.CommandLine -like '*main.py*' -and $_.CommandLine -like '*ComfyUI*' } | Select-Object -First 1 -ExpandProperty CommandLine",
        ], { timeout: 4000, windowsHide: true });
        const cmd = String(stdout || "").trim().split(/\r?\n/)[0] || "";
        if (cmd) {
          const mPort = cmd.match(/--port\s+(\d+)/i);
          const mPath = cmd.match(/([A-Za-z]:[^\s"']*main\.py)/i);
          procInfo = { command: cmd.slice(0, 300), port: mPort ? Number(mPort[1]) : (mPath ? 8188 : null), mainPy: mPath ? mPath[1] : null };
        }
      } catch {}
    }
    if (!found && procInfo && procInfo.port) {
      try {
        const r = await fetch("http://127.0.0.1:" + procInfo.port + "/system_stats");
        if (r.ok) { const j = await r.json().catch(() => ({})); found = { port: procInfo.port, version: j.system?.comfyui_version || null, via: "process" }; }
      } catch {}
    }
    const comfyPath = procInfo && procInfo.mainPy ? path.dirname(procInfo.mainPy) : (cfg().comfyPath || undefined);
    await json(res, 200, { found: !!found, port: found ? found.port : null, version: found ? found.version : null, via: found ? found.via : null, comfyPath: comfyPath || null });
  });

  r("/plugins/zove-poses/api/env", async (req, res) => {
    try {
      const c = cfg();
      const cands = [];
      if (c.comfyPath) cands.push(c.comfyPath);
      const l = readLauncher();
      if (l && l.comfyui_path) cands.push(l.comfyui_path);
      cands.push("D:\\ComfyUI", "C:\\ComfyUI", "D:\\ComfyUI_windows_portable\\ComfyUI", "E:\\ComfyUI");
      let root = null, modelsDir = null;
      for (const p of cands) {
        if (!p) continue;
        const a = path.join(p, "models");
        const b = path.join(p, "ComfyUI", "models");
        if (fs.existsSync(a)) { root = p; modelsDir = a; break; }
        if (fs.existsSync(b)) { root = path.join(p, "ComfyUI"); modelsDir = b; break; }
      }
      const MODELS = [
        { key: "diffusion", label: "文件 1", match: /qwen_image_2\.1_turbo.*\.(safetensors|gguf|sft)$/i, dir: "diffusion_models", hint: "qwen_image_2.1_turbo_int8_convrot.safetensors" },
        { key: "text_encoder", label: "文件 2", match: /^qwen3vl_8b.*\.(safetensors|gguf|sft)$/i, altMatch: /qwen3\.5_9b.*qwen_image.*2\.1.*\.(safetensors|gguf|sft)$/i, dir: "text_encoders", hint: "qwen3vl_8b_int8_convrot.safetensors" },
        { key: "vae", label: "文件 3", match: /qwen_image_2\.1_vae.*\.(safetensors|gguf|sft)$/i, dir: "vae", hint: "qwen_image_2.1_vae_bf16.safetensors" },
      ];
      // 在 models/<dir> 下递归找（最多 4 层），不看子目录名
      function findModel(base, m) {
        const root = path.join(base, m.dir);
        if (!fs.existsSync(root)) return null;
        let best = null;
        const stack = [{ dir: root, depth: 0 }];
        while (stack.length) {
          const cur = stack.pop();
          let entries = [];
          try { entries = fs.readdirSync(cur.dir, { withFileTypes: true }); } catch { continue; }
          for (const e of entries) {
            const full = path.join(cur.dir, e.name);
            if (e.isDirectory()) { if (cur.depth < 4) stack.push({ dir: full, depth: cur.depth + 1 }); continue; }
            let score = -1;
            if (m.match.test(e.name)) score = 0;
            else if (m.altMatch && m.altMatch.test(e.name)) score = 1;
            if (score >= 0) {
              let sizeMB = 0;
              try { sizeMB = Math.round(fs.statSync(full).size / 1048576); } catch {}
              const cand = { file: path.relative(base, full).replace(/\\/g, "/"), sizeMB, score };
              if (!best || cand.score < best.score) best = cand;
            }
          }
        }
        return best;
      }
      const models = MODELS.map((m) => {
        const found = modelsDir ? findModel(modelsDir, m) : null;
        return { key: m.key, label: m.label, expect: m.dir + "/ （子目录不限）", hint: m.hint, ok: !!found, sizeMB: found ? found.sizeMB : 0, foundFile: found ? found.file : null };
      });

      // 在线状态与版本能力检测
      let online = false, version = null, supportsQwen = false;
      try {
        const st = await fetch(comfyBase() + "/system_stats", { signal: AbortSignal.timeout(2500) });
        if (st.ok) {
          const j = await st.json().catch(() => ({}));
          online = true;
          version = j.system?.comfyui_version || null;
        }
      } catch {}
      if (online) {
        try {
          const oi = await fetch(comfyBase() + "/object_info/TextEncodeQwenImage21", { signal: AbortSignal.timeout(4000) });
          if (oi.ok) { const j = await oi.json(); supportsQwen = !!j.TextEncodeQwenImage21; }
        } catch {}
      }
      await json(res, 200, {
        comfyPath: root, modelsDir, models, missing: models.filter((m) => !m.ok).length,
        online, version, supportsQwen, minVersion: "0.37.0",
        downloadUrl: "https://pan.quark.cn/s/fc48e27a2bed",
      });
    } catch (e) { await json(res, 500, { error: String(e) }); }
  });

  r("/plugins/zove-poses/api/library/download", async (req, res) => {
    if (cfg().allowCache === false) return await json(res, 403, { error: "离线缓存已在设置里关闭" });
    if (!cfg().disclaimer) { await json(res, 403, { error: "需要先同意免责声明" }); return; }
    if (downloadState.running) { await json(res, 200, { ok: false, ...downloadState }); return; }
    startDownload();
    await json(res, 200, { ok: true, ...downloadState });
  });

  r("/plugins/zove-poses/api/library/progress", async (_req, res) => {
    await json(res, 200, { ...downloadState });
  });


  // 启动 / 停止本地 ComfyUI
  let comfyProc = null, lastLaunchFast = null;
const comfyLog = [];
function pushLog(stream, chunk) {
  const text = String(chunk || "");
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    comfyLog.push("[" + stream + "] " + line.trim());
    if (comfyLog.length > 300) comfyLog.shift();
  }
}
  r("/plugins/zove-poses/api/comfy/start", async (req, res) => {
    try {
      const c = cfg();
      const l = readLauncher();
      const root = c.comfyPath || (l && l.comfyui_path) || "";
      const mainPy = root ? path.join(root, "main.py") : "";
      if (!root || !fs.existsSync(mainPy)) return json(res, 400, { error: "没找到 ComfyUI 安装目录（设置里填一下）", root });
      // 已在运行就直接返回
      try {
        const st = await fetch(comfyBase() + "/system_stats", { signal: AbortSignal.timeout(1500) });
        if (st.ok) return json(res, 200, { ok: true, already: true });
      } catch {}
      // 找 python：整合包在上一级 python/python.exe
      const cands = [
        path.join(root, "..", "python", "python.exe"),
        path.join(root, "..", "..", "python", "python.exe"),
        path.join(root, "python_embeded", "python.exe"),
      ];
      let py = cands.find((p) => fs.existsSync(p));
      if (!py) py = "python";
      const port = c.comfyPort || 8188;
      const fast = c.fastStart !== false;
      const args = ["-s", mainPy, "--listen", "127.0.0.1", "--port", String(port), "--preview-method", "none"];
      if (fast) args.push("--disable-all-custom-nodes", "--disable-partner-nodes");
      const child = spawn(py, args, { cwd: root, detached: true, stdio: "ignore", windowsHide: false });
      child.unref();
      comfyProc = { pid: child.pid, at: Date.now(), python: py, root, port, fast };
      lastLaunchFast = fast;
      try {
        fs.mkdirSync(CFG_DIR, { recursive: true });
        fs.writeFileSync(COMFY_PID_FILE, JSON.stringify({ pid: child.pid, port, parent: process.pid, at: Date.now() }, null, 1));
      } catch {}
      spawnWatchdog(child.pid);
      await json(res, 200, { ok: true, pid: child.pid, python: py, root, port, fast });
    } catch (e) { await json(res, 500, { error: String(e) }); }
  });

  r("/plugins/zove-poses/api/comfy/stop", async (req, res) => {
    try {
      let pid = comfyProc && comfyProc.pid ? comfyProc.pid : null;
      let via = "managed";
      if (!pid && process.platform === "win32") {
        // 按监听端口找 PID
        const port = cfg().comfyPort || 8188;
        try {
          const { stdout } = await pexec("netstat", ["-ano", "-p", "TCP"], { timeout: 8000, windowsHide: true });
          const line = String(stdout).split(/\r?\n/).find((x) => x.includes(":" + port) && /LISTENING/i.test(x));
          if (line) {
            const parts = line.trim().split(/\s+/);
            pid = Number(parts[parts.length - 1]) || null;
            via = "port";
          }
        } catch {}
      }
      if (!pid) return json(res, 200, { ok: false, error: "没找到对应的进程" });
      if (process.platform === "win32") {
        await pexec("taskkill", ["/PID", String(pid), "/T", "/F"], { timeout: 8000, windowsHide: true }).catch(() => {});
      } else {
        try { process.kill(pid); } catch {}
      }
      comfyProc = null;
      killWatchdog();
      try { fs.rmSync(COMFY_PID_FILE, { force: true }); } catch {}
      await json(res, 200, { ok: true, pid, via });
    } catch (e) { await json(res, 500, { error: String(e) }); }
  });

  r("/plugins/zove-poses/api/progress", async (_req, res) => {
    const c = cfg();
    connectProgressWS(c.comfyPort || 8188);
    const age = Date.now() - progressState.ts;
    await json(res, 200, { ...progressState, age, active: !!progressState.pid && age < 15000 });
  });

  r("/plugins/zove-poses/api/status", async (_req, res) => {
    const l = readLauncher();
    let up = false, ver = null;
    try {
      const j = await (await fetch(comfyBase() + "/system_stats")).json();
      up = true; ver = j.system?.comfyui_version || null;
    } catch {}
    const managed = !!(comfyProc && comfyProc.pid);
    await json(res, 200, { ok: true, comfy: { up, version: ver, port: cfg().comfyPort, managed, fast: lastLaunchFast }, comfyui_path: cfg().comfyPath || (l?.comfyui_path ?? "") });
  });

  const isDuo = (p) => String(p["体系"] || "").indexOf("双人") >= 0;
  function poseIsDuo(id) {
    const p = poses().find((x) => x.id === id);
    return !!(p && isDuo(p));
  }
  function duoAllowed() {
    const c = cfg();
    return c.source === "local" && c.allowSensitive === true;
  }
  function denied(res, what) {
    return json(res, 403, { error: "该内容默认不加载：请在设置里切换来源并确认开启后再试", what });
  }
  function visiblePoses() {
    const c = cfg();
    const showDuo = c.source === "local" && c.allowSensitive === true;   // 只有离线版 + 用户显式开启才显示
    return poses().filter((p) => showDuo || !isDuo(p));
  }

  r("/plugins/zove-poses/api/poses", async (req, res) => {
    const list = visiblePoses().map((p) => ({
      id: p.id, system: p["体系"], name: p["姿势名称"], cat: p["分类"], angle: p["角度"],
      thumb: cfg().source === "remote" ? remoteUrl(p.id) : ("/plugins/zove-poses/api/thumb?id=" + encodeURIComponent(p.id)),
    }));
    await json(res, 200, { total: list.length, items: list });
  });

  r("/plugins/zove-poses/api/thumb", async (req, res) => {
    const id = new URL(req.url, "http://x").searchParams.get("id") || "";
    if (poseIsDuo(id) && !duoAllowed()) { res.writeHead(403); res.end(); return; }
    const lib0 = cfg().libraryDir;
    const jpg = path.join(lib0, "thumbs", id + ".jpg");
    const png = path.join(lib0, "img", id + ".png");
    const f = fs.existsSync(jpg) ? jpg : png;
    if (!fs.existsSync(f)) {
      res.writeHead(302, { location: remoteUrl(id), "cache-control": "no-store" });
      res.end();
      return;
    }
    const buf = fs.readFileSync(f);
    res.writeHead(200, { "content-type": f.endsWith(".jpg") ? "image/jpeg" : "image/png", "cache-control": "max-age=3600" });
    res.end(buf);
  });

  r("/plugins/zove-poses/api/prompt", async (req, res) => {
    const id = new URL(req.url, "http://x").searchParams.get("id") || "";
    if (id.startsWith("custom_")) {
      const c = customFind(id);
      if (!c) return json(res, 404, { error: "没有这个自定义姿势" });
      return await json(res, 200, { id, prompt: c.prompt || DEFAULT_CUSTOM_PROMPT, custom: true });
    }
    if (poseIsDuo(id) && !duoAllowed()) return denied(res, "prompt");
    await json(res, 200, { id, prompt: prompts()[id] || "" });
  });

  r("/plugins/zove-poses/api/posefile", async (req, res) => {
    try {
      const u = new URL(req.url, "http://x");
      const id = u.searchParams.get("id") || "";
      if (id.startsWith("custom_")) {
        const c = customFind(id);
        if (!c) return json(res, 404, { error: "没有这个自定义姿势" });
        const buf = fs.readFileSync(path.join(CUSTOM_DIR, c.file));
        const saved = await putInputFile(buf, "zove_custom_" + id + ".png");
        if (!saved) return json(res, 500, { error: "写不进 ComfyUI 的 input 目录" });
        return await json(res, 200, { ok: true, file: saved });
      }
      if (poseIsDuo(id) && !duoAllowed()) return denied(res, "posefile");
      const mode = u.searchParams.get("mode") === "sil" ? "sil" : "line";
      const src = mode === "sil" ? path.join(cfg().libraryDir, "sil", id + ".png") : await ensureImage(id);
      if (!src || !fs.existsSync(src)) return json(res, 404, { error: "pose image missing", id, mode });
      const name = (mode === "sil" ? "zove_sil_" : "zove_pose_") + id + ".png";
      const buf = fs.readFileSync(src);
      const saved = await putInputFile(buf, name);
      if (!saved) return json(res, 500, { error: "写不进 ComfyUI 的 input 目录：请绑定 ComfyUI 安装目录，或确认 ComfyUI 已启动", id });
      await json(res, 200, { ok: true, file: saved });
    } catch (e) { await json(res, 500, { error: String(e) }); }
  });


  // 同源图片代理：供页面拖出为“真文件”（ComfyUI 无 CORS，浏览器直接 fetch 会被拦）
  r("/plugins/zove-poses/api/image", async (req, res) => {
    try {
      const u = new URL(req.url, "http://x");
      const fn = u.searchParams.get("filename") || "";
      const sub = u.searchParams.get("subfolder") || "";
      const type = u.searchParams.get("kind") || "output";
      if (!fn) { res.writeHead(400); res.end("filename required"); return; }
      if (type === "output") {
        const local = findInSaveDir(fn);
        if (local) {
          const buf = fs.readFileSync(local);
          const ext = path.extname(local).toLowerCase();
          const ct = ext === ".jpg" || ext === ".jpeg" ? "image/jpeg" : (ext === ".webp" ? "image/webp" : "image/png");
          res.writeHead(200, { "content-type": ct, "content-length": String(buf.length), "cache-control": "max-age=3600", "access-control-allow-origin": "*" });
          res.end(buf);
          return;
        }
      }
      const upstream = await fetch(comfyBase() + "/view?filename=" + encodeURIComponent(fn) + "&subfolder=" + encodeURIComponent(sub) + "&type=" + encodeURIComponent(type));
      if (!upstream.ok) { res.writeHead(upstream.status); res.end("upstream error"); return; }
      const ct = upstream.headers.get("content-type") || "image/png";
      const buf = Buffer.from(await upstream.arrayBuffer());
      res.writeHead(200, {
        "content-type": ct,
        "content-length": String(buf.length),
        "access-control-allow-origin": "*",
        "content-disposition": 'inline; filename="' + fn.replace(/"/g, "") + '"',
        "cache-control": "max-age=600",
      });
      res.end(buf);
    } catch (e) { res.writeHead(500); res.end(String(e)); }
  });

  // 姿势原图（同源），拖出时文件名就是 <id>.png
  r("/plugins/zove-poses/api/orig", async (req, res) => {
    try {
      const id = new URL(req.url, "http://x").searchParams.get("id") || "";
      const f = path.join(cfg().libraryDir, "img", id + ".png");
      if (!fs.existsSync(f)) {
        res.writeHead(302, { location: remoteUrl(id), "cache-control": "no-store" });
        res.end();
        return;
      }
      const buf = fs.readFileSync(f);
      res.writeHead(200, {
        "content-type": "image/png",
        "content-length": String(buf.length),
        "access-control-allow-origin": "*",
        "content-disposition": 'inline; filename="' + id + '.png"',
      });
      res.end(buf);
    } catch (e) { res.writeHead(500); res.end(String(e)); }
  });


  // 预览已上传到 ComfyUI input 的图片（同源，供刷新/切面板后恢复）

  // 把生成结果搬进 ComfyUI input，供姿势模式当参考图用
  r("/plugins/zove-poses/api/topose", async (req, res) => {
    try {
      const body = JSON.parse((await readBody(req)) || "{}");
      const name = String(body.filename || "");
      const kind = String(body.type || "output");
      if (!name) return json(res, 400, { error: "缺少文件名" });
      const c = cfg();
      const l = readLauncher();
      const root = c.comfyPath || (l && l.comfyui_path) || "";
      const ext = path.extname(name) || ".png";
      const newName = "zove_from_gen_" + Date.now() + ext;
      let buf = null;
      if (kind !== "input") {
        const inSave = findInSaveDir(name);
        if (inSave) { try { buf = fs.readFileSync(inSave); } catch {} }
      }
      if (!buf && root) {
        const src = path.join(root, kind === "input" ? "input" : "output", name);
        try { if (fs.existsSync(src)) buf = fs.readFileSync(src); } catch {}
      }
      if (!buf) {
        try {
          const r = await fetch(comfyBase() + "/view?filename=" + encodeURIComponent(name) + "&subfolder=&type=" + encodeURIComponent(kind), { signal: AbortSignal.timeout(20000) });
          if (r.ok) buf = Buffer.from(await r.arrayBuffer());
        } catch {}
      }
      if (!buf) return json(res, 404, { error: "找不到源文件（可能还没绑定 ComfyUI 目录）", name });
      const saved2 = await putInputFile(buf, newName);
      if (!saved2) return json(res, 500, { error: "写不进 ComfyUI 的 input 目录" });
      await json(res, 200, { ok: true, file: saved2, preview: "/plugins/zove-poses/api/input?name=" + encodeURIComponent(saved2) });
    } catch (e) { await json(res, 500, { error: String(e) }); }
  });

  r("/plugins/zove-poses/api/input", async (req, res) => {
    try {
      const name = new URL(req.url, "http://x").searchParams.get("name") || "";
      const base = comfyInputDir();
      const f = path.join(base, name);
      const norm = path.normalize(f);
      if (!norm.startsWith(path.normalize(base)) || !fs.existsSync(norm)) { res.writeHead(404); res.end("no file"); return; }
      const ext = path.extname(norm).toLowerCase();
      const type = ext === ".png" ? "image/png" : ext === ".webp" ? "image/webp" : ext === ".gif" ? "image/gif" : "image/jpeg";
      const buf = fs.readFileSync(norm);
      res.writeHead(200, { "content-type": type, "content-length": String(buf.length), "cache-control": "max-age=600" });
      res.end(buf);
    } catch (e) { res.writeHead(500); res.end(String(e)); }
  });

  r("/plugins/zove-poses/api/upload", async (req, res) => {
    try {
      const body = JSON.parse(await readBody(req));
      const { name, dataUrl } = body;
      const m = /^data:(.+?);base64,(.*)$/.exec(dataUrl || "");
      if (!m) return json(res, 400, { error: "bad dataUrl" });
      const ext = (name || "img.png").split(".").pop() || "png";
      const safe = "zove_" + Date.now() + "_" + Math.random().toString(36).slice(2, 7) + "." + ext;
      const buf = Buffer.from(m[2], "base64");
      const saved = await putInputFile(buf, safe);
      if (!saved) return json(res, 500, { error: "无法写入 ComfyUI 的 input 目录：请在设置里绑定 ComfyUI 安装目录，或确认 ComfyUI 正在运行" });
      await json(res, 200, { ok: true, file: saved });
    } catch (e) { await json(res, 500, { error: String(e) }); }
  });


  // 取消：删掉排队中的，再中断正在跑的
  r("/plugins/zove-poses/api/cancel", async (req, res) => {
    try {
      const body = JSON.parse((await readBody(req)) || "{}");
      const pids = Array.isArray(body.pids) ? body.pids.filter(Boolean) : [];
      let deleted = false, interrupted = false;
      try {
        const r1 = await fetch(comfyBase() + "/queue", {
          method: "POST", headers: { "content-type": "application/json" },
          body: JSON.stringify({ delete: pids }),
        });
        deleted = r1.ok;
      } catch {}
      try {
        const r2 = await fetch(comfyBase() + "/interrupt", { method: "POST" });
        interrupted = r2.ok;
      } catch {}
      await json(res, 200, { ok: true, deleted, interrupted, count: pids.length });
    } catch (e) { await json(res, 500, { error: String(e) }); }
  });

  r("/plugins/zove-poses/api/generate", async (req, res) => {
    try {
      const body = JSON.parse(await readBody(req));
      const names = await resolveModelNames();
      if (!body.prefix) {
        // 结果会被移动到自定义目录，ComfyUI 的序号可能重复 → 用唯一前缀防止同名覆盖
        body.prefix = "zove_" + Date.now().toString(36) + Math.floor(Math.random() * 1296).toString(36);
      }
      const wf = compose({ ...body, models: names });
      body.__models = names;
      const resp = await fetch(comfyBase() + "/prompt", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ prompt: wf, client_id: "zove-plugin" }),
      });
      const jr = await resp.json();
      if (!resp.ok) return json(res, 400, { error: "submit failed", detail: jr });
      try { watchGeneration(jr.prompt_id); } catch {}
      await json(res, 200, { ok: true, prompt_id: jr.prompt_id, refs: (body.refs || []).length, models: body.__models });
    } catch (e) { await json(res, 500, { error: String(e) }); }
  });

  r("/plugins/zove-poses/api/result", async (req, res) => {
    const pid = new URL(req.url, "http://x").searchParams.get("id") || "";
    try {
      const h = await (await fetch(comfyBase() + "/history/" + pid)).json();
      const e = h[pid];
      if (!e) return json(res, 200, { state: "running" });
      const st = e.status?.status_str;
      if (st !== "success") return json(res, 200, { state: "error", status: e.status });
      const imgs = [];
      for (const nid of Object.keys(e.outputs || {})) for (const im of (e.outputs[nid].images || [])) {
        imgs.push({ filename: im.filename, url: comfyBase() + "/view?filename=" + encodeURIComponent(im.filename) + "&subfolder=" + encodeURIComponent(im.subfolder || "") + "&type=" + im.type });
      }
      const saved = [];
      for (const im of imgs) { const d = saveToDir(im.filename, im.type); if (d) saved.push(d); }
      await json(res, 200, { state: "done", images: imgs, saved, serverNotified: chimedPids.has(pid) });
    } catch (e) { await json(res, 500, { error: String(e) }); }
  });
}
