# AP3 · 光照与纹理场景 — LUMEN 光影材质陈列室

- 姓名：陈泽
- 学号：2406100305
- 班级：软件 241
- 技术栈：原生 WebGL 2.0 + JavaScript（ES Modules）+ GLSL ES 3.00
- 公网地址：https://c2-x.github.io/ap3-lighting-lab/

## 1. 项目简介

LUMEN 是一间可交互的三维材质陈列室。场景包含胡桃木桌、青瓷花瓶、砂岩展台、镜面铬球、黄铜圆环、陶土立方体、玻璃球和台灯等物体。项目完整实现 Phong 三分量光照、普通位图纹理、立方体环境贴图、FBO 阴影贴图和颜色编码拾取，并额外实现法线贴图、透明混合、Phong / Blinn–Phong 分屏对比。

![默认场景](https://c2-x.github.io/ap3-lighting-lab/screenshots/00-main.png)

## 2. 运行方式

本项目无构建步骤、无 npm 运行依赖、无 CDN 请求，任意静态 HTTP 服务器均可运行。

### 方式 A：Node.js

```bash
npm run dev -- --host localhost --port 7100
```

浏览器打开 `http://localhost:7100/`。不需要执行 `npm install`。

### 方式 B：Python

```bash
python -m http.server 7100
```

浏览器打开 `http://localhost:7100/`。不要直接双击 `index.html` 使用 `file://`，浏览器的 ES Module 跨源策略会阻止脚本加载。

## 3. 交互说明

| 操作 | 效果 |
|---|---|
| 左键拖拽 | 环绕场景 |
| 滚轮 | 缩放视角 |
| 单击展品 | 颜色编码拾取、暖金色边缘高亮、材质面板联动 |
| 底部对象栏 | 直接选择对应展品 |
| `1`–`7` | 依次选择木桌、花瓶、展台、铬球、圆环、陶土立方体、玻璃球 |
| `A` / `D` / `S` | 独立切换环境光 / 漫反射 / 镜面反射 |
| `N` | 切换法线贴图 |
| `G` | 切换玻璃透明混合 |
| `B` | 切换 Phong / Blinn–Phong 左右分屏 |
| `R` | 重置相机 |
| `Esc` | 取消选择；帮助窗口打开时关闭窗口 |

“材质”页签调整当前选中物体的漫反射颜色、镜面强度和高光指数。“灯光与阴影”页签调整全局环境光、方向光、点光及阴影相机。“扩展”页签控制法线贴图、透明混合和分屏对比。

为便于演示，也可用 `?preset=ambient`、`?preset=diffuse`、`?preset=specular`、`?preset=full`、`?preset=compare`、`?preset=shadow` 打开对应视图。

## 4. 必做功能实现

### 4.1 场景与两类光源

- 7 个可拾取展品，加上房间与台灯，共 30 个 Mesh、16,338 个三角形。
- 方向光：由方位角、高度角计算方向，照亮整个场景并产生阴影。
- 点光：位置与台灯灯泡一致，使用 `1 / (1 + 0.09d + 0.032d²)` 衰减。
- 地面不参与投影，但在主渲染 pass 中接收方向光阴影。

### 4.2 手写 Phong 着色器

`js/shaders.js` 中的顶点着色器输出世界坐标、法线、切线、UV 和光源空间坐标；片元着色器实现：

```text
I = Ia + Σ lightColor · visibility · (Kd · max(N·L, 0) + Ks · max(R·V, 0)^n)
R = reflect(-L, N)
```

- `uAmbientStrength`：环境光强度。
- `uDiffuseColor`：物体漫反射颜色。
- `uSpecularStrength`：镜面强度。
- `uShininess`：高光指数。
- `uAmbientEnabled` / `uDiffuseEnabled` / `uSpecularEnabled`：三分量独立开关。

线性光照结果经 ACES 色调映射和 gamma 校正后输出。只开镜面时，非受光区域接近黑色是预期现象；铬球等物体的环境反射与灯泡自发光独立于 Phong 三分量。

#### 四种分量组合

| 只开环境光 | 只开漫反射 |
|---|---|
| ![只开环境光](https://c2-x.github.io/ap3-lighting-lab/screenshots/01-ambient.png) | ![只开漫反射](https://c2-x.github.io/ap3-lighting-lab/screenshots/02-diffuse.png) |

| 只开镜面反射 | 三分量全开 |
|---|---|
| ![只开镜面反射](https://c2-x.github.io/ap3-lighting-lab/screenshots/03-specular.png) | ![三分量全开](https://c2-x.github.io/ap3-lighting-lab/screenshots/04-full.png) |

### 4.3 普通纹理与 UV 数据流

胡桃木桌、石砖地面、石膏墙等使用本地位图。`js/geometry.js` 为顶点生成 UV，`js/renderer.js` 将位置、法线、UV、切线交错存入 VBO，通过 `gl.texImage2D` 上传纹理，最后在片元着色器执行：

```glsl
baseColor = uDiffuseColor * texture(uAlbedoMap, vUV * uUVScale).rgb;
```

颜色纹理使用 `SRGB8_ALPHA8`，法线纹理使用线性 `RGBA8`；颜色纹理生成 mipmap，并启用可用时最高 8× 各向异性过滤。二维纹理上传时设置 `UNPACK_FLIP_Y_WEBGL = true`，使图片像素行与 WebGL UV 的 V 轴一致。

![UV 展开与采样数据流](https://c2-x.github.io/ap3-lighting-lab/docs/uv-mapping.png)

### 4.4 立方体环境贴图

镜面铬球、黄铜圆环等材质使用六面 `samplerCube`。片元着色器根据视线和法线计算 `reflect(-viewDirection, normal)`，采样环境贴图后与 Phong 结果混合；Fresnel 项让掠射角反射更强。六张环境图均为本项目脚本生成，不依赖外部素材。

### 4.5 阴影贴图：两遍渲染

1. **第一遍 — 光源深度 pass**：从方向光位置使用正交投影观察场景，将不透明物体渲染到 FBO 的 `DEPTH_COMPONENT24` 深度纹理，颜色读写关闭。
2. **第二遍 — 相机主 pass**：顶点着色器用同一 `uLightViewProj` 将世界坐标变换到光源裁剪空间；片元着色器执行透视除法和 `[-1,1] → [0,1]` 映射，比较当前深度与阴影图中的最近深度。
3. 当前深度更大表示被遮挡，方向光贡献减弱；使用随 `N·L` 变化的深度偏差减轻自阴影，可选 3×3 PCF 平均 9 次比较结果柔化边缘。

面板可实时修改 512 / 1024 / 2048 深度图分辨率、偏差、正交范围、Near / Far 和 PCF。降低分辨率可观察锯齿；偏差过大可观察漏光和阴影悬浮。

![阴影与光源面板](https://c2-x.github.io/ap3-lighting-lab/screenshots/06-shadow-panel.png)

### 4.6 颜色编码拾取

单击时，将可拾取物体以唯一红色通道 ID 渲染到离屏 RGBA8 FBO，再 `readPixels` 读取鼠标位置的一个像素并映射回对象。选中物体通过视角相关 rim 项叠加暖金色高亮，同时右侧检查器切换到该物体的主材质。拖拽超过 4 像素时判定为相机操作，不会误触拾取；分屏模式下也会根据左 / 右半屏使用正确投影。

## 5. 选做扩展

- **E1 法线贴图**：地面和砂岩展台使用切线空间法线图，TBN 矩阵扰动光照法线；可调强度并按 `N` 对比。
- **E2 透明混合**：玻璃球最后绘制，使用 `SRC_ALPHA / ONE_MINUS_SRC_ALPHA` 并关闭深度写入；可调不透明度。
- **E3 Blinn–Phong**：左右分屏共享相机、几何、材质和阴影，左侧使用 `R·V`，右侧使用 `N·H`。

| 法线贴图开启 | 法线贴图关闭 |
|---|---|
| ![法线贴图开启](https://c2-x.github.io/ap3-lighting-lab/screenshots/07-normal-on.png) | ![法线贴图关闭](https://c2-x.github.io/ap3-lighting-lab/screenshots/08-normal-off.png) |

![Phong 与 Blinn–Phong 分屏](https://c2-x.github.io/ap3-lighting-lab/screenshots/05-blinn-compare.png)

## 6. 源码结构

```text
ap3-lighting-lab/
├── index.html                 # 语义化界面与参数控件
├── styles.css                 # 桌面 / 移动布局
├── js/
│   ├── main.js                # 启动、按需重绘、模块组装
│   ├── scene.js               # 物体、材质、层级组合
│   ├── geometry.js            # 立方体、平面、球、圆环、旋转体
│   ├── shaders.js             # Phong / 阴影 / 拾取 GLSL
│   ├── renderer.js            # VBO、纹理、FBO、各渲染 pass
│   ├── interaction.js         # 鼠标、键盘、拾取入口
│   ├── ui.js                  # 面板与状态双向绑定
│   └── state.js               # 集中配置和默认状态
├── Common/                    # 教材 Common 风格的矩阵与 WebGL 工具
├── textures/                  # 原创位图、法线图、六面环境图
├── tools/generate_textures.py  # 纹理离线生成源码
├── docs/uv-mapping.png        # UV 展开与数据流示意
└── screenshots/               # 验收截图
```

## 7. 验证记录

使用 Microsoft Edge / Chromium 实际加载并操作，验证了：铬球和木桌的鼠标拾取、对象栏与材质联动、材质滑条、拖拽和滚轮、全部快捷键、双光源参数、阴影 FBO 分辨率重建、阴影相机参数、阴影开关的画面差异、法线贴图的画面差异、透明混合、分屏、帮助窗口与 390 px 移动布局。

- WebGL：`WebGL 2.0 (OpenGL ES 3.0 Chromium)`。
- 控制台错误：0；失败请求 / 404：0。
- 首屏本地静态服务请求：23 个，传输资源约 4.37 MB。
- 采用按需渲染：只有参数或相机变化时重绘，不持续占用 GPU。

可执行 `npm run check` 检查全部 JavaScript 模块语法。

## 8. 引用与独立实现说明

- 几何生成、场景、着色器、阴影、拾取、UI 和纹理生成脚本均为本项目独立撰写。
- `Common/MV.js`、`Common/initShaders.js`、`Common/webgl-utils.js` 按 Angel & Shreiner《Interactive Computer Graphics》配套 Common 工具的接口风格独立实现，保留教材式的矩阵、着色器初始化和画布工具组织方式。
- 所有木纹、石纹、石膏、法线和 cubemap 图片由 `tools/generate_textures.py` 使用固定随机种子原创生成；未使用第三方模型、图片或在线运行库。
