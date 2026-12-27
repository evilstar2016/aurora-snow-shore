# 极光雪岸 Aurora Snow Shore

一个可以在浏览器里闲逛的 3D 世界：雪夜极光、暖灯木屋、海底玻璃套间、潜艇，还有一头能游进去的鲸鱼。
Three.js + JavaScript + Web Audio。主角和动物是 3D 模型，其余场景、纹样、电视短片和声音由代码生成。

**在线试玩：** https://evilstar2016.github.io/aurora-snow-shore/

需要桌面浏览器、键盘、鼠标和 WebGL2。暂不支持触屏操作。

## 运行

要求 Node.js ≥ 20.19。依赖版本锁定在 `package-lock.json`。

```bash
npm ci
npm run dev       # 开发服务器 http://localhost:5180
npm run build     # 静态产物输出到 dist/
npm run preview   # 预览产物 http://localhost:4180
```

`dev` 和 `preview` 默认监听 `0.0.0.0`。`dist/` 使用相对路径，可以直接放到任意静态服务器的任意子目录。

## 按键

| 按键 | 作用 |
|---|---|
| W A S D / 方向键 | 移动（上下 = 前进、后退） |
| 鼠标拖动 | 转头、环顾 |
| Shift / Space / C | 奔跑 / 跳跃 / 蹲下 |
| T | 互动：开门、坐、躺、开灯、做饭、钓鱼、摸猫、登艇…… |
| F | 朝镜头方向扔雪球（户外步行时） |
| X | 退出坐卧、钓鱼、潜艇或界面 |
| V | 自动跟随 / 第一人称 / 背后 / 正面自拍（潜艇内：外部 / 驾驶座） |
| G | 起飞 / 减速降落 |
| Q / E | 下降 / 上升（游泳、飞行、潜艇） |
| L | 潜艇探照灯 |
| N | 切换导航目标 |
| P / K / [ ] | 电视：暂停、换集、音量 |
| M / H | 静音 / 按键帮助 |

## 任务与收集

- 左上角显示当前任务，共 10 个，从壁炉取暖一直到集齐碎片。提前做完的任务同样算数。导航默认指向当前任务。
- 12 枚极光碎片散落在雪地、松林、屋顶上空、海里、玻璃套间和鲸鱼肚子里，靠近即可拾取，室外的有光柱指引。集齐后夜空进入极光祭。
- 雪地上有 7 个雪人，用雪球打散，过一会儿会重新堆起来。

## 游玩路线

1. 出生在木屋门外，走到门口按 **T** 开门。屋里有客厅、餐厅、厨房、主卧、客房、卫生间、娱乐室；客厅楼梯通往阁楼。
2. 海边木栈台（小地图“钓点”）按 **T** 抛竿，咬钩后再按 **T**。可食鱼进厨房库存。
3. 厨房选菜 → 端起 → 放到餐桌 → 坐下按 **T** 吃。
4. 娱乐室西北墙角有暗门，沿玻璃通道走到海底套间。
5. 套间客厅西北角掀开地板暗板，爬梯子到潜艇舱。登艇后按住 **Q** 从底部舱门驶出，返航时从舱底下方对准月池按 **E** 上浮。
6. 游泳时碰到深水里的鲸鱼会进入它的肚子；游回嘴边按 **T** 离开。

右上角“快速前往”可以直接传送到这些地点。

生存规则：10 格生命、10 格饥饿。户外雪地、游泳、飞行每累计 10 分钟饥饿 +1；吃一餐 -1。满格后停住 10 秒并扣 1 点生命。刷新页面全部重置。

## 测试

```bash
npm test                      # 逻辑测试（Node，无需浏览器）
npm run build && npm run test:e2e   # 真实浏览器验收（操作、载入失败、离线缓存），需要本机装有 Chrome
npm run test:perf                   # 性能门槛：冷启动、点击响应、各场景每帧耗时、有无临时编译着色器
node tests/e2e/compare.mjs <旧dist> <新dist>   # 两个构建的画面与每帧耗时对比，改渲染代码前后各构建一次
node tests/e2e/smoke.mjs <url>      # 对已部署地址做冒烟检查
node tests/e2e/perf.mjs             # 各场景帧率与绘制开销
```

