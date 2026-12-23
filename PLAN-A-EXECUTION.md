# 生态鱼缸 · 方案 A 详细执行方案（供 Codex 执行）

> **目标**：在不降低（并力求提升）现有生态鱼缸逼真感的前提下，大幅降低低配设备（核显、旧笔记本、中低端手机）的 GPU/CPU/内存开销，使主流及低配设备稳定流畅运行；同时将素材体系重构为数据驱动、易扩展的标准化管线。
>
> **执行原则**：按里程碑（M0 → M4）顺序推进，**每个里程碑完成后必须自测验收并保证功能/视觉无回归，再进入下一阶段**。

---

## 0. 全局约束与红线（执行时必须严格遵守）

1. **严守仓库素材保留规则（`AGENTS.md`）**：
   - 同一组素材更新后，确认新版可用，且 Demo 和生成脚本已经引用新版，再删除已被替换、没有引用的旧版。
   - 保留当前在用的模型、可编辑源文件（如 `.blend`）、运行所需的导出文件、源贴图和仍有用的最新设计参考图。清理范围限于本项目。
2. **保留全部既有交互功能**：
   - 观察旋转/缩放、喂食、水草/石头拖拽摆放与碰撞检测、底砂切换与实时塑形、昼夜时间滑块与快放、物品抽屉预览。
   - URL 预览参数兼容：`?preview=ecosystem`、`?preview=caustics`、`?substrate=original|soil|redSand|gravel`。
3. **离线与本地服务双兼容**：
   - 现有 `index.html` 支持本地 HTTP 服务（`python3 -m http.server 8000`）和 `file://` 直接打开。
   - M0–M3 阶段必须保持 `file://` 与 HTTP 均可直接运行；M4 引入 `GLB/KTX2/manifest.json` 异步加载时，在 HTTP 下按需 `fetch`，若检测到 `file://` 协议则优雅回退到内联/兼容模式或给出明确提示（不可直接白屏报错）。
4. **避免视觉回归的关键坑点**：
   - **不可在 `refractionTarget` Pass 中隐藏客厅 `livingRoom`**：因为鱼缸背面玻璃是透明的，隐藏客厅会导致透过鱼缸看到的背景变成空白。降开销应通过**降分辨率 + 关 MSAA + 简化 Pass** 实现。
   - **保持线性色彩空间与现有 `NoToneMapping` 管线一致**：除非在 M2 显式统一调整并校验所有材质，否则不要随意更改 `renderer.toneMapping`，避免玻璃/水面对 `refractionTarget` 采样出现色差或过曝。
5. **现有校验脚本不可破坏**：
   - 每次涉及水草/模型变更后，运行 `node tools/check_tiger_leaf.cjs` 确保通过。

---

## 里程碑 M0：建立性能基准与画质分档基础设施（先量化，再优化）

### 目标
建立可复现的性能监控面板与设备画质分级模块，量化记录优化前的 FPS、Draw Calls、Triangles、像素尺寸与帧耗时。

### 涉及文件
- **新建**：`quality-config.js`
- **修改**：`index.html`、`scene.js`、`main.js`

### 具体实施步骤

