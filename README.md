<div align="center">
  <img src="docs/images/mark.svg" width="76" height="76" alt="">
  <h1>WindAtlas · 风域</h1>
  <p><strong>转动地球找到急流，侧过视角看风如何随高度变化。</strong></p>
  <p>从离地 10 米到海拔 50 公里，一份 HTML 就能离线探索全球风场。</p>
  <p>
    <a href="https://silverscrps.github.io/WindAtlas/"><b>在线体验</b></a>　·
    <a href="dist/WindAtlas.zip?raw=true"><b>下载离线版 ↓</b></a>　·
    <a href="#第一次探索">操作指南</a>　·
    <a href="wind/README.md">数据与算法</a>　·
    <a href="README.en.md">English</a>　·
    <a href="CHANGELOG.md">更新日志</a>　·
    <a href="LICENSE">MIT</a>
    · <a href="https://github.com/SilverScrps/WindAtlas/releases/tag/v3.5.0">v3.5.0 发布说明</a>
  </p>
  <img src="docs/images/globe.png" width="100%" alt="以东亚为中心的三维地球。11 公里高度的高速气流从中国东部延伸到日本以东，等压线数值沿曲线标注。">
  <p><sub>东亚上空的急流　·　11 km / 36,089 ft　·　NOAA GFS　·　2026-12-18 00:00 UTC</sub></p>
</div>

## 第一次探索

下载 [WindAtlas.zip](dist/WindAtlas.zip?raw=true)（约 53 MB），解压后用浏览器打开 `WindAtlas.html`。地图和气象数据都在文件里，无需安装、注册或申请密钥。已有源码的读者也可以直接打开根目录的 `index.html`。

