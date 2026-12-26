# Quantified Cinematography

面向摄影与电影制作的器材实测库。内置内容只取自 [家硕_JiashuoMedia](https://space.bilibili.com/228311343/video) 在 B 站发布或署名的实测。涵盖相机及电影机、镜头、灯光、手机。站内读数、测试备注、曲线测点、表格单元格与导出文件均可跳回原片对应秒数。

站点采用 **Svelte 5、TypeScript 和 Vite**，可直接部署到 Cloudflare Workers。器材实测、指标字典和精选顺序都放在独立的 [data](data/) 目录。构建时先校验数据，再随站点一起发布。浏览和本机录入均不依赖数据库。

## 使用

- 在器材库按类别、品牌和指标筛选。按 `/`、`Ctrl+K` 或 `⌘K` 搜索型号、别名、条件、指标或 BV 号。可以用空格组合关键词，例如 `PB70 80m` 或 `O-Log2 3x SNR2`。
- 打开器材详情，在条形图与数据表之间切换。部分实测提供光圈、ISO、亮度、距离或色温曲线。横轴按测点等距排列，连线只帮助阅读趋势，不产生中间读数。
- 详情页「复制页面链接」保留批次、指标、图表或表格、筛选条件、手动选中的曲线和测点、显色工况、分布图、所选方格及测点方向。移动指针临时预览不会改变链接。本机录入的数据需要先导出并在另一台设备恢复，分享链接只带视图参数。
- 镜头和机身的画面分布按 3 行 5 列呈现。可以在上、左、右、下之间切换整幅图的取值位置，每格直接显示该位置的原始读数。点选后可查看格内四个测点和各自的出处，缺少读数的测点留空。星号标出取自不同批次的格子。原图只写 MTF50 而未标单位时，选择「图示值」录入（JSON 使用 `roiUnit: "图示值"`），与 LW/PH 测点分开合并和着色。色差面积使用 `roiUnit: "%Ctr-Cor"`，按原图抄录相对于中心至画面角落距离的百分数。MTF50P、MTF20P 以峰值的 50% 和 20% 为阈值，分别写入 `roiMetric`。普通 LW/PH 分布默认 MTF50。各类分布图独立筛选、切换、比较和回填，CSV 保留指标和单位。
- 同时比较最多四款器材，可按指标分别选择工况。先加入一款有多次测试的器材，可在历史对比中并排选择两次测试。历史对比优先选择有共同工况与指标的近期记录。对比时各指标自动选中可精确匹配的同一工况，匹配不到则显示各自首项，请核对条件。
- 对比页的「画面分布」可同步选中多台器材的同一位置。仅相同指标和单位使用同一色阶。每个原始测点保留日期与秒级出处。未标单位的分布图仅在详情中显示。
- 在「色光还原」里对照目标样本和各灯的实测色相、饱和度。两项各自保留来源。色块采用恒定 V 的 HSV 示意，屏幕无法复原灯具光谱。新增这类测量时，工况名用 `H51 S15` 这样的目标样本标签，读数键用 `hue` 和 `sat`。
- 灯光的「显色指数一览」在同一刻度上显示 Ra 和各 R 值，可选择色温等工况。色条用于区分色样。CIE 1931 xy 图为色度散点图，只有同一批次、日期与工况都齐全的 RGB 三个原色才连成三角形。悬停或聚焦可读出坐标。点和各分量都能打开 B 站对应位置。
- 原片索引可以导出当前筛选范围的片单。含发布者、器材、首个收录片段和实测秒数。打开「片段目录」，在本期内搜索型号、工况、指标、读数或时间码。例如在富士 GFX 100II 一期搜索 `Premista 28.25`，可直接跳到 [08:33 的画面字幕](https://www.bilibili.com/video/BV1cj411x7hK/?t=513)。同一画面的多组器材可展开查看。地址栏保留片单类别、检索词、打开的目录和片段检索词。
- 详情页导出所选视图的 CSV。对比页导出所选器材与批次的完整读数。页脚导出全库所有批次，包含 BV 号、原始秒数、可点击地址、条件和单位。
- 通过页脚的「录入测试」创建新器材或追加一组实测。可沿用历史工况，填入本次更新的指标与秒数。默认只保存在当前浏览器。通过「数据说明」备份本机 JSON，在「录入测试」中恢复。可选的共享写入见下文。

## 收录口径

每个数值均须有具体器材、工况、单位与原片位置。用音频识别和画面索引辅助定位，再核对图表、画面字幕或口播。Whisper 转写只作检索辅助。纯方法说明、标称规格和无法确定器材的图表不纳入实测。原图未说明单位的分辨率以「图示值」单列，只供同图对照，不推断 MTF 阈值或换算为 LW/PH。未录入的候选片仅在整理者的核对文件中列出。

网页只呈现片中实测、拍摄条件和可定位的原作者说明。说明限原片、对应简介与家硕本人的置顶评论。**作者在成片中给出勘误字幕时以其为准**。只发布确认后的数值。标注差异、整理者推断及未归属的图表单独保存在 [核对记录](review/source-checks.md)，不进入页面、搜索、导出或 Worker 资源。没有证据的条件留空。

同一期的不同样机在原片索引中分别列出。例如小米 14 Ultra 的[新旧样机对照](https://www.bilibili.com/video/BV1jE421G7dj/?t=194)和[三机横评](https://www.bilibili.com/video/BV1jE421G7dj/?t=211)采用不同精度，数值表采用后者的新机小数。另一期[引用的动态范围](https://www.bilibili.com/video/BV1ZkrdBxEen/?t=287)作为独立来源记录。记录数包含同图引用，不能直接当作独立拍摄样本的数量。

**同图引用**

已核实原始读数的重复图表，用 `original` 指向原片的 `bvid` 和整数秒 `at`。系统会检查器材、测试条件、日期、读数与测点。引用片保留自己的跳转地址，并附原图秒数。逐项最新只统计原测一次，以免把一条曲线割裂。例如 [vivo 评测中的 iPhone 对照](https://www.bilibili.com/video/BV1CHmGYPE7C/?t=1284)取自 [Apple Log 评测中的 ISO 800 图](https://www.bilibili.com/video/BV1HM411X7sE/?t=135)。另一次测量即使结果相同，也应当作为新测试录入。

**逐项最新**以器材 ID、工况名、测试条件和指标 ID 定位一条实测。按实测日期从新到旧取第一个有值的读数。各读数可单独标明实测日。没有单独标明时，沿用批次的实测日。两项均缺失时，采用原片的北京时间发布日期。同日优先日期较新的原片、本片实测、较大的批次号，其余平局按 BV 号稳定排序。整组历史汇总数据用 `reprint: true` 标记，单项仍按日期参与合并，卡片日期和原片标题优先采用专测或直接对照记录。零是有效读数。每项保留原始日期、批次和秒数。不同条件独立显示，未复测的指标自动保留历史值。选择具体批次后只看该次实测。分布图的 60 个测点也分别取最新值，缺测位置不借用相邻的读数。

## 本地开发

建议使用 Node.js 24 和 npm。若用 Node.js 22，请使用 22.19 或更高的 22.x 版本。

```shell
npm ci
npm run dev
```

构建会检查 Svelte 和 Worker 类型、校验数据并运行单元测试。浏览器测试需 Chromium，已有可执行文件时可设置 `CHROMIUM_PATH`。

```shell
npm run build
npx playwright install chromium
npm run test:e2e
npm start
```

默认监听 `127.0.0.1:5173`。也可将 `dist/` 直接发布到静态服务器或子目录。使用哈希路由，无需服务端重写。字体和缩略图本地提供。浏览器不会自动向 B 站请求媒体。

## Cloudflare Workers 部署

在项目根目录安装依赖后，使用仓库自带的 Wrangler。配置文件 [wrangler.jsonc](wrangler.jsonc) 通过自定义构建命令运行 `npm run build`，前端及数据包走 Workers Static Assets，`/api/*` 交给 [worker/index.ts](worker/index.ts)。本地预检和测试的命令如下。

```shell
npm ci
npm run worker:check
npm run test:worker
npm run worker:dev
```

- `worker:check` 执行 `wrangler deploy --dry-run`，完成构建和绑定校验，不发布。
- `test:worker` 要求已有本次构建产物。用隔离的本地 workerd 和临时 SQLite 测试静态数据、鉴权、并发提交、跨片引用与重启持久化。
- `worker:dev` 本地预览，默认地址为 `http://127.0.0.1:8787`。可在另一终端运行 `QC_E2E_BASE_URL=http://127.0.0.1:8787 npm run test:e2e`。
- 正式发布用 `npx wrangler login` 登录目标账号，再运行 `npm run deploy`。接入 Workers Builds 时使用仓库根目录和 Node 24，部署命令为 `npm run deploy`。留意项目名需与配置中的 `name` 一致。构建已由 Wrangler 调用，无须重复设置。

默认共享接口只读，本机记录保存在当前浏览器。需要跨设备共享时，在目标 Worker 上使用 `npx wrangler secret put QC_ADMIN_TOKEN` 设置至少 24 字节的随机密钥。页面会在核对结果后提供共享写入选项。切勿把密钥放进 `data/`、`VITE_*` 或代码。需要本地试写可在已忽略的 `.dev.vars` 里配置测试密钥。

共享写入由绑定 `RECORDS` 指向的 SQLite Durable Object 串行检查和追加。首次部署的迁移已随配置提供，无须手工建库。共享记录会公开展示。关闭写入后若仍需展示既有共享记录，把普通变量 `QC_SHARED_READ` 设为字符串 `1` 并移除密钥。静态数据、共享记录与浏览器本机记录分开存放，部署新版本前请避免在不同存储中重复收录相同批次。

## 可选的 Node 与 Docker 服务

`npm start` 运行 Node 单进程服务。未设置 `QC_ADMIN_TOKEN` 时共享接口只读。本机录入始终可用。配置至少 24 字节的随机管理密钥后，管理员可在核对读数后选择「共享库」并输入密钥。共享记录对访问者公开，请勿写入私密内容。密钥只用于本次提交，不写入浏览器存储或前端构建产物。公网部署请在 HTTPS 反向代理后使用。

| 配置 | 默认值 | 用途 |
| --- | --- | --- |
| `HOST` / `PORT` | `127.0.0.1` / `5173` | Node 监听地址 |
| `QC_DATA_DIR` | `.records` | 共享记录目录，每次新增写入独立 JSON 文件 |
| `QC_ADMIN_TOKEN` | 空 | 仅服务端设置，开启追加写入 |
| `APP_PORT` | `5173` | Docker Compose 主机端口 |

```shell
docker compose -f docker-compose.prod.yml up -d --build
```

容器以非特权用户运行。卷 `qc_records` 挂载到 `/data`，重建镜像前请备份共享记录。使用自有证书的构建环境可通过 BuildKit 的可选 `npm_ca` secret 传入 CA 文件。

`GET /api/records` 只返回共享追加记录与是否启用共享写入。`POST /api/records` 要求 Bearer 密钥和单条 JSON，限制 256 KiB。写入前会把内置与共享记录一起校验，拒绝重复批次、未定义指标、越界时间码以及外部封面。使用同目录临时文件与重命名写入。多个实例不应共用同一写入目录。需要更正共享记录时，先备份、停服、校验变更并重启。共享库与版本库合并时请避免同一批次重复加载。

## 结构与扩展

| 位置 | 责任 |
| --- | --- |
| `data/videos/*.json` | 每期原片或独立追加批次 |
| `src/schema.ts` | 结构、类型、日期、BV 号、时间码与批次校验 |
| `data/metrics.json` | 指标标识、单位、分类、中文名称与取值范围 |
| `data/colour.json` | 显色指数的排列与示意颜色、对比图系列配色 |
| `data/featured.json` | 首页精选的器材 ID、BV 号与顺序 |
| `scripts/pack.mjs` | 合并与校验数据，生成生产数据和 Worker 冲突校验索引 |
| `src/data.ts`、`src/metrics.ts` | 加载带内容指纹的生产数据包、提供指标定义与数字格式 |
| `src/library.ts` | 版本合并、工况、来源地址、CSV、搜索与摘要读数 |
| `src/sweep.ts` | 同一批次内的测点与曲线分组 |
| `src/App.svelte`、`src/components/*.svelte` | 路由、器材、报告、对比、原片与录入界面 |
| `worker/index.ts`、`wrangler.jsonc` | Workers 入口、静态资源绑定、共享存储与迁移 |
| `public/stills/` | 取自原片的展示缩略图 |
| `server/start.mjs` | 静态服务与可选的共享追加接口 |
| `tests/`、`e2e/` | 单元测试、全库校验与浏览器回归 |

### 从新视频提取

仓库内置 [家硕 B 站实测提取 Skill](.agents/skills/jiashuo-bilibili/SKILL.md)。在项目里使用 `$jiashuo-bilibili` 并提供 BV 号或原片链接。它覆盖相机及电影机、镜头、灯光、手机，提供限速采集、Whisper 转写、抽帧、复听、作者置顶核实和逐条审阅清单。可直接使用[操作手册](.agents/skills/jiashuo-bilibili/references/workflow.md)中的命令。清单由人逐条确认，脚本不会自动入库或推送。

脚本仅在整理素材时使用。部署不需要 Python、FFmpeg 或 Whisper。在已执行 `npm ci` 且装有 Python 3.10+ 的环境下，可用 `npm run test:skill` 离线检查提取流程。

### 更新器材库

用站内「录入测试」核对后可下载 JSON。把单条 JSON 放进 `data/videos/`，文件名建议写成 `BV号.json` 或 `BV号-批次名.json`，然后运行 `npm run data` 单独检查。更新内置数据后重新运行 `npm run dev` 或 `npm run build`。所有期次会合并到 `dist/data/catalog-<内容指纹>.json`，文件名随数据变化，旧缓存不会覆盖新读数。静态资源和 Worker 索引来自同一次构建，不要直接编辑 `.generated/` 或 `dist/`。

添加器材时可参考 [SIGMA FP2 的记录](data/videos/BV1UcUCz3EMc.json) 和 [该片第 325 秒](https://www.bilibili.com/video/BV1UcUCz3EMc/?t=325)。内置数据使用以下约定。

1. 原片以 `bvid` 为键，`date` 为发布日期，`duration` 为总秒数。一个视频的 `devices` 可包含不同器材，也可包含同一器材的不同批次。纯方法不写入实测库。若为联合投稿，使用 `collaboration` 记录发布者 `uploader` 和家硕的技术测试章节起止秒数 `start`、`end`。按左闭右开区间校验读数、备注、摘要和封面。
2. 同一型号复用 `id`、`brand`、`model` 与 `category`。同片多次测量使用递增的 `batch`。可用 `batchName` 区分样本与固件，用 `measuredOn` 填写已知实测日。读数本身也可以有 `measuredOn`，适合标注同一原片里早先拍摄的对照图，排序和导出时优先使用该日期。录入未知日期时请省略该字段。
3. `measurements` 每行包含工况 `label`、条件字典 `conditions`、数值字典 `values` 与整数秒 `at`。同一工况中来源秒数不同的读数分行保存。缺失字段省略。单位由指标 ID 决定。可选的 `roi` 包含 60 个 MTF50 或色差面积测点，逐行、从左到右排列，每格依次为上、左、右、下，缺失位置设为 `null`。只有测点时传 `values: {}`。界面支持整图粘贴或以 `29=1420 30=1566` 形式只录入部分点，序号从 1 开始。同一批次同一工况不能重复录入相同指标。
4. `kind` 使用 `chart`、`subtitle`、`voice`、`description`、`pinned` 表明依据。作者对读数的说明放入 `note` 和 `noteAt`，可选 `noteOrigin` 为 `video`、`description` 或 `pinned`。整组说明可放入 `notes` 中，每条独立填写 `at`、`text` 和可选的 `origin`。来自作者置顶的行在同一对象附字符串 `rpid`。简介或置顶说明同样需要填写原片中对应的秒数。可选的批次说明 `summary` 只允许作者表述，必须附 `summaryAt`。封面需附 `cover` 秒数与 `public/stills/{id}-{bvid}.webp`，无封面的 JSON 同样可用。
5. 新增物理量时在 `data/metrics.json` 注册新 ID，选择独立单位与合理范围。口径不同请使用不同 ID。新增或修改数据后运行 `npm run build`。
6. 跨片出现完全一致的旧图时，可以用 `original` 指明原片 `bvid` 和原图秒数 `at`。构建会核对原始日期、器材、条件和具体数值。未知原图实测日时，不把发布日期填进 `measuredOn`。引用行自动沿用原图的实测日，缺少实测日时显示原片发布日期。精确引用保留在单次记录，不重复计作新的实测。
7. 原始音视频、转写和核验底稿放在已忽略的 `.video-work/` 或仓库外。仓库内的核对记录与 Skill 不会打进生产资源。
