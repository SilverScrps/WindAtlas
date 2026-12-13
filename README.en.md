<div align="center">
  <img src="docs/images/mark.svg" width="76" height="76" alt="">
  <h1>WindAtlas · 风域</h1>
  <p><strong>Follow a jet stream around the globe, then turn it sideways.</strong></p>
  <p>Explore winds from 10 m above ground to 50 km above sea level in a single offline HTML file.</p>
  <p>
    <a href="https://silverscrps.github.io/WindAtlas/"><b>Live demo</b></a>　·
    <a href="dist/WindAtlas.zip?raw=true"><b>Download WindAtlas ↓</b></a>　·
    <a href="#first-flight">Quick start</a>　·
    <a href="wind/README.md">Methods (中文)</a>　·
    <a href="README.md">简体中文</a>　·
    <a href="CHANGELOG.md">Changelog</a>　·
    <a href="LICENSE">MIT</a>
  </p>
  <img src="docs/images/globe.png" width="100%" alt="A band of strong winds at 11 km crosses eastern China and Japan, with labeled isobars tracing its path.">
  <p><sub>East Asian jet stream　·　11 km / 36,089 ft　·　NOAA GFS　·　12 Dec 2026 12:00 UTC</sub></p>
</div>

## First flight

Download [WindAtlas.zip](dist/WindAtlas.zip?raw=true) (about 12 MB), extract it and open `WindAtlas.html` in a browser. The file includes the map and all weather data. No account, API key or server is needed. If you have the source, open the root `index.html`. The interface is in Simplified Chinese.

1. **Find the jet.** At the default 11 km level, follow the red and purple band over East Asia. Hover over an isobar to read pressure in hPa. Click the band to see how wind speed changes with altitude.
2. **Turn the jet sideways.** Select 三维粒子云 (3D cloud), 低空与急流 (0–16 km) and 侧视 (side view). Narrow the altitude range to 8–13 km. Press Space to pause and click a particle for its position, wind and pressure.
3. **Look for rising air.** Select 垂直速度 (vertical velocity). Warm colors indicate ascent, blue indicates descent and gray marks missing vertical data. Toggle 垂直运动 (vertical motion) to compare trajectories while keeping the colors unchanged.

<div align="center">
  <a href="docs/images/cloud.png"><img src="docs/images/cloud.webp" width="100%" alt="The camera rotates around a cloud of moving tracers colored by horizontal wind speed above East Asia."></a>
  <p><sub>3D particle cloud　·　40% density　·　Click the animation for a still image</sub></p>
</div>

## Controls

| Action | Control |
| --- | --- |
| Rotate or zoom | Drag with the left button, scroll or pinch. Double-click the globe to center and zoom |
| Pan in 3D | Drag with the middle button or hold <kbd>Shift</kbd> and drag with the left button |
| Change altitude | Use <kbd>↑</kbd> and <kbd>↓</kbd> for 12 globe levels. In 3D, drag the upper and lower limits |
| Change units | Select m/s, km/h or kt on the bottom-left scale. Altitudes use km and ft, and vertical velocity also shows ft/min |
| Refine a 3D sample | Select a point and drag X (longitude), Y (latitude) or Z (altitude). Use the panel sliders, arrow keys or numeric fields for precision |
| Tune density | Choose 25–200% in 3D. The default is 40%. On small screens, open settings at the top right |

## What moves a particle?

Every tracer has a longitude, latitude and continuous altitude. Wind components are interpolated between neighboring grid points and heights, then integrated using the same time step in all three directions. By default, color represents horizontal speed. The bright end of a trail points downstream. The wind direction in the readout follows the meteorological convention and indicates where the wind comes from.

Vertical motion uses **DZDT**, the GFS geometric vertical velocity in m/s, sampled from 36 pressure levels. Where terrain or missing levels prevent interpolation, particles move horizontally only. Globe isobars follow the selected altitude. The surface view and 3D base map use mean sea level pressure.

<img src="docs/images/vertical.png" width="100%" alt="A side view of ascent and descent between the surface and 16 km.">

> The included **1° × 1° analysis** represents a single instant, 12 December 2026 at 12:00 UTC. The animation accelerates time and exaggerates height. These trajectories are unsuitable for weather forecasting, local turbulence assessment or flight planning.

## Development

The viewer uses plain JavaScript and Canvas 2D. Refresh after editing. Run all commands from the repository root.

**Build the offline file** with Python 3.10+ and its standard library. The output is `wind/WindAtlas.html`. Add `--zip` to also rebuild `dist/WindAtlas.zip`.

```sh
python wind/build.py
```

<details>
<summary><strong>Refresh the GFS data</strong></summary>

Choose a UTC date and cycle available from NOAA. This replaces `wind/weather.js` and reuses the bundled map. To use an existing GRIB2 file, append its path after the cycle hour.

```sh
python -m pip install numpy eccodes Pillow
python wind/data.py 20261212 12
python wind/build.py
```

</details>

<details>
<summary><strong>Run browser tests</strong></summary>

```sh
python -m pip install playwright
python -m playwright install chromium
python wind/build.py
python wind/verify.py
```

Tests cover offline operation, isobar labels and hover, unit conversion, interpolation, panning, default density, rendering consistency during drag and mobile controls.

</details>

Issues and pull requests are welcome. Please include your browser version, view mode, altitude range and steps to reproduce any rendering issue.

## Data and license

- [NOAA GFS](https://registry.opendata.aws/noaa-gfs-bdp-pds/) supplies wind, pressure, geopotential height and model terrain. [Source GRIB2 file](https://noaa-gfs-bdp-pds.s3.amazonaws.com/gfs.20261212/12/atmos/gfs.t12z.pgrb2.1p00.f000)
- [Natural Earth](https://www.naturalearthdata.com/about/terms-of-use/) supplies public domain shaded relief, land and coastlines.
- The code is available under the [MIT License](LICENSE). Weather and map data remain subject to their respective source terms.
