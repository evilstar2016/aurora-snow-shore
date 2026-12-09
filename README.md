# 极光雪岸 Aurora Snow Shore

一个可以在浏览器里闲逛的 3D 世界：雪夜极光、暖灯木屋、海底玻璃套间、潜艇，还有一头能游进去的鲸鱼。
Three.js + JavaScript + Web Audio，造型、纹样、电视短片和声音全部由代码生成。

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
| X | 退出坐卧、钓鱼、潜艇或界面 |
| V | 自动跟随 / 第一人称 / 背后 / 正面自拍（潜艇内：外部 / 驾驶座） |
| G | 起飞 / 减速降落 |
| Q / E | 下降 / 上升（游泳、飞行、潜艇） |
| L | 潜艇探照灯 |
| N | 切换导航目标 |
| P / K / [ ] | 电视：暂停、换集、音量 |
| M / H | 静音 / 按键帮助 |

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
npm run build && npm run test:e2e   # 真实浏览器验收，需要本机装有 Chrome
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
  survival / navigation / ocean / cat / sub / whale-space / camera …
src/view/    Three.js 渲染：环境、木屋、玻璃套间、角色、动物、鲸腹
src/audio/   Web Audio 合成与混音规则
src/ui/      HUD、面板、小地图
```

动态点光源固定 7 盏（按距离分配），飘雪、脚印、水花、动物数量都有固定上限。

## 素材与许可

- 角色、场景、纹理、电视短片、音效均为本项目原创的程序化内容，没有使用外部模型、图片或音频文件。
- 第三方库：[three.js](https://github.com/mrdoob/three.js) 0.187.0（MIT）。构建与测试工具：[Vite](https://github.com/vitejs/vite)（MIT）、[playwright-core](https://github.com/microsoft/playwright)（Apache-2.0）。
- 本项目以 MIT 许可发布，见 `LICENSE`。

### 换成自己的电视短片

编辑 `src/view/shows.js`，把某一集改成 `{ title: '名称', video: 'media/your.mp4' }`，视频放进 `public/media/`。请只使用你有权使用的素材。
