<div align="center">

# 任意姿势 · POSE STUDIO

**全程本地出图，不碰任何闭源模型**<br>
**每个动作都自带一条能直接出图的提示词**

DeepSeek Harness 插件 · 本地 ComfyUI（Qwen-Image 2.1 开放权重）

[![license](https://img.shields.io/badge/license-MIT-3DA639?style=flat-square)](./LICENSE)
[![local](https://img.shields.io/badge/100%25-local-22c55e?style=flat-square)](#-为什么是它)
[![no-cloud](https://img.shields.io/badge/no%20cloud%20image%20API-2f7bff?style=flat-square)](#-为什么是它)
[![comfyui](https://img.shields.io/badge/ComfyUI-%E2%89%A5%200.37.0-orange?style=flat-square)](#-环境要求)
[![vram](https://img.shields.io/badge/VRAM-6GB%2B-22c55e?style=flat-square)](#-环境要求)

</div>

![主界面](docs/screenshots/01-main.png)

---

## 🎯 为什么是它

### ① 100% 本地：图片不出你的电脑

| | 云端出图服务 | **本插件** |
|:--|:--:|:--:|
| 图片上传到别人服务器 | ❌ 会 | ✅ **不会** |
| 订阅 / 按张计费 | ❌ 要 | ✅ **不要** |
| 断网能不能用 | ❌ 不能 | ✅ **能**（模型在本地） |
| 用的是闭源模型 | ❌ 通常是 | ✅ **开放权重**（Qwen-Image 2.1） |

模型权重、推理、出图全在你自己的显卡上跑，插件只做「组织输入 + 拼工作流 + 调 API」。

### ② 每个动作都有一条成稿级提示词，还会跟着你的图变

这是真正花时间的地方：**1439 条中文提示词，按动作 × 视角逐条写，不是模板套壳。**

| 普通「参考图出图」 | **本插件** |
|:--|:--|
| 你丢两张图，自己写提示词 | 选中动作 → 提示词**已写好**，直接能出图 |
| 换个机位要重写 | 换视角 → 提示词**跟着换**（正面/斜侧/侧面/俯视/仰视各一套） |
| 双人经常认错人 | 身份**按性别绑定**：女性=`<image2>`、男性=`<image3>`，不按左右 |
| 你的角色图喂不进去 | 提示词里明确写 **“脸/发型/服装/配饰/画风沿用 `<image2>`”**，与你的图联动 |
| 不满意只能重写 | 点「✨ 让 DeepSeek 帮我优化」，可以**反复提意见**直到满意 |

> 举例：选中「S形站姿·胯部侧顶·正面」，提示词会写成<br>
> “把 `<image2>` 的角色摆成 `<image1>` 的姿势：双脚比肩略宽站定，重心压在前脚掌……脸、发型、服装、配饰、身材比例与画风全部沿用 `<image2>`；`<image1>` 的线条与画风不采用；纯色平整背景……”。<br>
> 你要做的只有一件事：**把角色图拖进图2**。

---

## 🧾 我们做了什么 / 借用了什么

> 姿势素材不是我们画的，功劳归原作者；插件本身的东西归我们。

| 内容 | 谁做的 |
|:--|:--|
| 1439 条中文提示词（动作 × 视角，含双人身份绑定） | ✅ **本项目撰写** |
| 提示词与上传图片的联动逻辑 | ✅ **本项目** |
| DeepSeek 改词 / 按出图结果改词 | ✅ **本项目** |
| 插件本体（界面、ComfyUI 对接、模型探测、诊断、教程） | ✅ **本项目** |
| 姿势线稿 1439 张 | 🙏 原作者 **[ギア](https://ai-pose-gallery.pages.dev/)**（不随仓库分发） |
| 姿势分类命名（288 组 / 5 视角） | 🙏 整理自原作者图库 |
| 出图模型 Qwen-Image 2.1 | 🙏 阿里通义（开放权重） |
| 推理引擎 ComfyUI | 🙏 ComfyUI 社区 |

---

## ✨ 还有什么

| | 功能 | 说明 |
|:--|:--|:--|
| 🧩 | **自由编辑** | 不用姿势库也行：1–8 张图随便放，自己写词，选画幅比例 |
| ⚡ | **常用模板** | 三视图 / 去水印 / 换纯色背景 / 高清重绘 / 姿势迁移 / 换装 |
| 💬 | **按出图结果改词** | 生成完不满意，把这张图发给 DeepSeek 让它诊断再改词 |
| 🎲 | **抽卡参数** | 画质档位、张数、种子（随机/固定/递增），一次多张 |
| 🖥 | **引擎托管** | 检测、一键启动、加速启动（2 分钟→10 秒）、内嵌网页、退出自动关闭 |
| 🔍 | **出图失败诊断** | 自动收集版本/模型/日志，一键复制给 DeepSeek 排查 |
| 🎓 | **交互式教程** | 聚光灯 + 光标引导，六门课，随时退出 |

---

## 🚀 30 秒上手

| ① 装插件 | ② 连引擎 | ③ 出图 |
|:--|:--|:--|
| 见下方命令 | 设置 →「浏览选择…」选 ComfyUI 目录，三项模型变绿 | 左栏选动作 → 拖入角色图 → 点「▶ 开始生成」 |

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
| 🌐 **网络** | 首次要 | 拉姿势图与（可选的）DeepSeek 改词；之后可离线 |

<details>
<summary><b>👉 三个模型文件（点开）</b></summary>

| 文件 | 放到 | 大小 |
|:--|:--|:--|
| `qwen_image_2.1_turbo_int8_convrot.safetensors` | `models/diffusion_models/` | ≈6.8 GB |
| `qwen3vl_8b_int8_convrot.safetensors` | `models/text_encoders/` | ≈8.9 GB |
| `qwen_image_2.1_vae_bf16.safetensors` | `models/vae/` | ≈0.6 GB |

</details>

---

## 🔄 提示词是怎么联动的

```
🧍 姿势图 <image1>  ─┐
                     ├─→ 📝 按动作+视角取一条现成提示词
🧑 角色图 <image2>  ─┘        │  自动替换成“沿用 <image2> 的脸/发型/服装/画风”
                              ▼
                     ✨ 可选：DeepSeek 按你的图再改一版
                              ▼
                     🧠 Qwen-Image 2.1（本地） ─→ 🖼 成图
```

* 提示词**不是模板变量填空**，每个动作、每个视角都是单独写的句子
* 换视角 = 换机位描述 + 换参考图，**两者同步**
* 双人动作按性别绑定身份，避免“把男的画成女的”
* 生成结果不满意，可以「💬 按这张图优化」，把图 + 意见一起发给 DeepSeek

---

## 🎓 内置交互式教程

![教程](docs/screenshots/03-guide-tour.png)

| 课程 | 内容 | 必需 |
|:--|:--|:--:|
| 🧭 **基础引导** | 连引擎 → 绑目录 → 确认模型 → 出第一张图 | ✅ |
| 📦 装引擎 | 网盘下什么、解压到哪、模型放哪 | 按需 |
| 🎨 自由编辑 | 多图、比例、六个模板 | 按需 |
| ⭐ 收藏与筛选 | 常用动作怎么快速找 | 按需 |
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
| 📴 **离线缓存** | 把姿势图缓存到本地，断网也能用；可关闭 |

---

## 🤖 关于 DeepSeek 改词（可选）

**不用也完全能出图**——提示词本来就写好了。用了只是多一个“按你的图再润色”的步骤。

取 key 顺序：`DEEPSEEK_API_KEY` 环境变量 → 插件设置里的 key → DSH 已登录凭据。

> 注意：这一步会把**提示词文本**（以及你主动选择时的**参考图**）发给 DeepSeek；出图本身仍然是全本地的。

---

## ❓ 常见问题

<details>
<summary><b>真的完全本地吗？</b></summary>

出图 100% 本地：模型在你的显卡上跑，图片不经过任何云服务。只有两个可选项联网——姿势图从镜像加载（也可缓存到本地）、DeepSeek 改词（可关闭）。
</details>

<details>
<summary><b>顶栏显示「ComfyUI 未运行」</b></summary>

引擎没开或还在加载。去开你的启动器，或点顶栏「▶ 启动 ComfyUI」；端口改过就在设置里改。
</details>

<details>
<summary><b>模型三项有打叉</b></summary>

设置里会显示**实际找到的路径**。按上面表格放，子目录随便建，插件按文件名认。
</details>

<details>
<summary><b>拖图进不去 / 选了动作图1 空着</b></summary>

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
├── pose-zh.json             动作元数据（分类 / 视角）
└── prompts/prompt-map.json  1439 条提示词（本项目撰写）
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

## 🙏 致谢

* 姿势线稿由 **[ギア](https://ai-pose-gallery.pages.dev/)** 创作，本仓库**不包含任何图片**，运行时按需加载。
* 出图模型 Qwen-Image 2.1 来自阿里通义，遵循 Qwen RESEARCH LICENSE（商用需授权）。
* 推理引擎 [ComfyUI](https://github.com/comfyanonymous/ComfyUI)（GPL-3.0）。

详见 [NOTICE.md](./NOTICE.md)。

---

<div align="center">

**如果这个插件帮你省了时间，点个 ⭐ 吧**

[![Star](https://img.shields.io/github/stars/Zove-try/dsh-plugin-zove-poses?style=social)](https://github.com/Zove-try/dsh-plugin-zove-poses)

</div>