12 月 18 日分包下载。将四个 ZIP 解压到同一目录，再打开 `WindAtlas.html`。 [1](https://raw.githubusercontent.com/SilverScrps/WindAtlas/downloads/20261218-00/WindAtlas-20261218-1.zip) · [2](https://raw.githubusercontent.com/SilverScrps/WindAtlas/downloads/20261218-00/WindAtlas-20261218-2.zip) · [3](https://raw.githubusercontent.com/SilverScrps/WindAtlas/downloads/20261218-00/WindAtlas-20261218-3.zip) · [4](https://raw.githubusercontent.com/SilverScrps/WindAtlas/downloads/20261218-00/WindAtlas-20261218-4.zip)

1. **沿着急流找一个点。** 在默认的 11 km 高度，沿东亚上空的红紫色风带移动。悬停等压线读取 hPa，单击风带查看当地从近地面到高空的风速剖面。
2. **把风带转到侧面。** 切换到「三维粒子云」，选「低空与急流」和「侧视」。逐步把高度收窄到 8–13 km，观察高速气流最集中的高度。按空格暂停，点击粒子读取位置、风速、风向和气压。
3. **寻找上升和下沉的区域。** 把配色切到「垂直速度」。暖色代表上升，蓝色代表下沉，灰色表示缺少垂直数据。单独关闭「垂直运动」，可以在同一配色下比较粒子的水平轨迹。

<div align="center">
  <a href="docs/images/cloud.png"><img src="docs/images/cloud.webp" width="100%" alt="旋转视角查看东亚上空从近地面到 50 公里的三维粒子云，粒子按水平风速着色"></a>
  <p><sub>三维粒子云实录　·　密度 40%　·　点击动图查看静态大图</sub></p>
</div>

## 翻过喜马拉雅山

在「三维粒子云」里点「青藏高原 · 地形示例」，从侧面观察 GFS 模式地形与风场。山体和气流使用同一海拔轴。打开「垂直剖面」，沿默认的恒河平原至青藏高原路线移动光标，或在小地图上任选两个点。切换到「垂直速度」可直接查看模式中的上升和下沉。

![沿 86°E 由恒河平原至青藏高原的地形和风场垂直剖面](docs/images/section.png)

## 操作速查

| 想要做什么 | 操作 |
| --- | --- |
| 旋转或缩放 | 左键拖动旋转，滚轮或双指缩放。全球视图中双击可居中放大 |
| 平移三维区域 | 按住鼠标中键拖动，或按住 <kbd>Shift</kbd> 再用左键拖动 |
| 改变高度 | 全球视图用 <kbd>↑</kbd> <kbd>↓</kbd> 切换 12 个高度。三维视图用上下限滑块截取任意高度区间 |
| 读出风速和高度 | 左下角可选 m/s、km/h 或 kt。高度同时显示 km 和 ft，垂直速度另附 ft/min |
| 微调三维取值点 | 点选后拖动 X（经度）、Y（纬度）、Z（高度）手柄，或用面板滑杆、方向键和数字输入微调 |
| 调整立体比例 | 「高度放大」同步缩放地形和粒子，点「自动」恢复默认。1∶1 提示显示真实比例下的侧视高度 |
| 对比低空网格 | 点击顶部或剖面窗口的「低空」按钮。默认地面至海拔 9 km 用 0.25°，9–10 km 平滑过渡，10–50 km 用 1° |
| 切换渲染方式 | 三维面板顶部可选自动、WebGL 2 或 Canvas 2D。自动模式优先使用硬件加速 |
| 调整画面 | 三维粒子密度默认 40%，可调至 25%–200%。窄屏点右上角按钮展开设置 |

## 粒子为什么会上下移动？

每个粒子都有自己的经度、纬度和高度。程序在相邻格点和高度之间插值，得到当地的东西风、南北风和垂直速度，再用同一个时间步推进三个方向的位置。默认颜色表示水平风速，粒子的亮端指向下游，读数面板里的风向按气象惯例表示来向。

垂直速度直接取自 GFS 的 **DZDT**（几何垂直速度，m/s）。0.25° 和 1° 网格各使用 20 和 36 个等压面。地形以下和缺少有效上下界的位置不外推垂直速度。全球视图的等压线跟随所选高度，近地层和三维底图显示海平面气压。

<img src="docs/images/vertical.png" width="100%" alt="0 至 16 公里侧视图，橙红色粒子表示上升，蓝色粒子表示下沉">

> 内置数据是 2026 年 12 月 18 日 00:00 UTC 的 **0.25° 和 1° 单时次分析场**。动画将时间加速并放大高度轴。屏幕上的轨迹不能用于预测未来天气、判断局地湍流或规划飞行。[查看插值、色标与限制](wind/README.md#数据与算法)

## 开发与数据更新

前端使用原生 JavaScript、WebGL 2 和 Canvas 2D。修改后刷新页面即可查看效果。以下命令都在仓库根目录运行。

**打包单文件**　使用 Python 3.10+ 标准库，把已有脚本、样式和数据内嵌到 `wind/WindAtlas.html`。添加 `--zip` 参数可以同时重新生成 `dist/WindAtlas.zip`。

```sh
python wind/build.py
```

<details>
<summary><strong>更新 GFS 数据</strong></summary>

将日期和小时替换成 NOAA 已发布的 UTC 分析时次。两条数据命令使用相同时次，下载 GRIB2 数据并替换 `wind/weather.js`、`wind/low-grid.js`，保留现有底图。也可在小时后追加本地 GRIB2 路径。

```sh
python -m pip install numpy eccodes Pillow
python wind/data.py 20261218 00
python wind/low_data.py 20261218 00
python wind/build.py
```

</details>

<details>
<summary><strong>运行浏览器回归测试</strong></summary>

```sh
python -m pip install playwright
python -m playwright install chromium
python wind/build.py
python wind/verify.py
```

测试覆盖离线运行、等压线标注与悬停、单位换算、三向插值、中键平移、默认粒子密度、拖动时的画面一致性及移动端设置。

</details>

欢迎通过 Issue 或 Pull Request 参与改进。报告显示问题时，请附上浏览器版本、视图模式、高度范围和复现步骤。

## 数据与许可

- [NOAA GFS](https://registry.opendata.aws/noaa-gfs-bdp-pds/) 提供全球风、气压、位势高度和模式地形。[0.25° 原始文件](https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.20261218/00/atmos/gfs.t00z.pgrb2.0p25.f000) · [1° 原始文件](https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.20261218/00/atmos/gfs.t00z.pgrb2.1p00.f000)
- [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) 提供公有领域的地形晕渲、陆地和海岸线数据。
- 项目代码采用 [MIT 许可证](LICENSE)。气象及地图数据遵循各自来源的使用条款。
