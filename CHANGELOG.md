# 更新日志 · Changelog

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
