# 实测字段与原片示例

每次先读项目的 `data/metrics.json`。下列键是索引，不要求每期都具备。先确认具体型号、实测方法与单位，再选键。不存在同口径指标时，先扩展字典及相应测试，不复用含义不同的键。

## 相机与电影机 · camera

- 遇到同型机对照时，逐一比对图表文件名、软件报告时间、工况和所有读数。可对照 [α6700 评测里的 FX30 图](https://www.bilibili.com/video/BV1Az4y1773t/?t=280) 与 [FX30 原片](https://www.bilibili.com/video/BV1PG411L7Je/?t=90)。两张图的报告时间、五项读数都相同，引用记录用 `original` 指向原片。另一个例子是 EOS R6 III 在 [01:14](https://www.bilibili.com/video/BV1ceUdBEEre/?t=74) 和 [14:45](https://www.bilibili.com/video/BV1ceUdBEEre/?t=885) 的 ISO 800，图中 SNR=2 分别为 10.3 与 10.4 档，两组都保留。
- 同一报告中两项 SNR 相同，也要看其余列。FX30 在 [02:21](https://www.bilibili.com/video/BV1PG411L7Je/?t=141) 与 [02:42](https://www.bilibili.com/video/BV1PG411L7Je/?t=162) 中的 High 分别为 8.12 和 8.22 档，斜率法分别为 13.4 和 13 档。第二张有 LUT 标识，另有[手动还原的结果](https://www.bilibili.com/video/BV1PG411L7Je/?t=168)。三者分别保留。
- 作者对可用性的条件要随读数保存。[V-RAPTOR XE 的 ISO 6400](https://www.bilibili.com/video/BV1CNKD6YEJu/?t=644) 只在[交付 4K 的限定](https://www.bilibili.com/video/BV1CNKD6YEJu/?t=646)下讨论。另段作者把 [ISO 1600、3200](https://www.bilibili.com/video/BV1CNKD6YEJu/?t=668) 和 [6、7 档高光](https://www.bilibili.com/video/BV1CNKD6YEJu/?t=669)一起说，未明确给出一一对应关系。保留两档 ISO 的共同条件和高光范围，不拆成两项推测的单点。
- 用机内图表复核口语缩写。比如 [GH7 的 05:08](https://www.bilibili.com/video/BV1bz421q7NX/?t=308) 字幕明确写 ISO 500 到 ISO 3200。Whisper 可能把口语“三千二”写成 32。若没有明确数字，保留疑点并逐句复听。
- 以机身、传感器窗口、画幅、分辨率、编码、Log、帧率、基准 ISO / EI、固件等区分条件。ISO、EI 和曝光档数不可互换。外录、内录、降噪及不同过热选项要分开。
- 动态范围常见 `snr2`、`snr1`、`slope`。只抄对应列。宽容度测试按作者的基准和终点选 `pullplus`、`pullminus`、`highlight` 等，不能用动态范围代替。逐模式读出时间用 `readout`，单位 ms。感光度、散热、连拍、自动对焦、码率等也须有实际测试，区分报警、停机和复录。
- [SIGMA FP2 · 05:25](https://www.bilibili.com/video/BV1UcUCz3EMc/?t=325) 的 4K L-Log H.265、ISO 1250、25p 图为 `snr2 = 12.6`、`snr1 = 13.8`、`slope = 15.9`。图例还有 `drhigh = 10.2` 和 `drmedhigh = 11.6`，均按原图抄录。对应 `data/videos/BV1UcUCz3EMc.json`。
- 同一个曝光量可以有不同结论。[URSA Cine 17K 开启高光恢复](https://www.bilibili.com/video/BV19LuGzAEBr/?t=634) 的 +6 EV 用 `pullplus`，[关闭高光恢复](https://www.bilibili.com/video/BV19LuGzAEBr/?t=647) 时同样的 +6 EV 用 `pullfail`。只在作者明确说无法正常还原时记录失败档位。单纯展示素材用 `pullshown`。细节明显丢失的起点可用 `clipplus`。
- [FUJIFILM GFX100 II · 08:33](https://www.bilibili.com/video/BV1cj411x7hK/?t=513) 的 Premista 5.4K 17:9 采用画面勘误字幕的 `readout = 28.25`。不在展示页附冲突说明。
- 同一场测试中，区分作者组织的测试与转述别处的测评。比如 [FX30 4K 25p 的 15.11 ms](https://www.bilibili.com/video/BV1PG411L7Je/?t=719) 来自本期组织的频闪测试，作者说明[由 86 号片场完成](https://www.bilibili.com/video/BV1PG411L7Je/?t=629)。用两个秒数。其他媒体的测评引用不作为家硕的自测结果。
- [Nikon Z8 · 14:55](https://www.bilibili.com/video/BV1Pj411Q7Q4/?t=895) 用后出的字幕卡，40 °C 下 8K NRAW 25p 与 50p 分别为 20 和 16 分钟。用两个 `thermalmins`，均标 `kind: "subtitle"`。没有说停机就不要填过热停机时间。
- [SIGMA BF · 07:31](https://www.bilibili.com/video/BV1NCjEz9ETW/?t=451) 机背显示充电电量 59%，录入 `chargelevel`。保留起始电量约 3%–4%、充电不到一小时和充电方式。作者[估计的拍摄张数](https://www.bilibili.com/video/BV1NCjEz9ETW/?t=432)仅作口述说明，不推算完全充满所需时间或额定续航。
- [Pocket 4P · 10:33](https://www.bilibili.com/video/BV17GJg6CE6N/?t=633) 把慢动作的 1× 100p、1× 240p、3× 100p、3× 200p 分开。图表给出了四个值，不能只抄作者念出的两项。
- 口述区间按本片分开录入。例如 [FX5 · 19:41](https://www.bilibili.com/video/BV1F4g66VERt/?t=1181) 欠曝约 −3 到 −4 EV，下界 `underlow = -4`、上界 `underhigh = -3`。注意负号和大小关系，禁止取平均。过曝可拉回、细节损失起点、偏色和噪声起点分别用 `pullplus`、`clipplus`、`shadowtint` 和 `shadowgrain`。

## 镜头 · lens

- 分开同系列的焦距、样本、倍率、机身、测试距离、焦点、画幅、F 值与 T 值。变焦镜头各焦段独立，标明矫正开关。核对横纵方向、中心与边缘、加权与单点、像高与线对及图中单位。
- `mtf50` 为加权 MTF50（LW/PH），`center`、`edge` 与 `local50` 分别为中心、边缘、局部读数。`mtf10`、`mtf30` 等为对应频率下的 MTF，不能错填成分辨率。另有 `smia`、`caarea` 等，保留标明的符号与单位。没有明确读数的呼吸、眩光与焦外示例不估值。
- 检查标板图底部的 MTF asymmetry x,y 两项。左右为 `asymx`，上下为 `asymy`，按图中百分数抄录，保留负号与小数位。不能用分布图推算这两个数。显示 NaN、提示测点不足或字被裁掉时留空。异常读数应核实邻帧、小数点、单位和作者勘误，疑点只写入独立核对记录。
- [NiSi T1 Prime 50mm · 10:24](https://www.bilibili.com/video/BV1rDaw6ZEt6/?t=624) 在 Sony ILCE-1M2、50 mm、T1 的加权 `mtf50 = 1274`。不要填到单一画面位置。原图左下角的不对称度分别为 `asymx = -11.3`、`asymy = -2.2`。对应 `data/videos/BV1rDaw6ZEt6.json`。

## 灯光 · light

- [Omnibar 的峰值波长](https://www.bilibili.com/video/BV1sf5g6CEcY/?t=548)在 3200 K 下为 633 nm，用 `wave`。作者对 [INFINIBAR 和 TITAN](https://www.bilibili.com/video/BV1sf5g6CEcY/?t=551) 说的是[约 640 nm](https://www.bilibili.com/video/BV1sf5g6CEcY/?t=552)，两者都用 `waveapprox`。后面提到的相机红外截止波段是作者对现象的解释，不能当作另一盏灯的实测。

- “应为”有时指理论值。先读整句并查原图，确认作者是否在改正同一项实测。[STORM XT52 · 21:04](https://www.bilibili.com/video/BV1ND7bzXEyM/?t=1264) 的 7750 lx 是按平方反比定律给出的预期值，只放进作者说明。[20 m 柱状图](https://www.bilibili.com/video/BV1ND7bzXEyM/?t=1268) 的平行光附件实测 9300 lx，菲涅尔实测 3940 lx。只有作者明确勘误时才用更正后的数字替换实测。
- [STORM CS32 · 09:10](https://www.bilibili.com/video/BV1Pvba66E5G/?t=550) 同屏比较钨丝灯 xy 模拟和 CCT 3200 K，左上与左下分别记录 2983 K、3180 K，SSI T 分别为 94、92。右图是参照光源，3200 K 是设定值。
- 分栏核实每盏灯、光源模式、距离、设定色温、亮度、单灯或组合、附件、供电和环境。裸灯 `bare`、标准罩 `reflector`、一般照度 `lux`、调光 `dimlux` 按图分开，均为 lx。不能由距离推算另一点。
- 横评里单独标明型号的参照灯也要建档。以 [照度对照图](https://www.bilibili.com/video/BV1Pvba66E5G/?t=209) 和 [SSI 图](https://www.bilibili.com/video/BV1Pvba66E5G/?t=454) 为例，ARRI M40 有自己的一列，不能沿用另外两盏灯的附件角度。仅写 Tungsten 的一列没有具体型号，不能当成某一台钨丝灯。辨不清柱内数字时查相邻帧，不能按柱长或同类灯具估数。
- 设定值属于条件。实测色温 `cct`、偏移量 `cctoffset`、`duv`、`ra`、`r1` 至 `r15`、`tlci`、`ssi`、`tm30rf`、`tm30rg` 各自抄录。核实 SSI 参照光源。色相和饱和度区分目标与读数。供电、功耗、声压、续航以作者实测为限。
- [STORM CS32 与 MG4KR · 03:16](https://www.bilibili.com/video/BV1Pvba66E5G/?t=196) 在 1800 K、3 m 裸灯条件下分别为 8120 和 2260 lx。两个设备独立建行，不能颠倒图例。对应 `data/videos/BV1Pvba66E5G.json`。
- [三灯对照的作者置顶](https://www.bilibili.com/video/BV1dK411671P/?t=925#reply141431349984)更正了 D′uv 敏感度的说明。合格与更高标准作为作者说明，仪表读数仍按各灯、色温和图表位置归档。不要给器材附加评级。
- 对照铭牌、作者介绍和图例，区分新灯与同灯的附件。例见 [NOVA 9° 2×1 的铭牌](https://www.bilibili.com/video/BV15EvpBGEVK/?t=789) 和 [14:06 照度表](https://www.bilibili.com/video/BV15EvpBGEVK/?t=846)。NOVA 9° 2×1 是独立灯具，9° 不应填到 NOVA II 的附件栏。
- [五款灯棒 · 18:50](https://www.bilibili.com/video/BV18t4y1W7zQ/?t=1130) 的 `tlmf` 逐台逐格读取。将仪表中的对照灯写入 `conditions.参照`，同一设定下有多份参照记录时，以 `conditions.参照样本` 保存仪表编号。3200 K 的 T2c 对比 FS300-06，其他四款对比 FS300-03。不要将左右顺序、参照灯自身色温或 TLCI 误填为 TLMF。

## 手机 · phone

- 以手机具体版本为设备，主摄、超广角、长焦、倍率或等效焦距为条件。另记 App、系统、格式、曝光模式、Log/HDR、ISO、分辨率和帧率等有证据的条件。同型号不同样机独立批次。
- 逐摄像头核对 `snr2`、`snr1`、`slope`、`readout`、细节、宽容度等。屏幕色域、色度、灰阶和校准前后分开记录，不能把显示测量当成相机测量。像素数和厂商宣称不作实测。
- [OPPO Find X10 Pro Max · 03:08](https://www.bilibili.com/video/BV1yVnm6hEhz/?t=188) 的 1×、ISO 500、O-Log 2 Open Gate、30p 图为 `snr2 = 13`。对应 `data/videos/BV1yVnm6hEhz.json`。
- [同片 03:29 的人像](https://www.bilibili.com/video/BV1yVnm6hEhz/?t=209) 中，作者给出约 +7 EV，记录为 `highlight = 7`。这次实拍未明示感光度，不得沿用前一张图的 ISO。

## JSON 与多次测试

- 顶层为 `bvid`、`title`、`date`、`duration`、主分类 `category`、`devices`。每台器材有稳定的 `id`、`brand`、`model`、`type`、`category`、`batch` 和 `measurements`。同片同器材新样机用不同正整数 `batch`，附可核实的 `batchName`。不同 BV 可再次从 1 开始。已有型号优先沿用库中写法。已知的 `measuredOn` 可写在器材或读数上，均为 YYYY-MM-DD。否则省略。
- 每行有 `label`、`values`、`at` 和可选 `conditions`。条件值均为字符串。`kind` 在图表 `chart`、字幕 `subtitle`、口述 `voice`、简介 `description`、作者置顶 `pinned` 中选择。不同秒数或依据分行，0 为有效数值，缺项省略。作者明确说约值、上下限、范围时保留其口径，不能制造精度。
- 分布图 `roi` 固定 60 项。3 行 5 列按阅读顺序，每格上、左、右、下。缺点用 `null`，不绘制估读点。只录测点时填 `values: {}`。MTF50 默认为 LW/PH。峰值型用 `roiMetric: "MTF50P"` 或 `"MTF20P"`。图示无单位用 `roiUnit: "图示值"`，色差面积用 `"%Ctr-Cor"`。不混合指标或单位。
- 逐字段更新以器材、工况名、条件和指标（或同口径的测点位置）匹配。先看单条实测日，再看批次实测日，缺失才回退到发布日期。同条件沿用完全相同的键和值。不同条件不得为了合并而删减。仅当确认跨片复用相同图、同器材、同条件、同读数时才填 `original: {"bvid":"…","at":…}`。整批为旧测试汇编可设 `reprint: true`。保留本次出现的秒数。
- 作者解释优先放在对应行 `note`、`noteAt` 和 `noteOrigin`。整组用 `notes: [{ "at": …, "text": "…", "origin": "video" }]`。`origin` 与 `noteOrigin` 可用 `video`、`description`、`pinned`。置顶另附同对象的 `rpid`。示例见 [EOS C400 的作者置顶说明](https://www.bilibili.com/video/BV1gb421p7kA/?t=514#reply226755476576) 与 [09:00 的读数](https://www.bilibili.com/video/BV1gb421p7kA/?t=540)。无须补述的字段留空。
