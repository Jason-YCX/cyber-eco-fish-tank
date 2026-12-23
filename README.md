# 生态鱼缸

一个用 Three.js 做的互动淡水鱼缸。在客厅里观察鱼群和昼夜光线，也可以喂鱼、移动水草和石头、调整底床。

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
| 观察鱼缸 | 拖动画面转动视角。用滚轮或双指捏合缩放。 |
| 喂鱼 | 打开右上角的物品抽屉，选「喂食」，再点击水面。 |
| 布置水草和石头 | 在抽屉里旋转查看模型，点「＋」入缸。在对应的布置模式下拖动物品。 |
| 调整底床 | 从细砂、草泥、暖红砂和河砾中选择。进入底砂模式后，在砂面上下拖动塑形。 |
| 查看昼夜 | 开场光线随本地时间变化。在抽屉的「光影」里可指定时刻或快放。 |
| 切换画质 | 在「画质」里选择高、标准、流畅或自动。浏览器会记住选择。 |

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

## 素材来源

第三方素材的署名、许可及加工说明以各目录的记录为准。

[鱼类](assets/fish/SOURCES.md) · [水草](assets/plants/SOURCES.md) · [石材](assets/stone/SOURCES.md) · [底砂](assets/substrate/SOURCES.md) · [客厅材质](assets/living-room-textures/SOURCES.md) · [Three.js 许可](vendor/LICENSE-three.txt)