1. **新建 `quality-config.js`**，挂载 `window.createAquariumQuality()`：
   - 定义三档画质配置 `QUALITY_PRESETS`：
     - `high`：
       - `maxPixelRatio`: desktop `2.0`, mobile `1.75`
       - `refractionEnabled`: `true`
       - `refractionScale`: `0.5`（宽/高各 0.5×，像素数为 1/4）
       - `refractionSamples`: `0`（关闭离屏 MSAA）
       - `waterReflectionMode`: `'ibl'`（M1 起用 IBL 替代镜像相机 Pass；保留 `'planar'` 仅作调试对照）
       - `shadowMapSize`: `1024`
       - `shadowsEnabled`: `true`
       - `causticsMode`: `'lut'`
       - `looseGrainsScale`: `1.0`
       - `roomGrainEnabled`: `true`
     - `medium`（默认推荐档位，适合核显/主流手机）：
       - `maxPixelRatio`: `1.5`
       - `refractionEnabled`: `true`
       - `refractionScale`: `0.5`
       - `refractionSamples`: `0`
       - `waterReflectionMode`: `'ibl'`
       - `shadowMapSize`: `512`
       - `shadowsEnabled`: `true`
       - `causticsMode`: `'lut'`
       - `looseGrainsScale`: `0.45`
       - `roomGrainEnabled`: `true`
     - `low`（老旧核显/低端安卓机）：
       - `maxPixelRatio`: `1.0`
       - `refractionEnabled`: `false`（跳过 `refractionTarget` 离屏渲染，前玻璃走轻量菲涅尔透明模式）
       - `refractionScale`: `0`
       - `refractionSamples`: `0`
       - `waterReflectionMode`: `'ibl'`
       - `shadowMapSize`: `0`
       - `shadowsEnabled`: `false`
       - `causticsMode`: `'lut'`
       - `looseGrainsScale`: `0`（隐藏松散 3D 沙粒实例化网格）
       - `roomGrainEnabled`: `false`
   - **自动设备检测**：
     - 读取 URL 参数 `?quality=high|medium|low` 或 `localStorage.getItem('aquarium_quality')` 优先覆盖。
     - 否则根据 `isMobile`、`navigator.hardwareConcurrency`、`navigator.deviceMemory` 及 WebGL `RENDERER` 字符串（如 Intel UHD / SwiftShader / Apple GPU / Adreno / Mali）启发式选择初始档位。
   - **动态分辨率缩放（DRS）控制器**：
     - 提供 `updateFrameTime(frameMs)`，维护 45 帧滑动窗口：
       - 若平均帧耗时 > `22ms`（< 45fps），将 `drsScale` 每次下调 `0.1`（最低 `0.65`），触发 `onScaleChange`。
       - 若平均帧耗时 < `13ms` 且持续 120 帧，可缓慢上调 `0.05`（最高 `1.0`）。
       - 支持 `?drs=0` 关闭 DRS（便于基准测试对比）。
2. **新增性能监控 HUD（仅 `?perf=1` 时显示）**：
   - 在 `main.js` 中，当 URL 包含 `?perf=1` 时在左上角叠加极简半透明浮层，每秒更新 2 次：
     - `FPS`、`Avg ms`、`Draw Calls` (`renderer.info.render.calls`)、`Triangles` (`renderer.info.render.triangles`)、`DPR / Buffer Size`、`Tier (high/medium/low)`、`DRS`。
   - 同步在 `window.__aquariumPerf` 暴露只读指标对象，方便自动化脚本采集。
3. **在物品抽屉的「光影」旁或抽屉底部增加轻量画质切换按钮**（高 / 标准 / 流畅 / 自动），存入 `localStorage` 并实时生效。

### 验收标准
- 打开 `index.html?perf=1` 可清晰看到当前基线数据并记录到 PR/日志中。
- 切换 `high / medium / low` 无报错、画布无黑屏。

---

## 里程碑 M1：核心渲染管线止血（预计 GPU 负载直降 70%+）

### 目标
消除当前最严重的 4 个 GPU 乘法放大瓶颈：硬编码 `pixelRatio = 3`、全分辨率 MSAA 折射 Pass、镜像相机水面反射 Pass、以及每像素 16 组三角函数的解析焦散。

### 涉及文件
- **新建**：`tools/build_caustic_lut.py`（或 Node 脚本）+ 生成的无缝焦散贴图 `assets/water/caustic-lut.js`（或 `.png` / 轻量内联 DataURL，保证 `file://` 离线可用）
- **修改**：`scene.js`、`aquarium-water.js`、`aquarium-glass.js`、`aquarium-caustics.js`、`index.html`

### 具体实施步骤

#### 1.1 修复 `pixelRatio` 与动态分辨率接入（`scene.js`）
- 定位 `scene.js` 第 723–734 行 `resize()`：
  - 将硬编码的 `const pixelRatio = isMobile ? Math.min((window.devicePixelRatio || 1) * 1.25, 2.25) : 3;` 替换为：
    ```js
    const baseDpr = Math.min(window.devicePixelRatio || 1, quality.maxPixelRatio);
    const pixelRatio = Math.max(0.75, baseDpr * quality.drsScale);
    ```
  - 仅在 `pixelRatio` 或容器尺寸真正变化时调用 `renderer.setPixelRatio` / `setSize` / `resizeRefractionCapture`。

