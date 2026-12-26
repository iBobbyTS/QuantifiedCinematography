// One definition per physical quantity. Variants with different units or definitions
// deliberately get separate keys, even when the source uses the same display name.
export type Metric = {
  name: string
  unit: string
  group: string
  detail: string
  short: string
  range?: [number, number]
}
const spec = (
  name: string,
  unit: string,
  group: string,
  detail: string,
  short = name,
  range?: [number, number],
): Metric => ({ name, unit, group, detail, short, range })
const dr = (name: string, description: string) =>
  spec(name, '档', '动态范围', description, name, [0, 36])
const mtf = (name: string, detail: string) => spec(name, '', '调制传递', detail, name, [0, 2])
const resolution = (name: string, detail: string) =>
  spec(name, 'LW/PH', '分辨率', detail, name, [0, 50000])
const lux = (name: string, detail: string) => spec(name, 'lx', '照度', detail, name, [0, 1e9])
const color = (name: string, detail: string) => spec(name, '', '光色表现', detail, name, [-200, 100])
export const metrics: Record<string, Metric> = {
  esfrcenterraw: spec(
    '中心分辨率（图示值）',
    '图示值',
    'eSFR 原图',
    '原片 eSFR 柱状图的中心分辨率读数，未标 MTF 阈值和物理单位。仅供同一张图上的镜头和光孔相互对照。',
    '中心读数',
    [0, 100000],
  ),
  esfredgeraw: spec(
    '边缘分辨率（图示值）',
    '图示值',
    'eSFR 原图',
    '原片 eSFR 柱状图的边缘分辨率读数，未标 MTF 阈值和物理单位。仅供同一张图上的镜头和光孔相互对照。',
    '边缘读数',
    [0, 100000],
  ),
  footcandle: spec(
    '照度（英尺烛光）',
    'fc',
    '照度',
    '原片仪器以英尺烛光标出的照度。与勒克斯列分别照录，保留各自的舍入精度。',
    '照度',
    [0, 1e9],
  ),
  lbindex: spec('LB 指数', 'MK⁻¹', '光色表现', '白平衡报告的色温转换指数，沿用原图正负号。'),
  ccgm: spec(
    'G/M 偏移',
    '',
    '光色表现',
    '原片白平衡图中 G 记为正数，M 记为负数。与单列的 CC 指数符号不同。',
  ),
  tlmf: color(
    'TLMF',
    '相对于指定参照灯的电视照明匹配指数。保留各方向的实测值，两灯互换时读数可能不同。',
  ),
  hue: spec(
    '实测色相 H',
    '°',
    '色光还原',
    '色温表在指定 HSI 色样下的实测色相角。色相为环形量，0° 与 360° 同向。',
    '色相',
    [0, 360],
  ),
  sat: spec(
    '实测饱和度 S',
    '%',
    '色光还原',
    '色温表在指定 HSI 色样下的实测饱和度。',
    '饱和度',
    [0, 100],
  ),
  asymx: spec(
    'MTF 左右不对称度',
    '%',
    '分辨率',
    'Imatest 标板图底部 MTF asymmetry 的 x 方向原始有符号百分比。',
  ),
  asymy: spec(
    'MTF 上下不对称度',
    '%',
    '分辨率',
    'Imatest 标板图底部 MTF asymmetry 的 y 方向原始有符号百分比。',
  ),
  safezoom: spec(
    '全程焦点安全倍率',
    '倍',
    '像场覆盖',
    '镜头在指定机身全画幅模式下，为避开对焦过程中的像场边界而使用的画面放大倍率，按原片标记记录。',
  ),
  reslpph: spec(
    '分辨率（画高线对）',
    'LP/PH',
    '分辨率',
    '按画面高度记录的线对数。保留原图图注，不换算为 LW/PH 或推断未标的 MTF 阈值。',
  ),
  ccindex: spec(
    'CC 指数',
    '',
    '光色表现',
    'Sekonic 色温表的 CC 色偏指数。本图以正值表示红、负值表示绿，与 D’uv 分列。',
  ),
  localred: resolution(
    '红通道 MTF50',
    'Imatest 斜边图局部 ROI 的红通道 MTF50，按 RGB 三元组第一项记录。',
  ),
  localgreen: resolution('绿通道 MTF50', 'Imatest 斜边图局部 ROI 的绿通道 MTF50。'),
  localblue: resolution('蓝通道 MTF50', 'Imatest 斜边图局部 ROI 的蓝通道 MTF50。'),
  localcpp: spec(
    '局部 MTF50 频率',
    'cycles/px',
    '边缘响应',
    'Imatest 标注的 C/P，以每像素周期数为单位，与按画高归一的 LW/PH 分列。',
  ),
  undersharp: spec(
    '锐化不足',
    '%',
    '边缘响应',
    'Imatest 标出的 Undersharpening，与过冲、下冲幅度分开记录。',
  ),
  riseph: spec(
    '按画高归一的上升距离倒数',
    'PH⁻¹',
    '边缘响应',
    '原图 10% 到 90% 上升距离一栏标注的 per PH。直接记录图例读数。',
  ),
  closefocus: spec(
    '近摄距离标注',
    'm',
    '近摄',
    '原片在近摄展示画面标注的 CF，从焦平面起算。按原片的米制数值记录，未额外推断工作距离。',
  ),
  highlightloss: dr(
    '高光保留差值（损失）',
    '同机对照时，高光保留档位比参照模式减少的数量。差值按原片表述记录。',
  ),
  smeariso: spec(
    '明显涂抹时的感光度',
    'ISO',
    '低照度',
    '作者在逐档感光度实拍中开始观察到明显涂抹的档位，受机内处理、素材与观看条件影响。',
    '明显涂抹',
    [1, 1e7],
  ),
  bitrate: spec(
    '平均视频码率',
    'Mb/s',
    '录制文件',
    '文件信息中列出的这段实拍素材的平均视频码率。场景、编码模式与时长会影响实际码率。',
    '码率',
    [0, 1e6],
  ),
  bitdensity: spec(
    '每像素每帧位数',
    'bit/(px·帧)',
    '录制文件',
    '以视频码率除以像素数和帧率得到的数据密度。这里照录原片的文件分析结果。',
  ),
  streamsize: spec('视频流大小', 'MiB', '录制文件', '仅指示例文件中的视频流大小，不含音频和封装。'),
  recordseen: spec(
    '已观察录制时长',
    's',
    '持续录制',
    '在给定时间码读到的机内连续录制计时，表示至少录到了这一刻。记录点不是过热关机时间，也不代表最长可录时长。',
    '已录时长',
    [0, 1e6],
  ),
  rednoise: spec(
    '出现暗部泛红的欠曝量',
    'EV',
    '实拍宽容度',
    '以作者在欠曝提亮后指出暗部明显泛红的实拍档位记录，不能据此断定可用动态范围的下限。',
    '暗部泛红',
    [-30, 0],
  ),
  waitmin: spec(
    '拍摄等待下限',
    's',
    '拍摄响应',
    '原片估计的快门触发、倒计时到处理完成的合计等待区间下限。',
  ),
  waitmax: spec(
    '拍摄等待上限',
    's',
    '拍摄响应',
    '原片估计的快门触发、倒计时到处理完成的合计等待区间上限。',
  ),
  tlci: color('TLCI', '电视照明一致性指数，用于评价光源在电视摄像系统中的显色表现。'),
  lensct: spec(
    '镜头色温差',
    'K',
    '色偏',
    '来自视频实景测试卡画面的色温差异。按标注保留正负号，需结合光源、机身与白平衡理解。',
  ),
  lensgm: spec(
    '镜头绿品偏移',
    'G/M',
    '色偏',
    '视频在色温差旁标注的 Green/Magenta 方向读数。不同相机和软件间不宜直接换算。',
  ),
  centerlp: spec(
    '中心分辨率（线对）',
    'LP/mm',
    '分辨率',
    '原图给出的中心区域分辨率，每毫米线对数。与 LW/PH 分开记录，不推算 MTF 阈值。',
  ),
  recovercolor: spec(
    '欠曝后辨色',
    'EV',
    '实拍宽容度',
    '在给出的欠曝幅度下，作者仍能辨别基本色彩。此值不等于无噪声的可用宽容度，也不代表绝对极限。',
  ),
  texturegap: spec(
    '纹理出现差异的欠曝量',
    'EV',
    '实拍宽容度',
    '作者在同一机型的实拍提亮测试中开始看出纹理差异的欠曝幅度，判断受样张、输出倍率与降噪影响。',
  ),
  imagefile: spec(
    '单张照片文件大小',
    'MB',
    '文件与分辨率',
    '取自实拍样张的文件信息。编码、画面细节、画幅和拍摄模式均会改变文件大小。',
  ),
  imagepixels: spec(
    '成片像素数',
    '万像素',
    '文件与分辨率',
    '记录视频明确给出的输出像素数量，不能据此推断有效光学分辨率。',
  ),
  spl: spec(
    '近场声级计读数',
    'dB',
    '散热与噪声',
    '声级计紧靠机身时的瞬时示值。麦克风距离与风道位置影响很大，不能据此推算片场收音噪声或比较标准距离声压。',
    '近场声级',
    [0, 200],
  ),
  power: spec(
    '实测输入功率',
    'W',
    '功率',
    '灯具的实际输入功率，包括电源和散热等损耗。测量条件见对应色温与模式。',
    '输入功率',
    [0, 1e6],
  ),
  smia: spec(
    'SMIA TV 畸变',
    '%',
    '畸变',
    '保留 Imatest 输出的正负号。单一形态下负值常见于桶形，正值常见于枕形。若软件提示 Mustache，代表波浪形畸变，不能只看正负号。',
  ),
  dist3: spec(
    '三阶 k₁',
    '',
    '畸变',
    'Imatest 中 3rd ord 的径向畸变系数 k₁，需要保留相同坐标归一化与模型。',
  ),
  dist51: spec('五阶 k₁', '', '畸变', 'Imatest 第五阶模型中列出的第一个径向系数。与五阶 k₂ 配套使用。'),
  dist52: spec('五阶 k₂', '', '畸变', 'Imatest 第五阶模型中列出的第二个径向系数。与五阶 k₁ 配套使用。'),
  atan: spec(
    'atan/tan',
    '',
    '畸变',
    '原图中反正切与正切模型对应的参数。保留原软件定义，不作百分比换算。',
  ),
  pullplus: spec(
    '过曝拉回',
    'EV',
    '实拍宽容度',
    '作者展示并评价为能恢复指定细节的过曝幅度。依据画面判断，和标板动态范围分开。',
  ),
  pullminus: spec(
    '欠曝拉回',
    'EV',
    '实拍宽容度',
    '作者展示并评价为可用的欠曝幅度，以负数表示。可用程度受偏色和降噪影响。',
  ),
  autoiso: spec(
    '自动感光度',
    'ISO',
    '曝光',
    '默认模式自动选择的 ISO，取自测试照片元数据。光线、算法和固件均会影响曝光选择。',
    '自动 ISO',
    [1, 1e7],
  ),
  wave: spec(
    '峰值波长',
    'nm',
    '光谱',
    '光谱图下方列出的相对辐射强度峰值所在波长。',
    '峰值波长',
    [100, 2000],
  ),
  extreme: resolution(
    '极限分辨率',
    '以视频在测试图下方列出的极限分辨率为准。一般对应单个测点的高值，和全画面加权均值分开记录。',
  ),
  extremelp: spec(
    '极限分辨率约值',
    'LP/mm',
    '分辨率',
    '作者在柱状图给出的约数。单位为每毫米线对数，保留原图取整。',
  ),
  drhigh: dr('Imatest High', '动态范围图例 High 一栏，沿用软件给出的质量档位。'),
  drmedhigh: dr('Imatest M-H', '动态范围图例 M-H 一栏，沿用软件给出的质量档位。'),
  highlightmin: dr('高光保护下限', '过曝测试中作者报告的高光保护区间下限，属于口述估计。'),
  highlightmax: dr('高光保护上限', '过曝测试中作者报告的高光保护区间上限，属于口述估计。'),
  highlight: dr('高光保护约值', '在过曝测试中作者报告的高光保护约数。和标板总动态范围分列。'),
  attenuation: spec(
    '距离加倍衰减',
    '倍',
    '照度',
    '距离加倍前后的照度之比。横轴照原图写作远处 / 近处，衰减倍数按近处照度除以远处照度理解。',
  ),
  gain: spec('平行光附件增益', '倍', '照度', '平行光附件与同距离标准罩的照度比。保留原图比值。'),
  bounce: lux('反射照度', '光流板反射后的照度。条件记录灯具与板之间的距离，测点距离见行标签。'),
  mtf20res: resolution(
    '加权 MTF20',
    '对比度下降至 20% 时的空间频率。按图中中心、过渡区和边角的权重汇总。',
  ),
  caarea: spec('角落加权色差', '%', '色差', '原图 CA (area %) 指标，采用标板图上的角落加权口径。'),
  afresponse: spec(
    '自动对焦响应时间',
    's',
    '自动对焦',
    '原片给出的对焦响应约数。机身、镜头和设定都会改变结果。',
    '对焦响应',
    [0, 600],
  ),
  afstart: spec(
    '起点时刻',
    's',
    '自动对焦',
    'Imatest 时间曲线上标出的第一个横坐标。它是图中的时刻，不是响应时长。',
  ),
  afend: spec('终点时刻', 's', '自动对焦', 'Imatest 时间曲线上标出的第二个横坐标，和起点配合阅读。'),
  local50: resolution(
    '局部 MTF50',
    '标示测试区域内，在 50% 对比度下的空间频率。会受机内锐化、降噪和采样方式影响。',
  ),
  local50p: resolution('局部 MTF50P', '相对于峰值的 50% 位置，和 MTF50 分列。'),
  sharp: spec(
    '过度锐化',
    '%',
    '分辨率',
    '原图 Imatest Oversharpening 读数，数值越大可能表示锐化越明显。',
  ),
  rise: spec('10%–90% 上升距离', 'px', '边缘响应', '斜边响应从 10% 升至 90% 的像素距离。'),
  over: spec('边缘过冲', '%', '边缘响应', '斜边响应过冲，保留原图百分比。'),
  under: spec('边缘下冲', '%', '边缘响应', '斜边响应下冲，保留原图百分比。'),
  nyquist: mtf('MTF @ Nyquist', '原图在奈奎斯特频率处的对比度传递比。'),
  snr2: dr('SNR = 2', '以信噪比 2 为阈值测得的动态范围。对噪声的要求比 SNR = 1 更严格。'),
  snr1: dr('SNR = 1', '信号与噪声相等时划定的动态范围。受降噪、压缩与测试链路影响。'),
  slope: dr('Slope-based DR', '根据响应曲线斜率判定的动态范围，和信噪比阈值法分开列出。'),
  readout: spec(
    '传感器读出时间',
    'ms',
    '传感器读出',
    '读完整幅所需的时间。画幅、裁切和帧率都会影响读数。',
    '读出时间',
    [0, 2000],
  ),
  mtf50: resolution(
    '加权 MTF50',
    '对比度降至 50% 时的空间频率，按原图的区域权重汇总。包含机身、采样与解码链路的影响。',
  ),
  rescenter: resolution('中心分辨率', '保留原图所列中心区域分辨率，图中未明确 MTF 阈值。'),
  resedge: resolution('边缘分辨率', '保留原图所列边缘分辨率，图中未明确 MTF 阈值。'),
  center: resolution('中心 MTF50', '原片报告的中心区域读数，不能等同于整幅加权平均。'),
  edge: resolution('边缘 MTF50', '按视频中标示的边缘区域记录，不自行折算到中心或整幅。'),
  mtf10: mtf('加权 MTF 10', '原图加权摘要中 10 cycles/mm 的对比度传递比。'),
  mtf30: mtf('加权 MTF 30', '原图加权摘要中 30 cycles/mm 的对比度传递比。'),
  ...Object.fromEntries(
    ['v', 'h'].flatMap((d) =>
      [10, 20, 30, 40, 50, 60, 80].map((f) => [
        d + f,
        mtf(
          'MTF ' + f + ' · ' + d.toUpperCase(),
          f + ' cycles/mm，' + (d === 'v' ? '垂直' : '水平') + '方向，取分布图图例中的加权均值 WtM。',
        ),
      ]),
    ),
  ),
  bare: lux('裸灯照度', '无附加灯罩时测试面接收的光照。比较时请保持测试距离与色温相同。'),
  reflector: lux(
    '标准罩照度',
    '装上指定反光罩后的照度。光束角越窄，中心照度可能越高，不等同于总光通量。',
  ),
  lux: lux('照度', '按视频标注的配件、色温与距离记录测试面上的照度。'),
  ssi: color('SSI', '光谱相似性指数。参照光源不同的读数需分开看。'),
  ra: color('CRI Ra', '一般显色指数，取 R1 到 R8 的平均。饱和红色表现请另看 R9。'),
  ...Object.fromEntries(
    Array.from({ length: 15 }, (_, j) => [
      'r' + (j + 1),
      color(
        'CRI R' + (j + 1),
        '第 ' + (j + 1) + ' 号标准色样的特殊显色指数。' + (j === 8 ? '该色样为饱和红色。' : ''),
      ),
    ]),
  ),
  tm30rf: color('TM-30 Rf', '色彩保真度指数，比较被测光源与参照光源对测试色样的还原。'),
  tm30rg: spec('TM-30 Rg', '', '光色表现', '色域指数，100 对应参照光源的色域面积。'),
  duv: spec('D’uv', '', '光色表现', '色偏指标，按原图的符号与精度保留，零点两侧的方向不同。'),
  cctoffset: spec('色温偏移', 'K', '光色表现', '实测色温相对设定值的有符号偏差。'),
  dimlux: lux('调光照度', '在指定亮度百分比、色温和附件下测得的照度，和扫色温测试分开记录。'),
  cct: spec('实测色温', 'K', '光色表现', '仪器测得的相关色温，与灯具面板的设定值区别记录。'),
  mass: spec(
    '实测重量',
    'kg',
    '重量',
    '依据视频中的称量结果。注意是否带灯弓或其他附件。',
    '重量',
    [0, 2000],
  ),
}
export function formatValue(v: number) {
  return v.toLocaleString('en-US', { maximumFractionDigits: 7, useGrouping: v >= 10000 })
}
