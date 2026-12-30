# 生态鱼缸

一个用 Three.js 做的互动淡水鱼缸。在客厅里观察鱼群和昼夜光线，也可以喂鱼、移动水草和石头、调整底床。

原创代码采用 [MIT 许可](LICENSE)。**默认鱼缸含不可商用的 Tripo 黄虎石模型**，商用前请先阅读[素材授权说明](#开源协议与素材授权)。

![加载页的水下特写，含黄虎石、草毯和宝莲灯](assets/aquarium-loading.jpg)

*上图是用 ImageGen 制作的加载页素材。*

## 本地运行

克隆仓库后，用支持 WebGL 2 的浏览器打开 `index.html`。Three.js、模型和贴图都随项目提供，可以离线打开。

```sh
git clone https://github.com/Jason-YCX/cyber-eco-fish-tank.git
cd cyber-eco-fish-tank
```

也可以在仓库目录启动本地服务器，再访问 [http://127.0.0.1:8000](http://127.0.0.1:8000)。

```sh
python3 -m http.server 8000 --bind 127.0.0.1
```

## 怎么玩

| 操作 | 用法 |
| --- | --- |
| 观察鱼缸 | 默认从正面看鱼缸，画面居中铺满屏幕。拖动转动视角，用滚轮或双指捏合缩放。 |
| 喂鱼 | 打开右上角的物品抽屉，选「喂食」，再点击水面。 |
| 布置水草和石头 | 在抽屉里旋转查看模型，点「＋」入缸。在对应的布置模式下拖动物品。 |
| 调整底床 | 从细砂、草泥、暖红砂和河砾中选择。进入底砂模式后，在砂面上下拖动塑形。 |
| 查看昼夜 | 开场固定在夜间 21:00。在抽屉的「光影」里可指定时刻、快放，或点「本地时间」跟随设备时钟。 |
| 切换画质 | 在「画质」里选择高、标准、流畅或自动。浏览器会记住选择。 |
| 投屏到电视 | 打开右上角物品抽屉，点关闭键左侧的投屏图标。若有「选择屏幕」，可尝试选择同一 Wi-Fi 下支持网页展示的设备。 |

要让电视独立运行，可在电视浏览器打开面板里的网址（网站首页加 `?tv=1`），并收藏它。电视需支持 WebGL 2。电视版默认隐藏控件，轻点画面或按确认键恢复。它加载默认鱼缸，不同步本机操作。通过「选择屏幕」建立的会话可能依赖发起设备，能接收视频投屏的电视也不一定能接收网页。

默认鱼缸有 14 条宝莲灯，以及各 6 条孔雀鱼、熊猫鼠鱼和小精灵鱼。矮珍珠为主的草毯中穿插挖耳草，前方留有裸砂。气石的气泡会随上升微微膨胀、变形，在水面消散。

## 一分钟添加素材

用 HTTP 服务打开项目即可使用完整抽屉。双击 `index.html` 时自动使用内置清单、内联客厅和鱼纹理。外部 GLB 素材只在 HTTP 模式显示。首次加工素材先用 Node.js 24 在仓库根目录运行 `npm ci`，平时玩鱼缸无需安装依赖。

准备 Y 轴向上的静态三角网格，支持 `.glb` 和带本地贴图的 `.gltf`。在下面命令中换成自己的文件路径、英文标识和中文名称。每条命令完成后刷新页面即可预览和添加。

```sh
node tools/pack_asset.mjs assets/stone/tripo/ohko-h25.glb --kind stone --id ohko-compact --label "黄虎石 · 小景" --size 0.105
node tools/pack_asset.mjs leaf.gltf --kind plant --id green-leaf --label 绿叶草 --height 0.18
node tools/pack_asset.mjs fish.glb --kind fish --id amber --label 琥珀鱼 --length 0.055 --height 0.018 --speed 0.06 --layer mid --swimAxis z --tailFlexStart 0.35
```

尺寸单位是米，速度单位是米/秒。石头用最长边，水草用株高。鱼头朝向用 `x`、`y`、`z` 或 `--swimAxis=-z` 等负方向，游层可选 `top`、`mid`、`bottom`。尾部起点是从头到尾的长度比例。可加 `--thumb 路径.png` 生成静态 WebP 封面，拖动卡片时才载入 3D 模型。

脚本焊接顶点，按石头 3000 面、水草 800 面、鱼 1500 面限制减面，归一尺寸并把底面中心移到原点。Meshopt 和 KTX2 压缩结果保存在 `assets/catalog/<类型>/<id>/`，自动更新 [素材清单](assets/catalog/catalog.json)。相同类型和 id 会更新已有扩展。给石头或水草设置 `"start": [0.1, -0.05]` 可指定优先落点。原始文件请另行保留。

添加底砂配色时，在清单的 `substrate` 数组里追加一项。把 `base` 换成 `original`、`soil`、`redSand` 或 `gravel`，沿用对应纹理、颗粒和塑形参数，再改 `tint`。

```json
{ "id": "warm-soil", "label": "暖色草泥", "source": "builtin", "base": "soil", "tint": "#fddda5" }
```

手工修改内置清单后运行 `node tools/pack_asset.mjs --sync` 更新离线副本。重建客厅用 `node tools/pack_asset.mjs --room`，重建宝莲灯纹理用 `node tools/bake_cardinal_skin.mjs`，重建解码器用 `npm run build:loaders`。

## 性能复测

打开 [高档基准](http://127.0.0.1:8000/index.html?preview=ecosystem&perf=1&quality=high&drs=0) 固定上午 11 点并关闭动态分辨率。把 `quality` 改成 `medium` 或 `low` 即可比较。面板的 Draw Calls 统计主画面，Frame 统计整帧。脚本可读取 `window.__aquariumPerf`。详见[里程碑记录](PLAN-A-RESULTS.md)。

## 项目结构

- `index.html`、`main.js`、`styles.css` 负责入口、加载页与交互。
- `scene.js`、`aquarium-*.js` 负责默认布景、灯光、玻璃、水面和气泡。
- `fish-*.js`、`plant-model.js`、`stone-model.js` 和 `sand-physics.js` 负责生物模型、摆动、碰撞与底砂塑形。
- `assets/` 保存运行素材及其来源，`tools/` 保存建模和素材校验脚本。

安装 Node.js 后，可在仓库根目录运行 `node tools/check_tiger_leaf.cjs`，复核三种虎纹苦草网格的叶缘配准。

### 首屏与 Pages 更新

首屏使用原始石头网格和小贴图。进入鱼缸后，逐张替换为原始贴图并加载客厅。GitHub Pages 上的 Service Worker 按文件内容版本缓存资源，浏览器禁用缓存时仍可直接加载。

修改脚本、样式、素材清单或石头素材后，发布前运行 `npm run build:startup`，将更新的 `index.html` 和 `assets/stone/first-view.js` 随源码一起提交。运行 `npm run build:startup -- --check` 可检查是否遗漏更新。

## 素材来源

第三方素材的署名、许可及加工说明以各目录的记录为准。

[鱼类](assets/fish/SOURCES.md) · [水草](assets/plants/SOURCES.md) · [石材](assets/stone/SOURCES.md) · [底砂](assets/substrate/SOURCES.md) · [客厅材质](assets/living-room-textures/SOURCES.md) · [Three.js 许可](vendor/LICENSE-three.txt)

## 开源协议与素材授权

**原创代码**采用 [MIT 许可](LICENSE)，允许使用、修改、分发和商用。分发代码副本或其中的重要部分时，请保留版权声明和许可声明。

**模型、贴图、照片、插画及其衍生素材**不在本项目的 MIT 授权范围内，包括打包进 JavaScript 的素材数据。各项素材的许可、署名及加工记录见[素材来源](#素材来源)。未明确授权的素材，请先取得许可再使用。

**第三方依赖**遵循各自的许可。随项目分发的依赖及其许可文件见 [vendor/](vendor/)。

### Tripo 黄虎石不可商用

[黄虎石原始模型](assets/stone/tripo/ohko-h25.glb)由 Tripo Studio H2.5 免费版生成。根据 [Tripo 免费版授权说明](https://www.tripo3d.ai/help/billing/free-plan-features-and-trial-information)，免费版生成的模型不可商用。该限制涉及原始模型及以下三个版本。

| 素材名称 | 清单 ID | 在项目中的用途 |
| --- | --- | --- |
| Tripo 黄虎石 · 初版 | `tripoOhko` | 原始模型的运行版 |
| Tripo 黄虎石 · 风化 | `tripoOhkoWeathered` | 默认鱼缸使用的风化版 |
| 黄虎石 · 小景 | `ohko-compact` | 上方打包示例生成的精简版 |

**商用前请移除或替换上述模型及其衍生资源，或另行取得覆盖这些模型的商业授权。** 请同时检查默认场景、物品抽屉和发布包中的内联数据。清单中另有一款名为“黄虎石”的模型（`dragon`），其来源和使用条件见[石材记录](assets/stone/SOURCES.md)。