#### 1.2 折射捕获降分辨率 + 低档免离屏 Pass（`scene.js`、`aquarium-glass.js`、`aquarium-water.js`）
- **`scene.js`**：
  - 将 `refractionTarget` 的 `samples` 设为 `quality.refractionSamples`（默认 `0`）。
  - 修改 `resizeRefractionCapture()`：
    - 当 `quality.refractionEnabled === false` 时，将 `refractionTarget` 缩为 `1×1` 且跳过 `captureOptics()` 中的主场景重绘。
    - 当 `quality.refractionEnabled === true` 时，使用 `scale = quality.refractionScale`（默认 `0.5`，最大边不超过 `1280`），像素量直接降为原来的 1/4。
  - 在 `render()` 中控制 `movingPlantShadow` 刷新频率：`high` 档 `0.25s`，`medium` 档 `0.45s`，`low` 档关闭 `renderer.shadowMap.enabled`。
- **`aquarium-glass.js`**：
  - 为 `exterior` 材质增加 `uniform float uUseRefractionMap;`（`1.0` 走现有 `sceneColor` 采样逻辑，`0.0` 走免离屏轻量透明模式）。
  - 当 `uUseRefractionMap < 0.5` 时：不采样 `sceneColor`/`sceneDepth`，直接输出基于 `fresnel(incidence) + meniscus + jointReflection` 的高光反射与微弱绿边吸收（`alpha` 设为 `clamp(reflection + 0.06 * wet + jointReflection, 0.0, 0.85)`），配合 `transparent: true` 与主画面自然混合。
  - 这样在 `low` 档位下，整帧**只需渲染 1 遍场景**。
- **`aquarium-water.js`**：
  - 增加 `uUseRefractionMap` 支持：当关闭离屏折射时，水面不采样 `uOpaque`，改为半透明水面高光 + 菲涅尔反射 + 轻微水波色泽（`transparent: true`）。

#### 1.3 水面反射改用轻量 IBL / 解析反射，消除第 3 遍场景渲染（`aquarium-water.js`、`scene.js`）
- 当前 `aquarium-water.js` 的 `renderReflection()` 每次转动视角或昼夜变化都会把整间客厅用镜像相机再渲染一遍。
- 改造方案：
  - 当 `quality.waterReflectionMode === 'ibl'`（三档默认）时：
    - 跳过 `water.renderReflection()`，不再分配/重绘镜像 `WebGLRenderTarget`。
    - 在 `aquarium-water.js` 片元着色器中，使用已有的水面扰动法线 `normal` 计算反射向量 `R = reflect(-view, normal)`，通过**解析房间环境 + 窗户亮斑 + 顶部灯条反射 + 昼夜 Tint**（可复用 `aquarium-glass.js` 的 `reflectedLight(R)` 思路，并加入更精准的顶部灯带胶囊体反射与窗外天空渐变）计算 `reflected` 颜色。
    - 若后续 M2 生成了 `PMREM` 环境贴图，则直接采样 `envMap`（1 次低成本纹理采样即可得到客厅真实倒影），视觉极其逼真且 **0 额外场景 Pass**。

#### 1.4 焦散改用「双层滚动 Caustic LUT 贴图」（`aquarium-caustics.js` + 生成工具）
- **生成高质量无缝焦散贴图**：
  - 编写 `tools/build_caustic_lut.py`（利用现有 Python 环境），基于物理水波高度场折射聚焦模拟（或 Voronoi + 频谱叠加），离线生成一张 `256×256` 无缝平铺（tileable）的灰度/RG 焦散纹理，导出 PNG 及可供 `file://` 直接使用的轻量 DataURL 模块 `assets/water/caustic-lut.js`（体积仅 ~15–30 KB）。
