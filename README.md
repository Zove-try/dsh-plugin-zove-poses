<div align="center">

# 任意姿势 · POSE STUDIO

选一个动作，放一张角色图，用本机的 ComfyUI 出图。

DeepSeek Harness 插件 · 本地 ComfyUI（Qwen-Image 2.1）

[![license](https://img.shields.io/badge/license-MIT-3DA639?style=flat-square)](./LICENSE)
[![comfyui](https://img.shields.io/badge/ComfyUI-%E2%89%A5%200.37.0-orange?style=flat-square)](#-环境要求)
[![vram](https://img.shields.io/badge/VRAM-6GB%2B-22c55e?style=flat-square)](#-环境要求)

</div>

![主界面](docs/screenshots/01-main.png)

---

## 它解决什么

用参考图出图，通常要自己从头写提示词，还要反复调。这个插件把这一步省掉了：

- 每个动作、每个视角都配好了一条可直接使用的提示词，选中就填进输入框；
- 提示词里已经写明“脸、发型、服装、配饰、画风沿用你上传的角色图”，你只需要把角色图放进去；
- 出图完全在本机进行，模型跑在自己的显卡上，图片不上传；
- 提示词不满意可以自己改，也可以让 DeepSeek 按你的图再改一版。

不需要云端服务，不需要订阅，也不依赖闭源模型。

---

## 我们做了什么 / 借用了什么

| 内容 | 来源 |
|:--|:--|
| 1439 条提示词（按动作 × 视角逐条撰写，含双人身份绑定） | 本项目 |
| 提示词与上传图片的联动逻辑 | 本项目 |
| DeepSeek 改词、按出图结果改词 | 本项目 |
| 插件本体（界面、ComfyUI 对接、模型检测、诊断、教程） | 本项目 |
| 姿势线稿 1439 张 | 原作者 [ギア](https://ai-pose-gallery.pages.dev/)，不随仓库分发 |
| 动作分类与命名（288 组 × 5 视角） | 整理自原作者图库 |
| 出图模型 Qwen-Image 2.1 | 阿里通义，开放权重 |
| 推理引擎 ComfyUI | ComfyUI 社区 |

---

## 功能

| | 功能 | 说明 |
|:--|:--|:--|
| 🧍 | 动作库 | 按体系、分类筛选，支持搜索与收藏 |
| 🎞 | 视角切换 | 正 / 斜 / 侧 / 俯 / 仰，参考图与提示词同步切换 |
| 🧩 | 自由编辑 | 最多 8 张参考图，自己写提示词，自选画幅比例 |
| ⚡ | 常用模板 | 三视图 / 去水印 / 换纯色背景 / 高清重绘 / 姿势迁移 / 换装 |
| 💬 | 按出图改词 | 把生成结果发给 DeepSeek，让它诊断后改写提示词 |
| 🎲 | 出图参数 | 画质档位、张数、种子（随机 / 固定 / 递增） |
| 🖥 | 引擎管理 | 检测、启动、加速启动、内嵌网页、退出时自动关闭 |
| 🔍 | 失败诊断 | 收集版本、模型、日志，一键复制发给 DeepSeek 排查 |

---

## 安装

```bash
git clone https://github.com/Zove-try/dsh-plugin-zove-poses.git
cd dsh-plugin-zove-poses
dsh plugin --profile desktop add .
```

安装完成后需要完整退出 DSH 再重新打开，然后刷新页面。

首次进入会自动开始交互式教程，跟着操作即可。

---

## 环境要求

| 项 | 要求 | 说明 |
|:--|:--|:--|
| 🖥 显卡 | 6 GB 显存起 | 3060 6G 笔记本实测：768 档约 30 秒一张；8 GB 更顺，16 GB 可上 1536 |
| 🧠 ComfyUI | ≥ 0.37.0 | 该版本起才有 Qwen-Image 2.1 节点；插件会实际探测节点，不只看版本号 |
| 🧱 节点 | 无需第三方 | 工作流只使用 ComfyUI 核心节点 |
| 💾 模型 | 3 个 | 放到 `ComfyUI/models/` 对应目录，子文件夹随意 |
| 🌐 网络 | 首次需要 | 用于加载姿势图；DeepSeek 改词为可选项 |

<details>
<summary><b>三个模型文件</b></summary>

| 文件 | 放到 | 大小 |
|:--|:--|:--|
| [qwen_image_2.1_turbo_int8_convrot.safetensors](https://huggingface.co/Comfy-Org/Qwen-Image-2.1/blob/main/diffusion_models/qwen_image_2.1_turbo_int8_convrot.safetensors) | `models/diffusion_models/` | 约 6.8 GB |
| [qwen3vl_8b_int8_convrot.safetensors](https://huggingface.co/Comfy-Org/Qwen-Image-2.1/blob/main/text_encoders/qwen3vl_8b_int8_convrot.safetensors) | `models/text_encoders/` | 约 8.9 GB |
| [qwen_image_2.1_vae_bf16.safetensors](https://huggingface.co/Comfy-Org/Qwen-Image-2.1/blob/main/vae/qwen_image_2.1_vae_bf16.safetensors) | `models/vae/` | 约 0.6 GB |

</details>

---

## 提示词是怎么用的

```
姿势图 <image1>  ─┐
                  ├─→ 按动作与视角取一条现成提示词
角色图 <image2>  ─┘        │  其中已写明「沿用 <image2> 的脸、发型、服装、画风」
                           ▼
                  （可选）DeepSeek 按你的图再改一版
                           ▼
                  本机 Qwen-Image 2.1 推理 ─→ 成图
```

- 每条提示词针对具体动作和视角单独撰写，不是变量填空；
- 换视角时参考图与提示词同时切换；
- 双人动作按性别绑定身份（女性 `<image2>`、男性 `<image3>`），避免认错人；
- 对结果不满意时，可以「💬 按这张图优化」，把图和意见一起交给 DeepSeek。

例：选中「S形站姿 · 胯部侧顶 · 正面」，填入的提示词为：

> 把 `<image2>` 的角色摆成 `<image1>` 的姿势：双脚比肩略宽站定，重心压在前脚掌，两腿一屈一伸、膝盖微微向外张开；胯部向一侧顶出，腰侧弯成明显的 S 形，上身微微后仰；一只手抬到头顶、手背贴着后脑，另一只手叉在顶出那一侧的胯上；头微微侧转、视线看向镜头；脸、发型、服装、配饰、身材比例与画风全部沿用 `<image2>`；`<image1>` 的线条与画风不采用；纯色平整背景[浅灰]，无地面无投影，画面里只有她一个人。

---

## 内置教程

![教程](docs/screenshots/03-guide-tour.png)

| 课程 | 内容 | 必需 |
|:--|:--|:--:|
| 🧭 基础引导 | 连接引擎 → 绑定目录 → 确认模型 → 出第一张图 | 是 |
| 📦 装引擎 | 下载什么、解压到哪、模型放哪 | 按需 |
| 🎨 自由编辑 | 多图、比例、六个模板 | 按需 |
| ⭐ 收藏与筛选 | 常用动作的快速检索 | 按需 |
| ✍️ 提示词与优化 | 改词、锁定、让 DeepSeek 反复修改 | 按需 |
| ⚙️ 保存、提示音与排错 | 结果保存、完成提醒、故障排查 | 按需 |

---

## 设置项

| 设置 | 作用 |
|:--|:--|
| 安装目录 / 端口 | ComfyUI 位置，可用「浏览选择」点选 |
| 加速启动 | 只加载核心节点，启动约 2 分钟缩短到 10 秒，不删除任何文件 |
| 生成图片保存位置 | 指定目录后每张图自动复制一份，重名自动加时间戳 |
| 提示音 | 5 种内置音色，可上传自定义音频，可调音量 |
| 黑夜主题 | 深色界面，线稿可反色 |
| 离线缓存 | 把姿势图缓存到本地，断网也能使用，可关闭 |

---

## DeepSeek 改词（可选）

不使用也完全可以出图，提示词本身已经写好。使用后多一个按你的图润色的步骤。

key 的读取顺序：`DEEPSEEK_API_KEY` 环境变量 → 插件设置中的 key → DSH 已登录凭据。

注意：该步骤会把提示词文本（以及你主动选择时的参考图）发送给 DeepSeek；出图本身仍在本机进行。

---

## 常见问题

<details>
<summary><b>出图是否完全在本机进行</b></summary>

是。模型在本机显卡上推理，图片不会上传到任何服务。只有两个可选项需要联网：加载在线姿势图（可缓存到本地）、DeepSeek 改词（可关闭）。
</details>

<details>
<summary><b>顶栏显示「ComfyUI 未运行」</b></summary>

引擎未启动或仍在加载。请打开你的启动器，或点击顶栏「▶ 启动 ComfyUI」；若改过端口，在设置中同步修改。
</details>

<details>
<summary><b>模型三项显示打叉</b></summary>

设置中会显示实际检测到的路径。按上表放置即可，子目录可自行建立，插件按文件名识别。
</details>

<details>
<summary><b>拖图没有反应 / 选中动作后图1 为空</b></summary>

重新绑定一次 ComfyUI 目录。本地路径不可用时，插件会改用 ComfyUI 的上传接口，只要引擎在运行即可传入。
</details>

<details>
<summary><b>生成时报「节点不存在」</b></summary>

当前 ComfyUI 缺少 `TextEncodeQwenImage21`。请升级到 0.37.0 以上，或更换整合包。
</details>

<details>
<summary><b>生成很慢或显存不足</b></summary>

降低画质档位（1536 → 1280 → 1024 → 768）；关闭其它占用显存的程序；在设置中开启「加速启动」。
</details>

---

## 目录结构

```
lib/
├── index.js     服务端：ComfyUI 对接、模型检测、生成、诊断
├── ui.html      界面：动作库 / 生成面板 / 交互式教程
└── client.js    DSH 客户端入口
data/
├── pose-zh.json             动作元数据（分类、视角）
└── prompts/prompt-map.json  1439 条提示词
docs/screenshots/            仓库截图
```

---

## 开发

修改 `lib/ui.html` 后刷新页面即可看到；修改 `lib/index.js` 需要重启 DSH。

---

## 致谢

- 姿势线稿由 [ギア](https://ai-pose-gallery.pages.dev/) 创作，本仓库不包含图片，运行时按需加载。
- 出图模型 Qwen-Image 2.1 来自阿里通义，遵循 Qwen RESEARCH LICENSE，商用需授权。
- 推理引擎 [ComfyUI](https://github.com/comfyanonymous/ComfyUI)，GPL-3.0。

详见 [NOTICE.md](./NOTICE.md)。

---

<div align="center">

[![Star](https://img.shields.io/github/stars/Zove-try/dsh-plugin-zove-poses?style=social)](https://github.com/Zove-try/dsh-plugin-zove-poses)

</div>
