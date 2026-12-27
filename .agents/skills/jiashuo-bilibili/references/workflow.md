# 固定操作流程

从 QuantifiedCinematography 仓库根目录运行。以下以 GFX100 II 为复查例，处理新片时替换 BV 号、分类、检索词和时间段。仓库外安装 Skill 时将 `S` 设为该 Skill 目录的绝对路径，给校验脚本传 `--repo` 指向仓库。

## 1. 环境和采集

需要 Node.js 24（或 22.19+ 的 22.x）、Python 3.10+、ffmpeg 与 ffprobe。`npm ci` 安装站点依赖。下载、转写和可选的画面字幕识别使用额外的 Python 依赖。

```sh
S=.agents/skills/jiashuo-bilibili
BV=BV1cj411x7hK
D=.video-work/$BV
python3 -m venv .video-work/venv
. .video-work/venv/bin/activate
python -m pip install -r "$S/scripts/requirements.txt"
```

两种入口选一个。已有授权素材时准备 B 站原片的 yt-dlp 元数据和同一时间轴的视频。元数据须有 `id`、`uploader_id`、`uploader`、`title`、`timestamp` 或北京时间 `date`、`duration`、`description`。推荐保留 `aid`。合并音视频省略 `--audio`。不传入剪辑版、拼接版或二次投稿。

```sh
python "$S/scripts/collect.py" local "$BV" --category camera \
  --meta "/path/to/info.json" --video "/path/to/video.mp4" --audio "/path/to/audio.m4a"
```

需要从 B 站下载时，仅使用已获授权、当前有权访问的原片。

```sh
python "$S/scripts/collect.py" download "$BV" --category camera
```

- `camera` 包括电影机。其余为 `light`、`lens`、`phone`。可直接输入完整 B 站地址。当前只支持首 P。其他分 P 先独立登记，不能套用首 P 链接。
- 署名联合投稿要人工核对简介、署名和分工，再传 `--collaboration 投稿者UID 起始秒 结束秒`。区间左闭右开。去除疑似转载、仅提名作者的片段。
- 可把 `--work 目录` 放在子命令之前，所有同批采集使用同一工作目录。脚本按工作目录串行请求，起始间隔至少 105 秒，完成后至少冷却 48 秒，失败后退避至少 15 分钟。遇到明确风控停止网络采集，先处理已有素材。不要换账号、并发请求或强行重试。
- `source.json` 存核对信息和本机路径，`candidate.json` 存候选。重新导入不覆盖候选。发布前确认日期、标题和路径均对应原片。

## 2. 简介与置顶

阅读全文，记录与器材相关的补充、解释及更正。仅在作者身份、视频、置顶状态均匹配时采用置顶正文。`aid` 缺失时先从 B 站原片页核实并补入 `source.json`。不要使用分 P 的 CID 代替 aid。

```sh
python "$S/scripts/collect.py" pin "$BV" --online
```

已有该视频的 B 站评论首屏 JSON 时改用 `--response 文件路径`，不重复请求。只采纳 `upper.top` 或 `top.upper` 的作者本人内容，其他评论即使被置顶也忽略。结果分为 `author`、`none`、`other`。没有访问到置顶区时保留 `unchecked`，在工作清单的 `pinUnavailable` 记录本次检查受限的原因。不要将未确认的内容写入候选。

## 3. 转写、看图、复听

```sh
python "$S/scripts/evidence.py" transcribe "$BV" --model small --device cpu --threads 4 --beam 3
python "$S/scripts/evidence.py" find "$BV" '读出|毫秒|勘误|更正|Premista'
python "$S/scripts/evidence.py" boards "$BV" --step 8
python "$S/scripts/evidence.py" boards "$BV" --start 8:24 --end 9:45 --step 1
python "$S/scripts/evidence.py" frames "$BV" 8:33 8:39 --around 2 --step 0.5
python "$S/scripts/evidence.py" listen "$BV" 8:28 8:38
```

