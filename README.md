<div align="center">

![Star Sea Hero Preview](assets/star-sea-hero-preview.png)

# Star Sea Hero · 星辰大海

**仰望浩瀚星穹，俯瞰平静如镜的海面倒影**

用 AI 在浏览器里复刻一片会动的星空 · WebGL 3D 实时渲染

[![MIT License](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Next.js 15](https://img.shields.io/badge/Next.js-15.5-black.svg?logo=next.js)](https://nextjs.org/)
[![Three.js](https://img.shields.io/badge/Three.js-0.186-000000.svg?logo=three.js)](https://threejs.org/)
[![React 19](https://img.shields.io/badge/React-19.2-61dafb.svg?logo=react)](https://react.dev/)
[![TypeScript 5](https://img.shields.io/badge/TypeScript-5.0-3178c6.svg?logo=typescript)](https://www.typescriptlang.org/)
[![Unit Tests](https://img.shields.io/badge/Vitest-31%20passed-brightgreen.svg)](#-测试)

在线体验：[galaxy.zxcorner.cn](https://galaxy.zxcorner.cn/) ｜ [star-sea-hero.pages.dev](https://star-sea-hero.pages.dev/)

</div>

---

> [!WARNING]
> **先读这一段：这是一个「看效果」的项目，不是天文科普工具。**
>
> - 本项目的初衷，是测试**用 AI 复刻星空画面**能做到什么程度；制作过程中也要求 AI 尽量往准确的方向做。
> - 但作者目前**没有足够的专业知识与时间**，无法对本项目做全面、专业的校验。
> - 画面里**有不少星空效果并不是真实的**，最典型的是恒星的**闪烁**。
> - 所以结论是：**这个项目的星空并不完全准确。**
> - 开源只有一个目的：**作为「AI 生成效果」供学习与交流**。
> - **不可用于任何事实性科普内容**：不要拿它讲天文，不要把画面当作真实星空的证据、参考或对照。
> - 请只把它当成**一个「看效果」的东西**。
>
> **English summary**
>
> This project exists to test how well an AI can recreate a starry-sky scene in the browser. Accuracy was requested during production, but the author has neither the astronomy expertise nor the time to verify the result, and several effects — twinkling in particular — are not physically real. **The sky shown here is not accurate.** It is open-sourced solely for learning and discussion about AI-generated visuals, must **not** be used for factual or educational astronomy content, and should be treated as a **visual demo, nothing more**.

---

## 📌 项目的定位

| | |
| --- | --- |
| ✅ **它是什么** | 一次「让 AI 把静态星空复刻成可交互的实时 3D 画面」的实验：真实星表 + 天球坐标换算 + WebGL 天球与海面着色器 + 可交互的时间、纬度、海况控制。 |
| ❌ **它不是什么** | 不是天文模拟器，不是星图 / 星历工具，不是任何意义上的「真实星空还原」，也不能当作科普素材。 |

一句话：**看的是 AI 做出来的效果，不是星空本身。**

## ⚠️ 已知偏差：哪些地方「不是真的」

下面逐条列出实现方式与真实天文之间的差距。看懂这张表，就知道这个画面该怎么看。

| 画面元素 | 代码里实际怎么做的 | 和真实星空的差别 |
| --- | --- | --- |
| ✨ 恒星闪烁 | 正弦 / 余弦函数驱动，频率与相位随机、越靠近地平线越快 | 真实闪烁来自大气湍流，随气团、视宁度、气压变化，不会规律起伏 |
| 🌌 背景星点 | 程序随机生成：约一半沿一条「人造银道带」撒点，其余均匀分布，颜色取自 6 色调色板 | 真实暗星有真实的数量分布、颜色分布与银道聚集关系，这里是凑出来的 |
| 🌌 银河 | 一张等距柱状投影的全天穹全景贴图（Stellarium 全天图），按赤经赤纬采样后叠加艺术化调色 | 是「一张真实照片贴在天上」，不是物理模拟的银河，没有真实的消光与结构演化 |
| 🔭 深空天体（仙女座 M31、麦哲伦云等） | 只作为那张全景贴图里的像素存在，没有单独建模、单独定位 | 位置与细节取决于贴图本身，未经校验；换一版贴图就会看到不同的结果 |
| ⭐ 亮度与颜色 | 用星表里的视星等近似映射点的大小与亮度，颜色取自预设色值 | 没有做真实的星等—亮度标度、色指数—色温换算，也没有真实的大气消光变暗 |
| 🧭 恒星位置 | J2000 静态坐标 + `astronomy-engine` 地平换算（含大气折射），**未做**岁差、章动、光行差修正 | 时间拉长后存在约 0.1° 量级的系统性偏差，肉眼几乎不可见，但确实存在 |
| 🌫️ 地平线大气消光 | 用 `smoothstep` 做的渐变渐暗 | 不是按消光系数与气团量算出来的，只是「看起来对」的渐变 |
| 🌊 海面 | Gerstner 重力波（波数、角频率预计算）+ 艺术化反射扰动 | 波长等常数是按观感挑的，不是实测海况；没有真实的水体 BRDF 与次表面散射 |
| ☁️ 云与雾 | `fbm` 噪声做域扭曲，纯程序化装饰 | 与真实云层无关 |
| 🗓️ 星座最佳观测季 / 纬度 | 手工维护的查表数据 | 不是实时计算出来的，个别取值未必经得起推敲 |
| ⏱️ 时间流转 | 1x = 每秒推进 1 分钟天空时间（相当于现实 60 倍），可选 1 / 2 / 5 / 10 / 30 / 60 倍 | 不是按真实恒星日速率逐秒播放，是加速演示 |

> 相对可信的部分：**亮星的方位**（J2000 坐标 + 观测者经纬度 + 恒星时换算）、**星座连线**（取自 Stellarium 标准连线）、**银河带的大致走向**。这些「看起来像」是有的，但同样没有经过专业校验。

## ✨ 画面里做了什么

### 1. 天球与银河

- **赤道坐标 → 地平坐标**：以 J2000 赤道坐标系为基准，按观测者的经纬度与时刻把星点摆到天球上。
- **全天穹银河**：1K / 2K / 4K / 8K 四档等距柱状投影全景贴图，按赤经赤纬采样并叠加一层艺术化调色。
- **渐进式加载**：先 1K 快速点亮银河，再按网络与设备能力逐级升到 2K / 4K / 8K，慢网络也不会卡在白屏；也可手动锁定档位。

### 2. 星点与星座

- **272 颗亮星**：取自 HYG 星表 v4.1（Hipparcos J2000.0），含视星等与颜色标注。
- **21 个星座天区**：黄道十二宫，加上大熊、猎户、大犬、天鹅、天琴、天鹰、仙后、南十字、小熊。
- **天区特写**：选中星座后镜头平滑推近并高亮连线。
- **地平遮挡**：落到海平面以下的星点与连线会被裁掉。

### 3. 海面

- **微波粼粼**：预计算波常量的多段 Gerstner 波叠加，波峰尖、波谷缓。
- **水平如镜**：水面压平，银河与亮星完整倒映。

### 4. 水天相接与雾气

- 海天交界用双曲渐变 + 法线微扰过渡，去掉生硬的黑色切线。
- 地平线附近有可调的夜雾与薄云（`fbm` 噪声），默认关闭，保证银河完整可见。

### 5. 交互与取景

- **沉浸模式**：单击画面进入纯净模式、隐藏全部 UI；再单击画面即可恢复。
- **一键寻星**：选择星座后自动切到预设的最佳观测季节与纬度，并把目标摆在视野正中。

### 6. 时间与地理

- **时间流转**：可暂停 / 播放，倍速 1 / 2 / 5 / 10 / 30 / 60（1x = 每秒推进 1 分钟天空时间）。
- **观测地**：8 个时区 / 经度预设（UTC-8 ~ UTC+12）+ 4 个纬度带（60°N / 35°N / 0° / 35°S）。

## 🎮 交互控制说明

| 功能栏目 | 快捷操作 | 效果说明 |
| :--- | :--- | :--- |
| **视角漫游** | 鼠标左键拖拽 / 触摸滑动 | 360° 自由旋转环顾天球与海面，带惯性阻尼 |
| **星宿天区** | 下拉菜单选择 | 跳转并特写该天区，同时切到预设的观测季节与纬度 |
| **重置全天视角** | 「全天视角」按钮 | 退出天区特写，回到默认视野 |
| **时区 / 经度** | 下拉菜单选择 | 8 个时区预设（UTC-8 ~ UTC+12） |
| **纬度带** | 下拉菜单选择 | 60°N / 35°N / 0° / 35°S 四档 |
| **观测时间** | 日历 + 时分选择器 | 可设任意时刻，面板同步显示恒星时 |
| **流转倍速** | 下拉菜单 1x ~ 60x | 1x = 每秒推进 1 分钟天空时间 |
| **播放 / 暂停** | 播放按钮 | 开关自动时间流转 |
| **海面波况** | 微波 / 平静 切换按钮 | Gerstner 涌浪与镜面倒影之间切换 |
| **夜云与薄雾** | 「云雾」按钮 + 滑杆 | 调节薄雾密度与所在高度 |
| **银河清晰度** | 清晰度按钮 | 手动锁定 1K / 2K / 4K / 8K，或恢复自动 |
| **隐藏标题** | 眼睛图标按钮 | 隐藏 / 显示画面居中的主标题 |
| **沉浸模式** | 单击画面 | 隐藏全部 UI；再次单击画面恢复 |

## ⚙️ 技术实现

### 数据来源

| 用途 | 来源 |
| --- | --- |
| 亮星（272 颗） | HYG 星表 v4.1，Hipparcos J2000.0 坐标 / 视星等 |
| 星座连线（21 个天区） | Stellarium 标准连线数据 |
| 银河全景贴图 | Stellarium 全天穹全景图（1K / 2K / 4K / 8K 等距柱状投影） |
| 地平换算 | `astronomy-engine` 的 `Horizon()`（含大气折射修正） |

### 渲染管线

- **天球**：着色器把视线方向反投影到赤道坐标，采样银河贴图，再叠加大气渐变与程序化夜雾。
- **星点**：单次绘制全部星点，视星等映射点大小，亮星带十字光芒；落到海平面以下的顶点直接丢出裁剪空间。
- **海面**：Gerstner 波法线扰动屏幕空间反射 UV，平静模式切换为镜面。
- **性能**：矩阵 / 向量复用、零逐帧分配；按设备分三档画质（starLimit 2400 / 1400 / 600，DPR 上限 1.5 / 1.5 / 1.0，目标 60 / 50 / 30 FPS）。
- **加载**：银河贴图按 1K → 2K → 4K → 8K 逐级替换，配合字节量估算与实测网速，避免大图一次性阻塞首屏。

## 🚀 本地运行与开发

### 环境要求

- Node.js ≥ 18.18.0
- npm / pnpm / yarn

### 快速开始

1. **克隆仓库**

   ```bash
   git clone https://github.com/chenzhaoxuan0/star-sea-hero.git
   cd star-sea-hero
   ```

2. **安装依赖**

   ```bash
   npm install
   ```

3. **启动开发服务器**

   ```bash
   npm run dev
   ```

   浏览器打开 [http://localhost:4010](http://localhost:4010) 即可实时体验。

4. **生产构建**

   ```bash
   npm run build
   ```

   产物输出至 `.next` / 静态单页，可部署至 Cloudflare Pages、Vercel、GitHub Pages 或任意静态 CDN。

5. **部署提示**

   仓库已连接 Cloudflare Pages 的 Git 集成，**push 到 `main` 即自动构建上线**，无需手动上传产物。

> 注意：`next build` 与 `next dev` 共用同一个 `.next` 目录，dev server 运行中执行 build 会导致 dev 报 `MODULE_NOT_FOUND`，构建后请重启 dev server。

## 🧪 测试

```bash
npm run test        # Vitest 单元测试（31 项）
npm run test:e2e    # Playwright 端到端测试（11 项）
```

单元测试覆盖坐标换算、星座高度角、地平遮挡、银河贴图分级加载与画质分档；端到端测试覆盖响应式布局、时间流转跳转与沉浸模式交互。

## 📂 项目结构

```
star-sea-hero/
├── assets/                       # 视觉展示图与媒体资源
│   └── star-sea-hero-preview.png # 顶部实际运行全景效果截图
├── public/
│   └── textures/                 # 1K / 2K / 4K / 8K 银河天球贴图
├── src/
│   ├── app/                      # Next.js 15 App Router 页面骨架与全局样式
│   ├── components/               # 画布、控制 Dock、沉浸引导、时间选择器等核心组件
│   ├── data/                     # HYG 亮星星表、21 个星座中西数据、观测地预设
│   ├── lib/
│   │   ├── astronomy/            # 赤道→地平坐标、恒星时、寻星算法
│   │   └── rendering/            # Three.js 场景构建、银河贴图分级、海面与天幕着色器
│   └── types/                    # 天文与渲染 TypeScript 类型定义
├── tests/                        # Vitest 单元测试 & Playwright E2E 测试
├── LICENSE                       # MIT 开源协议
└── README.md                     # 项目说明与免责声明
```

## 📄 开源协议

本项目采用 [MIT License](LICENSE) 协议开源。欢迎自由学习、分享、衍生。

再次提醒：源码与画面仅供 **AI 生成效果的学习与交流**，**不可用于任何事实性科普内容**；画面中的星空并非完全准确，请勿当作真实星空的参考资料。
