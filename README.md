# 任意姿势 · POSE STUDIO

> DeepSeek Harness 插件：选一个姿势参考图，配你的角色图，用本地 ComfyUI + Qwen-Image 2.1 出图。
> 内置交互式教程（聚光灯 + 光标引导），从配置环境到出第一张图一步步带。

![主界面](docs/screenshots/01-main.png)

<p align="center">
  <img src="docs/screenshots/03-guide-tour.png" width="49%" alt="交互式教程">
  <img src="docs/screenshots/02-free-edit.png" width="49%" alt="自由编辑">
</p>

<p align="center">
  <img src="docs/screenshots/04-settings.png" width="86%" alt="设置与模型检测">
</p>

给 [DeepSeek Harness](https://github.com/deepseek-ai/deepseek-harness) 用的姿势库插件：选一个姿势参考图，配你自己的角色图，用本地 **ComfyUI + Qwen-Image 2.1** 生成二次元角色图。

- 姿势库：按体系/分类筛选、搜索、收藏夹、卡片大小调节
- 自由编辑：1–8 张参考图随便放，自己写提示词
- DeepSeek 写词：一键按图改写提示词，可反复提意见迭代
- 常用模板：三视图 / 去水印 / 换背景 / 高清重绘 / 姿势迁移 / 换装
- 参数完整：分辨率、宽高比、种子（随机/固定/递增）、多张抽卡
- ComfyUI 管理：检测、启动、加速启动、内嵌网页、退出自动关闭

## 安装

```bash
git clone https://github.com/Zove-try/dsh-plugin-zove-poses.git
dsh plugin --profile desktop add ./dsh-plugin-zove-poses
```

`profile` 换成你自己的（桌面端默认 `desktop`）。装完**完全退出 DSH 再打开**，然后刷新页面。

装完 **重启一次 DSH**（服务端路由需重新加载），再刷新面板。

## 前置要求

| 项 | 要求 |
| --- | --- |
| ComfyUI | >= 0.37.0（需支持 Qwen-Image 2.1 节点） |
| 显存 | 12 GB 起，推荐 16 GB |
| 节点 | 无需任何第三方节点，工作流只用核心节点 |

模型放到 `models/` 对应目录（**子文件夹随意**，直接放根目录也行）：

| 文件 | 目录 | 大小 |
| --- | --- | --- |
| `qwen_image_2.1_turbo_int8_convrot.safetensors` | `models/diffusion_models/` | 约 6.8 GB |
| `qwen3vl_8b_int8_convrot.safetensors` | `models/text_encoders/` | 约 8.9 GB |
| `qwen_image_2.1_vae_bf16.safetensors` | `models/vae/` | 约 0.6 GB |

## 使用

1. **设置** → 填 ComfyUI 安装目录（填到 `.../ComfyUI` 这一层）或点「自动检测」；
2. 顶栏出现 **启动 ComfyUI** 按钮后点它（也可以用自己的启动器，插件只看在线状态）；
3. 选姿势 → 拖入角色图 → 调分辨率/种子 → **开始生成**。

加速启动：只跳过加载自定义节点，启动约 2 分钟 → 10 秒，不删除任何文件。

## 图片从哪来

**本仓库不包含任何姿势图片。** 图片按需从远程镜像加载：

- `cdn.jsdelivr.net/gh/anhao/ai-pose-gallery-zh`（主）
- `raw.githubusercontent.com/anhao/ai-pose-gallery-zh`（备）

也可以用自己的图库：设置里指向本地目录，结构为 `img/<id>.png`、`thumbs/<id>.jpg`。

> 图片版权归原作者（[ai-pose-gallery](https://ai-pose-gallery.pages.dev/)，作者 ギア）所有。本项目只提供加载器，不分发图片；**提示词则是我们自己写的**。使用前请自行确认合规性，详见 [NOTICE.md](./NOTICE.md)。

## DeepSeek 写词（可选）

提示词优化会调用 DeepSeek API，取 key 的顺序：

1. 环境变量 `DEEPSEEK_API_KEY`
2. 插件设置里的 key（`~/.dsh/zove-poses/config.json` 的 `apiKey`）
3. 在 DSH 内运行时，回退读取 `~/.dsh/.credentials.yaml` 里已有的 DEEPSEEK_API_KEY

不想用可以整块忽略，手写提示词一样能出图。

## 提示词数据

`data/prompts/prompt-map.json` 里的 1439 条中文提示词是**本项目自己写的**，跟原作者无关，随仓库一起以 MIT 授权。
`data/pose-zh.json` 只是姿势条目的分类元数据（编号/名称/体系/视角），由作者图库整理而来。

## 许可证

代码与提示词文本：[MIT](./LICENSE)。图片不随包分发，版权归原作者，见 [NOTICE.md](./NOTICE.md)。
