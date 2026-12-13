# 更新日志 · Changelog

## [3.5.0](https://github.com/SilverScrps/WindAtlas/releases/tag/v3.5.0) · 2026-12-13

- **低空加密**　全球地形和海拔 9 km 以下风场使用 GFS 0.25° 网格。9–10 km 平滑混合两套网格的风分量和气压，10–50 km 沿用 1° 数据。
- **三维地形**　山体和粒子共用海拔轴，可同步调节垂直放大倍数。地形遮挡背后的粒子。
- **任意两点剖面**　在地图上选取两点或输入经纬度，沿大圆路径查看地形、水平风速、沿线风和垂直速度。
- **WebGL 2**　加速全球风速着色、地形和粒子尾迹绘制，支持自动回退和手动切换至 Canvas 2D。

### What’s new since v3.2

Explore winds over 3D terrain or draw a vertical section between any two points. Compare the 0.25° and 1° GFS grids along the same route. Wind components blend smoothly from 9 to 10 km above sea level. The original 1° grid continues to 50 km. WebGL 2 accelerates rendering with a Canvas 2D fallback.

## [3.2.0](https://github.com/SilverScrps/WindAtlas/releases/tag/v3.2.0) · 2026-12-13

### 新增 · Added

- 三维取值点新增 X（经度）、Y（纬度）、Z（高度）手柄。拖动时只改变一个坐标，风速、风向、气压和垂直速度同步更新。
- 取值面板支持滑杆、方向键和数字输入。经纬度可按 0.01° 微调，高度可按 0.01 km 微调。气象数据仍使用 1° 网格。
- 选点移出视野后，可点击「回到选点」重新居中。

### 改进 · Changed

- 点击云内空隙且未命中粒子或底图时，以视线穿过云体的中点作为起始位置。侧视时也能定位。
- 取值面板打开时，云体为面板留出空间。调整高度区间时，超出范围的高空选点会移动到最近的边界。
- 修正跨越 180° 经线时的滑杆定位，关闭粒子后不再选中隐藏的粒子。

**English** — Drag a 3D handle to adjust longitude, latitude or altitude independently. Sliders, arrow keys and numeric inputs work even when an axis points toward the camera. Click empty space inside the cloud to sample the midpoint of the viewing ray through the volume. Recenter an offscreen point without losing its coordinates.

[比较版本 · Compare](https://github.com/SilverScrps/WindAtlas/compare/v3.1.0...v3.2.0) · [三轴取值截图 · Screenshot](docs/images/probe.png)

## [3.1.0](https://github.com/SilverScrps/WindAtlas/releases/tag/v3.1.0) · 2026-12-13

- 首个公开版本。提供 12 个全球风场切片、带数值标注的等压线和近地面至 50 km 的局地三维粒子云。
- 使用 NOAA GFS 几何垂直速度模拟粒子升降。支持离线单文件运行。

**English** — First public release with 12 globe levels, labeled isobars, a continuous 3D particle cloud, GFS vertical velocity and a self-contained offline viewer.

发布日期按北京时间记录。Release dates use UTC+8.