- **替换 `aquarium-caustics.js` 中的逐像素解析求解**：
  - 保留原有的深度判定（`depth = uCausticWaterLevel - position.y`）、缸体边界衰减（`causticEdge`）、右窗光线投射边界（`windowLight`）以及阴影遮蔽（`getShadowMask()`）逻辑，确保光影空间位置 100% 贴合原版。
  - 将内部原本调用 4 次 `surfaceSlope`（16 组 `waveTrain` 三角函数）的 `landingArea` 雅可比计算，替换为：
    ```glsl
    vec2 baseUV = entry * 2.15;
    vec2 uv1 = baseUV + vec2(0.055, 0.031) * uTime;
    vec2 uv2 = baseUV * 1.27 + vec2(-0.042, 0.064) * uTime + vec2(0.37, 0.19);
    float c1 = texture2D(uCausticLUT, uv1).r;
    float c2 = texture2D(uCausticLUT, uv2).r;
    float focus = smoothstep(0.18, 0.92, c1 * c2 * 2.6 + 0.25 * (c1 + c2));
    ```
  - 保留 `toLight` 方向近似（使用平坦折射方向 `stillRay` 叠加微弱贴图梯度即可），保留 `receiver === 'stone'` 和 `receiver === 'fin'` 的特殊高光/透光逻辑。
  - **额外真实感加分**：在 `high` 档可对 R/B 通道加 `±0.004` 的极轻微 UV 色散偏移，呈现真实水下焦散边缘的微弱棱镜彩边。

### 验收标准
- `index.html?preview=caustics` 与默认生态缸画面中，焦散光斑自然流动、无平铺接缝感、位置仍受窗户与阴影正确遮挡。
- `high` 档下帧耗时相比 M0 下降 **60%+**；`low` 档下无离屏 Pass，整帧渲染 Pass 数 = 1。
- 拖动物品、喂食、底砂塑形、昼夜快放全部正常。

---

## 里程碑 M2：光照架构瘦身 + PMREM IBL 真实感升级

### 目标
将缸内 **11 盏实时光源**精简为 **1 盏主平行光 + 1 套动态 PMREM IBL 环境光 + 极简水下吸收/假次表面散射**，实现“更少灯光、更高金属/鳞片/水面质感、更低片元开销”。

### 涉及文件
- **新建**：`aquarium-ibl.js`
- **修改**：`scene.js`、`aquarium-water.js`、`room-daylight.js`、`fish-species.js`、`plant-model.js`

### 具体实施步骤

#### 2.1 删除 9 盏冗余局部光源，引入轻量 PMREM IBL（`aquarium-ibl.js`、`scene.js`）
- 定位 `scene.js` 第 308–372 行 `addLights()`：
  - **移除** `lampSpots`（3 盏 `SpotLight`）与 `tankBounce`（6 盏 `PointLight`）。
  - 仅保留：`ambient`（`HemisphereLight`）、`key`（主 `DirectionalLight`，投射阴影）、`fill`（极弱补光 `DirectionalLight`，或直接并入 IBL 彻底移除）。
  - **新建 `aquarium-ibl.js`**：
    - 使用 Three.js `PMREMGenerator` 从一个极简的虚拟室内灯光穹顶场景（`RoomEnvironment` 风格：包含顶部鱼缸灯条发光面、右侧窗户天光面、冷灰客厅墙面与深色底床反弹面）在初始化时**一次性烘焙** 1–2 张极轻量的 `envMap`（白天窗光态 / 夜晚鱼缸灯态，或单张中性室内 IBL 通过 `envMapIntensity` 随昼夜调节）。
    - 将该 `envMap` 赋给缸内 PBR 材质（鱼体、石头、滤管、玻璃灯壳）并调优 `envMapIntensity`（白天 `0.65–0.95`，夜晚开灯 `0.55–0.85`）。
    - **效果**：宝莲灯的蓝红虹彩鳞片、孔雀鱼尾鳍、湿润黄虎石和高光水面在 IBL 下的金属/湿润质感将明显优于 6 盏点光源硬照，且每个片元的 PBR 光照循环从 11 次降为 **1–2 次**！

#### 2.2 材质降级与假次表面散射（`fish-species.js`、`plant-model.js`、`room-daylight.js`）
- **`fish-species.js`**：
  - 将 `MeshPhysicalMaterial`（第 175、255 行）统一替换为 `MeshStandardMaterial`（配合 `envMap` + 轻微自定义菲涅尔虹彩/清漆近似），避免 `MeshPhysicalMaterial` 庞大的 Uber-Shader 编译与运行开销。
- **`plant-model.js`**：
  - 为水草叶片加入极轻量的逆光透绿（Fake SSS）：在 `onBeforeCompile` 中增加 3 行代码，按 `pow(max(0.0, dot(viewDir, -uDaySunDirection)), 3.0)` 给叶片叠加暖黄绿透射光，大幅提升水草通透感，几乎零开销。
- **`room-daylight.js`**：
  - 当 `quality.roomGrainEnabled === false`（`low` 档）时，跳过三平面采样 `ROOM_GRAIN`（省去客厅每像素 3 次纹理采样 + `pow`）。
