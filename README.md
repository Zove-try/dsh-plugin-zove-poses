<div align="center">

# 任意姿势 · POSE STUDIO

**选一个姿势 → 丢一张角色图 → 出一张图**

给 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 用的本地出图插件：<br>
1439 张姿势参考 + 你的角色 + 本地 ComfyUI（Qwen-Image 2.1）

[![license](https://img.shields.io/badge/license-MIT-3DA639?style=flat-square)](./LICENSE)
[![dsh](https://img.shields.io/badge/DeepSeek%20Harness-plugin-2f7bff?style=flat-square)](https://github.com/deepseek-ai/deepseek-harness)
[![comfyui](https://img.shields.io/badge/ComfyUI-%E2%89%A5%200.37.0-orange?style=flat-square)](https://github.com/comfyanonymous/ComfyUI)
[![vram](https://img.shields.io/badge/VRAM-6GB%2B-22c55e?style=flat-square)](#-环境要求)
[![platform](https://img.shields.io/badge/platform-Windows-0078D6?style=flat-square)](#)

</div>

![主界面](docs/screenshots/01-main.png)

---

## ✨ 它能干什么

| | 功能 | 说明 |
|:--|:--|:--|
| 🧍 | **姿势库** | 288 个动作 × 5 个视角 = 1439 张线稿参考，体系/分类筛选，支持搜索与收藏夹 |
| 🎞 | **视角切换** | 同一动作换机位（正/斜/侧/俯/仰），参考图和提示词一起换 |
| 🧩 | **自由编辑** | 不想用姿势库？自己丢 1–8 张图，写提示词，选画幅比例 |
| ⚡ | **常用模板** | 三视图 / 去水印 / 换背景 / 高清重绘 / 姿势迁移 / 换装 |
| 🤖 | **DeepSeek 写词** | 按你上传的图写提示词；不满意可以持续提意见让它改 |
| 🎲 | **抽卡参数** | 画质档位、张数、种子（随机 / 固定 / 递增），一次多张 |
| 🖥 | **引擎托管** | 检测、一键启动、加速启动（2 分钟 → 10 秒）、内嵌网页、退出自动关闭 |
| 🎓 | **交互式教程** | 聚光灯 + 光标引导，六门课程，随时可退出 |

---

## 🚀 30 秒上手

| ① 装插件 | ② 连引擎 | ③ 出图 |
|:--|:--|:--|
| 见下方命令 | 设置 →「浏览选择…」选 ComfyUI 目录，三项模型变绿 | 左栏选姿势 → 拖入角色图 → 点「▶ 开始生成」 |

```bash
git clone https://github.com/Zove-try/dsh-plugin-zove-poses.git
dsh plugin --profile desktop add ./dsh-plugin-zove-poses
```

> 💡 装完要**完全退出 DSH 再打开**（服务端路由才生效），然后刷新页面。
>
> 🎓 第一次打开会**自动开始交互式教程**，跟着点就行，不用读文档。

---

## 📦 环境要求

| 项 | 要求 | 说明 |
|:--|:--|:--|
| 🖥 **显卡** | **6 GB 显存起** | 3060 6G 笔记本实测：768 档 **约 30 秒/张**；8 GB 更顺，16 GB 可上 1536 |
| 🧠 **ComfyUI** | **≥ 0.37.0** | 0.37.0 才引入 Qwen-Image 2.1 节点，插件会实际探测节点，不只看版本号 |
| 🧱 **节点** | 无需第三方 | 工作流只用 ComfyUI 核心节点 |
| 💾 **模型** | 3 个（见下） | 放 `ComfyUI/models/` 下对应目录，**子文件夹随意** |

<details>
<summary><b>👉 三个模型文件（点开）</b></summary>

| 文件 | 放到 | 大小 |
|:--|:--|:--|
| `qwen_image_2.1_turbo_int8_convrot.safetensors` | `models/diffusion_models/` | ≈6.8 GB |
| `qwen3vl_8b_int8_convrot.safetensors` | `models/text_encoders/` | ≈8.9 GB |
| `qwen_image_2.1_vae_bf16.safetensors` | `models/vae/` | ≈0.6 GB |

</details>

---

## 🔄 工作流长这样

```
🧍 姿势图  ─┐
            ├─→ 🧠 Qwen-Image 2.1 ─→ 🖼 成图
🧑 角色图  ─┘        ↑
                📝 提示词（自动填 / 自己写 / DeepSeek 帮你写）
```

* **姿势图**只提供动作与机位（插件自带，或你自己丢一张）
* **角色图**提供脸、发型、服装、画风
* 提示词可以手动改，也能点「✨ 让 DeepSeek 帮我优化」，改到满意再生成

---

## 🎓 内置交互式教程

![教程](docs/screenshots/03-guide-tour.png)

| 课程 | 内容 | 必需 |
|:--|:--|:--:|
| 🧭 **基础引导** | 连引擎 → 绑目录 → 确认模型 → 出第一张图 | ✅ |
| 📦 装引擎 | 网盘下什么、解压到哪、模型放哪 | 按需 |
| 🎨 自由编辑 | 多图、比例、六个模板 | 按需 |
| ⭐ 收藏与筛选 | 常用姿势怎么快速找 | 按需 |
| ✍️ 提示词与优化 | 改词、锁定、反复让 AI 改 | 按需 |
| ⚙️ 保存、提示音与排错 | 结果存哪、完成提醒、出错怎么查 | 按需 |

> 聚光灯会框住当前要点的按钮，光标指过去，卡片跟着走；**右上角随时退出**。

---

## 🧰 设置项一览

| 设置 | 作用 |
|:--|:--|
| 🗂 **安装目录 / 端口** | ComfyUI 位置，支持「浏览选择」直接点选 |
| ⚡ **加速启动** | 只加载核心节点，启动 2 分钟 → 10 秒，**不删除任何东西** |
| 💾 **生成图片保存位置** | 指定目录后每张图自动复制一份，重名自动加时间戳 |
| 🔔 **提示音** | 5 种内置音色 + 自定义音频（≤2MB），可调音量 |
| 🌙 **黑夜主题** | 深色界面，线稿可反色 |
| 📴 **离线缓存** | 把在线图库缓存到本地，断网也能用；可关闭 |

---

## 🤖 可选：DeepSeek 帮你写词

不填也能正常出图，只是少了「自动改提示词」。

取 key 顺序：`DEEPSEEK_API_KEY` 环境变量 → 插件设置里的 key → DSH 已登录的凭据。

---

## ❓ 常见问题

<details>
<summary><b>顶栏显示「ComfyUI 未运行」</b></summary>

引擎没开或还在加载。去开你的启动器，或点顶栏「▶ 启动 ComfyUI」；端口改过就在设置里改。
</details>

<details>
<summary><b>模型三项有打叉</b></summary>

设置里会显示**实际找到的路径**。按上面表格放，子目录随便建，插件按文件名认。
</details>

<details>
<summary><b>拖图进不去 / 选了姿势图1 空着</b></summary>

先重新绑一次目录。新版在本地路径不可用时会自动改走 ComfyUI 的上传接口，只要引擎在跑就能传。
</details>

<details>
<summary><b>点生成报「节点不存在」</b></summary>

这台 ComfyUI 没有 `TextEncodeQwenImage21`。升级到 0.37.0 以上，或换整合包。
</details>

<details>
<summary><b>出图很慢 / 爆显存</b></summary>

降一档画质（1536 → 1280 → 1024 → 768）；关掉其它吃显存的程序；设置里开「加速启动」。
</details>

---

## 🗂 目录结构

```
lib/
├── index.js     服务端：ComfyUI 对接、模型探测、生成、诊断
├── ui.html      界面：姿势库 / 生成面板 / 交互式教程
└── client.js    DSH 客户端入口
data/
├── pose-zh.json             姿势元数据（288 组 × 5 视角）
└── prompts/prompt-map.json  1439 条中文提示词
docs/screenshots/            仓库截图
```

---

## 🛠 参与开发

```bash
git clone https://github.com/Zove-try/dsh-plugin-zove-poses.git
cd dsh-plugin-zove-poses
dsh plugin --profile desktop add .
```

改完 `lib/ui.html` 刷新页面即可看到；改 `lib/index.js` 需要重启 DSH。

---

## 🙏 致谢与声明

* 姿势图片版权归原作者 **[ギア](https://ai-pose-gallery.pages.dev/)** 所有，本仓库**不包含任何图片**，运行时按需从镜像加载。
* 1439 条提示词由本项目自行撰写，随仓库以 MIT 发布。
* Qwen-Image 2.1 权重遵循 Qwen RESEARCH LICENSE，商用需授权；ComfyUI 为 GPL-3.0。

详见 [NOTICE.md](./NOTICE.md)。

---

<div align="center">

**如果这个插件帮你省了时间，点个 ⭐ 吧**

[![Star](https://img.shields.io/github/stars/Zove-try/dsh-plugin-zove-poses?style=social)](https://github.com/Zove-try/dsh-plugin-zove-poses)

</div>