- 已有模型可传 `--offline`。`whisper.json` 和 `whisper.srt` 为机器原稿。单段复听需要重转时使用 `transcribe "$BV" --start 8:24 --end 8:45`，保留原片绝对时间。检索该段用 `find "$BV" '毫秒' --track clip-504000-525000`。不同模型复核使用独立目录。
- 检查 `overview-*/index.tsv` 和拼图，进入 `frames/` 打开全分辨率图片，播放 `audio/` 的片段。文件名用毫秒，生产 `at` 用落在有效画面内的整数秒。秒数向下取整后若图没出现，应核实下一整数秒。特别短的画面保留触发前一秒并在底稿记帧位置。
- 有旁白和字幕不一致时，检查附近全部叠字与后续更正。作者的明确勘误字幕优先。对 [08:33 的实测](https://www.bilibili.com/video/BV1cj411x7hK/?t=513)，生产候选中该行只写以下内容。

```json
{
  "at": 513,
  "label": "5.4K 17:9",
  "conditions": {"画幅": "Premista"},
  "values": {"readout": 28.25},
  "kind": "subtitle"
}
```

每段读数按 [字段与示例](fields.md) 填入 `candidate.json`。纯口述的区间保留限制条件，参见 [ZV-E1 · 02:58](https://www.bilibili.com/video/BV1kX4y1R731/?t=178)。作者没有解释的现象不增加解释。任何核对记录另放 `review/source-checks.md`，按 BV 号、秒级链接、对象与工况、疑点、处理及依据记录。不要把核对记录放在 `public/`、`data/` 或网页构建输入目录。

### 画面字幕与遗漏复扫

有烧录字幕且本机支持时，另外执行以下步骤。可选的 RapidOCR 模型随依赖包安装，识别在本地完成，不需要把视频交给其他服务。

```sh
python -m pip install -r "$S/scripts/requirements-screen.txt"
python "$S/scripts/evidence.py" screen "$BV"
python "$S/scripts/evidence.py" find "$BV" '勘误|口误|记错|更正|说错|以字幕为准' --track screen
```

`screen.json` 每 0.5 秒采样画面底部的白字或黄字，独立于原始语音转写。仅检查片段时可用 `screen "$BV" --start 8:24 --end 8:45`，对应 `find "$BV" '勘误' --track screen-504000-525000`。识别可能遗漏正中的更正卡、无声图、闪现文字或不同位置的字幕。索引为空也要人工看图。看到「记错」等提示要继续向后查，直到找到给出更正数值的画面或确认没有公布更正值。

老片的灰白字幕有时压在黑边上方。先用 `frames` 看一帧，把字幕中心的纵坐标除以原图总高度（包括黑边），取到三位小数。用 `--line` 指定这个位置，先试十秒核对结果。窄体斜字可加 `--italic`。这些设置只改变本机 OCR 裁切，原片和默认索引保留。每次运行打印新索引的文件名，传给 `find --track` 时去掉目录和 `.json`。

例如[灯棒横评 25:29](https://www.bilibili.com/video/BV18t4y1W7zQ/?t=1529)的白字中心在全画面高度约 86% 处。下面的片段识别能定位「再次口误」。回看成片，确认字幕写的是利帅和 2 小时 56 分 45 秒。不要从语音推测另一个型号。

```sh
python "$S/scripts/evidence.py" screen BV18t4y1W7zQ --line 0.86 --start 25:21 --end 25:32
python "$S/scripts/evidence.py" find BV18t4y1W7zQ 口误 --track screen-line860-1521000-1532000
```

对于中心在 94.5% 处的窄体斜白字，可试 `screen "$BV" --line 0.945 --italic`。如果同一期有多种位置或字体，分时间段扫，保留含更正的所有索引。不要用后一次的识别覆盖原始字幕。

顶部、侧边、红字或整页更正通常不在底部字幕范围。先从拼图选时间段，再用 `--full` 每秒采样一次完整画面。该选项与 `--line` 和 `--italic` 互斥，耗时随画面中文字数量增加。全画面索引独立保留识别框在 1280 × 720 等比预览中的左、上、右、下坐标和识别分数。每个文字框单列，分数只供定位。小字、短暂出现的说明和小数点可能被漏掉，须逐帧复查。

```sh
python "$S/scripts/evidence.py" screen "$BV" --full --start 8:32 --end 8:35
python "$S/scripts/evidence.py" find "$BV" '勘误|刊误|口误|毫秒' --track screen-full-512000-515000
```

以[松下 S5 II · 06:56](https://www.bilibili.com/video/BV1TT411m7uE/?t=416)为例，画面上方的更正标题写作「刊误」，底部字幕仍保留原先的说法。查 `--uncovered` 时若同帧任意一行命中更正提示，保留这一帧的全部文字框。检索命中后要看标题、对象、正文和原表，区分确定结论与作者推测。

初步整理完 `candidate.json` 再检索一次。

```sh
python "$S/scripts/evidence.py" find "$BV" --uncovered 12
python "$S/scripts/evidence.py" find "$BV" --track screen --uncovered 12
python "$S/scripts/evidence.py" find "$BV" --unmatched 12
python "$S/scripts/evidence.py" find "$BV" --track screen --unmatched 12
```

`--uncovered 12` 重点列出与任何已登记读数相隔超过 12 秒的命中句，已登记处附近的勘误提示仍会列出。距离只用于排查遗漏。附近的图表仍可能多出工况、行或列，需要逐项看图。没有画面索引时跳过带 `--track screen` 的命令，直接复查完整影片。画面索引和检索不会改动 `candidate.json`。

`--unmatched 12` 在前后 12 秒内按指标或同单位字段与候选值逐项核对。即使附近已有实测，也列出未匹配的句子和勘误。例如 GFX100 II 的 [12:00](https://www.bilibili.com/video/BV1cj411x7hK/?t=720) 和 [12:11](https://www.bilibili.com/video/BV1cj411x7hK/?t=731) 分别关闭和开启动态范围优先，后者的 SNR=2 为 13.3 档。仅录入第一组时仍能搜到第二组。还可以用正则缩小范围，如 `find "$BV" 'SNR|毫秒' --unmatched 12`。

该命令覆盖常见的 SNR、斜率法、High 与 M-H、读出时间、EV、档、LW/PH、照度、百分数、D′uv、TLCI、SSI、Ra 和色温标注。相邻数值以顿号、和、及、与、至或到分隔时可共用尾部的单位。例如“10.6 和 18.2 lux”应同时核对 [3200 K](https://www.bilibili.com/video/BV18t4y1W7zQ/?t=1276) 和 [5600 K](https://www.bilibili.com/video/BV18t4y1W7zQ/?t=1266) 两张图。保留每张图自己的秒数。曝光分数 `+8⅔ EV`、`+8 又 2/3 EV`、`+8 2/3 EV` 均能识别成同一读数，像 [RAPTOR-X 的 07:59](https://www.bilibili.com/video/BV1Bp4y1m7wy/?t=479)。

筛查只处理写出数字的文字，可能把测试条件、口播约数、光圈变化或 OCR 错字列入。同值不同条件、分散到多行的读数、图中无口播的行列仍需人工检查。若多个档位和多个读数连续出现，核对作者是否逐项配对。不得从命中结果直接入库。

## 4. 逐项核对

模式选好后，所有命令用相同模式。脚本只读站点，`--template` 仅在工作目录新建 `review.json`，拒绝覆盖。

- **新片或追加独立批次**，不加模式选项。追加时只填新增批次，并使用未占用的批次编号。
- **复查现有数据**，将完整的已入库 JSON 复制到一次性工作目录的 `candidate.json`，每次运行都加 `--existing`。须与站点一致。原始候选尚有工作内容时先另存，不能覆盖。
- **校订已入库的整期**，将完整的修改版置于候选，每次运行都加 `--replace`。仅支持单一文件的整片替换校验，须额外比对整片差异。脚本不会覆盖仓库文件。

```sh
node --experimental-strip-types "$S/scripts/audit.mjs" --template "$D"
```

可选的离线核对页把候选数值、秒级链接、原片简介、核实过的置顶、Whisper 和画面字幕放在一起。以上命令生成清单后，再运行下面的命令。复查本例 GFX100 II 时，生成、核对和最后校验三条命令都要在 `"$D"` 前加 `--existing`。

```sh
node --experimental-strip-types "$S/scripts/audit.mjs" --worksheet "$D"
```

1. 在本机打开 `$D/worksheet.html`。只加载本目录里 BV 号匹配的识别文件。联合投稿限家硕负责的区间。选同一时间轴的完整本地视频或音频，再确认文件与 BV 号对应。播放器可按秒定位、微调或复听前后 5 秒。没有本地文件也可点 B 站链接回看。只听音频不能确认图表和画面勘误。
2. 搜索型号、工况或读数。逐组对照每一行再勾选。确定是作者勘误的字段才加入勘误清单，普通字幕与置顶复测不需要勾为勘误。发现候选错误先改候选，归档旧页和清单，再重新生成两份文件。生成命令拒绝覆盖。
3. 用「导出核对清单」保存进度。页面不会自动保存或写回文件。下次「载入进度」只接受同一 BV、模式、候选和来源版本。完成后先备份旧清单，再把导出的文件作为 `$D/review.json` 执行最终校验。网页、清单、原片、字幕都只留在工作目录。

清单 `evidence` 按秒数和来源分组，`subjects` 列出来自该处的型号、批次、行号、条件、单位和读数。点开每个 `link`，核对同组每个数据和说明后才把该组 `checked` 改为 `true`。完成各项 `checks` 后逐项确认，禁止批量勾选。不要编辑清单里的版本号、来源链接或读数。

未发现作者更正时设 `correctionStatus` 为 `none`，`corrections` 为空数组。有更正时设为 `present`，逐项记录最终采用的更正。以下为 GFX100 II 的**单个字段示例**，整片有多处时必须分别写。`row` 是该设备 `measurements` 的零起始序号。测点 `field` 用 `roi.1` 至 `roi.60`。

```json
{
  "device": "fuji-gfx-100-ii",
  "batch": 1,
  "row": 1,
  "field": "readout",
  "at": 513,
  "kind": "subtitle",
  "value": 28.25
}
```

```sh
node --experimental-strip-types "$S/scripts/audit.mjs" "$D"
```

文字勘误也要能追到原位。离线核对页提供下列选项，只有作者明确改正了相应内容才勾选。

- `@note` 对应读数旁的 `note`。秒数用 `noteAt`，保留原始实测值的 `at`。例如 S5 II 的 4K 测试图在 [06:44](https://www.bilibili.com/video/BV1TT411m7uE/?t=404)，作者对采样方式的解释在 [06:56](https://www.bilibili.com/video/BV1TT411m7uE/?t=416)。
- `@deviceNote` 对应器材说明，`row` 是 `notes` 数组从零开始的下标，`at` 为该说明的秒数。置顶补充还需在候选中保留正确的 `rpid`。
- 若作者在同一条书面标注里修正工况，选 `@label` 或 `@condition.条件名`。不同秒数的补充说明应独立引用。
- 文字字段的 `value` 是候选中采用的完整文字。仅画面明确勘误的原片说明记为 `kind: "subtitle"`，简介与作者置顶分别记为 `description`、`pinned`。读数之外的更正不会生成新的测量点。

来源、置顶、数据或模式变更后，归档旧清单，重新生成并核对。校验失败先读错误、回片检查再修改。不能靠更改审核结果使错误读数通过。

## 5. 入库检查

检查 `git status`。若请求包含网站入库，把通过核对的文件写到 `data/videos/<BV号>.json`，追加独立批次另取文件名。保留历史工况和来源，复测只写新测到的字段。`cover` 可省略，使用时准备 `public/stills/<id>-<BV号>.webp` 并核实该秒。新片不需要修改 Svelte 页面或首页精选。

```sh
npm run data
npm run build
npm run test:skill
npm run test:e2e
git diff --check
```

在浏览器检查逐字段最新、历史批次、同型号跨片合并、新增字段、原片跳转与 CSV。新增 Worker 数据结构时补跑 `npm run worker:check` 与 `npm run test:worker`。浏览器测试需要 Chromium。检查文件列表，避免把视频、字幕、工作清单、热链接、密钥或整理者注解打入生产包。