- **水下深度微雾（可选增强）**：
  - 在缸内材质（或焦散注入块）中增加极微弱的 Beer-Lambert 深度吸收（按像素到相机穿水距离 `0.02–0.06` 混入极淡的清澈蓝绿色），增强鱼缸纵深立体感。

### 验收标准
- `scene` 中活跃光源数量从 11 盏降至 ≤ 3 盏（1 Hemisphere + 1 Directional + 可选 1 Fill）。
- 白天（11:00）、黄昏（17:30）、夜晚（21:00）三个时刻截图对比：鱼体鳞片、水草通透度、石头湿润感不低于原版，且无过曝或发灰。

---

## 里程碑 M3：GPU 实例化合批与抽屉预览优化（Draw Calls 降至 1/5 以下）

### 目标
消除 CPU 与 Draw Call 瓶颈：将 ~100 株前景草毯、32+ 条鱼群合批为 `InstancedMesh` + Vertex Shader 动画；优化物品抽屉预览，防止打开抽屉掉帧。

### 涉及文件
- **修改**：`plant-model.js`、`aquarium-decor.js`、`fish-models.js`、`fish-species.js`、`stock-preview.js`、`scene.js`、`substrate-grains.js`

### 具体实施步骤

#### 3.1 前景草毯 GPU 实例化 + Vertex Shader 摆动（`plant-model.js`、`aquarium-decor.js`）
- 现状：`plantEcosystemCarpet()` 在 `scene.js` 中循环调用 `decor.add()` 生成约 100 株 `monteCarlo` / `bladderwort`，每株都有独立网格与 CPU `updateSway`。
- 改造方案：
  - 将 `monteCarlo` 与 `bladderwort` 的几何体按种类合并为标准模板几何体（每个顶点在自定义属性或顶点色中保存 `swayWeight` 高度权重）。
  - 在 `aquarium-decor.js` 中为 `isCarpet` 类型引入 **实例化池（`CarpetInstancedPool`）**：
    - 每种草毯（`monteCarlo`、`bladderwort`）仅创建 **1 个 `THREE.InstancedMesh`**（预留容量如 256，实际 `mesh.count` 动态增减）。
    - 每株草的 `item.object` 改为轻量 `THREE.Object3D` 占位节点（保留现有拾取/拖拽/底砂跟随 `reseat()` API 100% 兼容！），拖动或 `seat()` 时仅更新对应 `instanceIndex` 的 `instanceMatrix` 并设置 `needsUpdate = true`。
    - 水流摆动全部放进该材质的 `onBeforeCompile` Vertex Shader（共用全局 `uniform float uTime` + 每个实例的 `aPhase` 属性），**彻底移除草毯的逐帧 CPU `updateSway` 循环**。
  - **收益**：~100 株草毯从 100–200+ Draw Calls 降为 **2 个 Draw Calls**。

#### 3.2 鱼群 GPU 实例化 + Vertex Shader 游动变形（`fish-models.js`、`fish-species.js`）
- 现状：32 条鱼 × 每条 6–10 个子网格（身体 + 多个鱼鳍 + 4 个眼部球体）= ~250–320 Draw Calls，且每帧在 CPU 遍历更新所有 `morphTargetInfluences`。
- 改造方案（按物种合批，保持 100% 原版游动形态）：
  - **步骤 1（网格合并）**：将每种鱼的「身体 + 眼球」合批为 1 个不透明 `BufferGeometry`（眼睛用顶点色或纹理区域表示，避免每条鱼画 4 个独立小球），所有透明鱼鳍合批为 1 个半透明 `BufferGeometry`。
  - **步骤 2（Morph Target 转 Vertex Attribute）**：在 `prepareSwim()` 构建模板时，把原来的 `morphAttributes.position[0..1]`（脊柱 sin/cos 偏移）直接存为几何体静态属性 `aSwimSin`、`aSwimCos`（鱼鳍额外存 `aFinSin`、`aFinCos`）。
  - **步骤 3（`InstancedMesh` 渲染）**：
    - 每种鱼创建最多 2 个 `InstancedMesh`（身体 1 个 + 鱼鳍 1 个，预留容量如 64，可动态 `addFish` 扩容）。
    - 新增每实例属性 `aSwimParams`（`vec4(spineSin, spineCos, finSin, finCos)`，每帧仅写入一个连续的 `Float32Array` 并标记 `needsUpdate = true`）。
    - 在 Vertex Shader `#include <begin_vertex>` 中执行：
      ```glsl
      transformed += aSwimSin * aSwimParams.x + aSwimCos * aSwimParams.y;
      ```
  - **收益**：32 条鱼（乃至扩展到 100 条鱼）从 ~300 Draw Calls 降为 **≤ 8 个 Draw Calls**！