浏览器不在默认位置时用 `CHROME_PATH=/path/to/chrome`。

页面地址加 `?dev` 会开启 `window.__aurora`（可控时钟、出生点），只供测试使用；`?dev&spawn=suite` 可指定出生点。

## 结构

```
src/core/    规则与状态，不依赖 DOM 和 Three.js
  layout.js        世界坐标的唯一来源（碰撞、渲染、地图、导航共用）
  game.js          移动、姿势、场景状态
  interaction*.js  所有可互动对象与 T 键仲裁
  adventure.js     任务链、极光碎片、雪球与雪人
  survival / navigation / ocean / cat / sub / whale-space / camera …
src/view/    Three.js 渲染：环境、木屋、玻璃套间、角色、动物、鲸腹
  character.js     主角：骨骼姿势、步态、头发衣摆弹簧、眨眼、换色、化妆
  creatures.js     动物模型：海洋生物实例化与着色器游动、橘猫骨骼姿势
  gaits.js         走 / 跑 / 游的步态曲线
  environment.js / effects.js  天空、雪地、海、松林、远山 / 碎片、雪球、粒子
  warm.js          预热：进入之前并行编译全部着色器、分批上传贴图
  post.js          后处理：场景缓冲 → 泛光 → 色调映射，各画质档共用
  lighting.js      改写 three.js 的光照片段，点光照不到的像素不计算
src/sw.js    离线缓存，构建时填入文件清单
public/models/hero.glb  主角模型（约 3 MB，10 万面）
public/models/sea.glb   海洋生物模型（9 种，约 0.9 MB）
public/models/cat.glb   橘猫模型（绑骨，约 0.3 MB）
src/audio/   Web Audio 合成与混音规则
src/ui/      HUD、面板、小地图
```

动态点光源固定 7 盏（按距离分配），飘雪、脚印、水花、粒子、动物数量都有固定上限。帧率持续低于 40 时会自动关闭泛光，再降低分辨率。

新增材质或动态物体时，要让它在预热阶段就出现在场景里（隐藏也可以），否则第一次显示会卡一下。`npm run test:e2e` 的“全程没有临时编译着色器”会查出遗漏。

正式构建会启用离线缓存：模型和脚本的地址带内容哈希，内容不变就不重新下载；页面本身先走网络，所以发布新版后刷新就能看到。要停用时，只删注册代码不够：还要把 `sw.js` 换成一行 `self.registration.unregister()` 发布一次，老访客的浏览器才会卸掉它。

## 素材与许可

- 除 `public/models` 里的模型和贴图外，场景、纹理、电视短片、音效均为本项目原创的程序化内容，没有使用外部图片或音频文件。
- **主角模型 `public/models/hero.glb` 不在 MIT 许可范围内。** 它由 Tripo Studio 生成，步态曲线也取自 Tripo 的动作。形象是《鬼灭之刃》的祢豆子，版权归原权利人所有，仅供个人体验；公开发布或分发前，请换成你有权使用的角色。
- **其余模型 `public/models/sea.glb`、`cat.glb`、`home.glb`、`props.glb` 不在 MIT 许可范围内。** 它们改自 Sketchfab 上的公开模型（CC BY 4.0，公开发布或分发时必须保留署名）和 Poly Haven 的素材（CC0），作者与链接见 [`public/models/CREDITS.md`](public/models/CREDITS.md)。
- 第三方库：[three.js](https://github.com/mrdoob/three.js) 0.187.0（MIT）。构建与测试工具：[Vite](https://github.com/vitejs/vite)（MIT）、[playwright-core](https://github.com/microsoft/playwright)（Apache-2.0）。
- 其余内容以 MIT 许可发布，见 `LICENSE`。

### 换成自己的电视短片

编辑 `src/view/shows.js`，把某一集改成 `{ title: '名称', video: 'media/your.mp4' }`，视频放进 `public/media/`。请只使用你有权使用的素材。