#### 3.3 细沙散粒分档控制（`substrate-grains.js`、`scene.js`）
- 读取 `quality.looseGrainsScale`：
  - `high`: 100% 数量
  - `medium`: 45% 数量
  - `low`: 直接隐藏 `sandGrains.mesh.visible = false` 且跳过 `syncHeights`。

#### 3.4 物品抽屉预览降载（`stock-preview.js`）
- 现状：打开抽屉时会对该分类下所有卡片排队做实时 3D 离屏渲染，且每次拖动都会重绘。
- 改造方案：
  - 限制 `stock-preview.js` 内部渲染器 DPR 上限为 `Math.min(window.devicePixelRatio || 1, 1.5)`，并复用单帧时间片（每帧最多渲染 1 张卡片，避免打开抽屉瞬间卡主线程）。
  - 当卡片未处于拖动旋转状态且已完成首次渲染时，保持静态 Canvas 图像，**零持续渲染开销**；同时在 M4 中支持直接优先显示预生成的 `thumb.webp`，仅在用户按下拖拽旋转时按需激活 3D 预览。

### 验收标准
- 默认生态缸（32 条鱼 + ~100 株草毯 + 12 株高草/浮萍 + 5 块石头 + 客厅）在 `?perf=1` 下：
  - **Draw Calls 降至 60 以内**（原版通常 350–500+）。
  - **所有鱼类游姿、摆尾、胸鳍划水、草毯随水流摆动、拖拽水草/石头/喂食/添加新鱼** 全部正常。
- 运行 `node tools/check_tiger_leaf.cjs` 通过。

---

## 里程碑 M4：标准化资产管线与数据驱动扩展（素材热插拔）

### 目标
解除“新增一种鱼/水草/石头/底砂必须改 4–5 个 JS 文件”的耦合，同时消除启动时主线程同步解析 30MB+ JS 数据文件与 CPU 生成 `1024×512` 贴图的卡顿。

### 涉及文件
- **新建**：
  - `assets/catalog/catalog.json`（统一素材注册表）
  - `asset-registry.js`（数据驱动加载器，支持 `GLB + Meshopt + KTX2` 按需加载与缓存）
  - `tools/pack_asset.mjs`（基于 `@gltf-transform/core`、`@gltf-transform/extensions`、`@gltf-transform/functions` 的自动化素材处理脚本）
  - `vendor/meshopt_decoder.js`、`vendor/ktx2-loader.min.js`（及 basis transcoder，本地随项目提供）
- **修改**：`index.html`、`main.js`、`aquarium-decor.js`、`fish-models.js`、`scene.js`、`README.md`

### 具体实施步骤

#### 4.1 设计统一素材清单规范（`assets/catalog/catalog.json`）
建立统一元数据 Schema，覆盖 `fish`、`plant`、`stone`、`substrate` 四大类：

```json
{
  "version": 1,
  "fish": [
    {
      "id": "cardinal",
      "label": "宝莲灯",
      "source": "builtin",
      "length": 0.045,
      "height": 0.016,
      "speed": 0.057,
      "layer": "mid"
    },
    {
      "id": "rummy-nose-tetra",
      "label": "红鼻剪刀（GLB 扩展示例）",
      "source": "glb",
      "model": "assets/catalog/fish/rummy-nose-tetra/model.glb",
      "thumb": "assets/catalog/fish/rummy-nose-tetra/thumb.webp",
      "length": 0.048,
      "speed": 0.060,
      "layer": "mid",
      "swimAxis": "z",
      "tailFlexStart": 0.35
    }
  ],
  "plant": [ ... ],
  "stone": [ ... ],
  "substrate": [ ... ]
}
```

- **平滑过渡设计（关键！）**：
  - 通过 `"source": "builtin" | "glb"` 字段同时兼容现有精品程序化素材与外部标准 GLB 素材，**无需一次性废弃现有素材**。
  - `main.js` 的 `catalog`、`aquarium-decor.js` 的 `startingPlaces` 全部改为从 `asset-registry.js` 读取，彻底消除硬编码列表。

#### 4.2 编写 `asset-registry.js`（支持按需异步加载 + 自动游动/摆动权重绑定）
- 集成 `GLTFLoader` + `MeshoptDecoder` + `KTX2Loader`（检测浏览器支持的 GPU 纹理压缩格式 ASTC / BC7 / ETC2）。
- 针对导入的外部 `glb` 素材，加载器自动完成标准化适配：
  - **石头（`stone`）**：自动归一化尺寸、计算底部支撑点（`contacts`）与简化碰撞体（`collider`）、自动挂载焦散与 IBL。
  - **水草（`plant`）**：自动按模型包围盒高度 `y` 计算顶点摆动权重，挂载与 M3 相同的 Vertex Shader 水流摆动与焦散。
  - **鱼类（`fish`）**：自动按模型轴向生成 `aSwimSin / aSwimCos` 脊柱摆动属性，直接接入 M3 的 `InstancedMesh` 鱼群渲染器！
- **启动提速**：
  - 将 `assets/living-room-v4/living-room.glb` 改为在 HTTP 模式下通过 `GLTFLoader` 异步流式加载（并对 GLB 做 Meshopt + KTX2 压缩，预计从 7.9MB 降至 1.5–2.5MB）；`file://` 模式下才回退使用 `living-room-data.js`。
  - 将 `fish-models.js` 中 `makeFishSkinMaterial()` 在 CPU 主线程循环生成的 `1024×512` 宝莲灯贴图离线预烘焙导出为压缩纹理，消除首屏主线程卡顿。

#### 4.3 编写一键素材加工流水线 `tools/pack_asset.mjs`
- 输入：任意 `.glb` / `.gltf` 模型 + 类型参数（`--kind stone|plant|fish --id xxx --label 名称`）。
- 自动执行：
  1. 单位归一化与朝向/锚点校正（底面中心对齐 `(0, 0, 0)`）。
  2. 网格减面（`simplify`）与顶点焊接（`weld`）：确保石头 ≤ 3,000 面、水草 ≤ 800 面、鱼类 ≤ 1,500 面。
  3. 几何 **Meshopt** 压缩 + 贴图转 **KTX2（Basis Universal）**（最大分辨率限制 1024 或 512）。
  4. 自动写入/更新 `assets/catalog/catalog.json`。
- 在 `README.md` 补充“如何 1 分钟扩展新素材（鱼/水草/石头/底砂）”文档。

### 验收标准
- 通过 `node tools/pack_asset.mjs` 成功将一个外部 GLB（如现有 `tripo` 黄虎石或新石头/水草）打包并注册到 `catalog.json`，**不改任何业务逻辑 JS 文件**即可在物品抽屉中出现、预览、入缸、拖拽、受焦散和阴影影响。
- 按 `AGENTS.md` 规则确认新版可用并被引用后，再清理无引用的冗余旧导出文件。

---

## 最终总验收清单（Codex 完成全部任务前自检）

- [ ] **性能指标**（通过 `index.html?perf=1` 验证）：
  - `high` 档：桌面核显/笔记本稳定 ≥ 50–60fps，Draw Calls ≤ 60，GPU 内存显著降低。
  - `low` 档：低配/核显/模拟节流下整帧仅 1 次主场景 Render Pass，稳定流畅不卡顿。
- [ ] **视觉真实感对比**：
  - 默认生态缸（`?preview=ecosystem`）、焦散预览（`?preview=caustics`）、四种底砂（`?substrate=...`）、白天/黄昏/夜晚三时段均无黑边、无透明排序错误、无背景丢失、焦散自然。
- [ ] **功能与脚本验证**：
  - 旋转/缩放、喂食、拖拽石头/水草、底砂塑形、昼夜滑块/快放、添加新鱼/新造景均正常。
  - `node tools/check_tiger_leaf.cjs` 执行通过。
  - 无控制台未捕获异常（Console Errors = 0）。
- [ ] **规范检查**：
  - 严格遵守 `AGENTS.md` 素材保留规则，未误删在用源文件或参考图。
