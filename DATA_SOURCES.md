# Astronomy data and coordinate checks

## The sky frame

- The IAU-published chart figure sequences supply the stick figures for 86 constellations. Mensa and Microscopium have no drawn figure, so those two retain Stellarium's `modern_iau` fallback. The checked chart sequence file is from Dominic Ford's repository commit `f44c0220d77f38297be37da32546f9513ceb4759`. The IAU B1875 boundaries remain a separate, precisely transformed layer. An IAU region is not synonymous with every historical stick figure.
- The HYG v4.1 CSV contains 117,951 records. The published chart sequences have 746 unique HIP endpoints. The displayed magnitude ≤ 6.5 catalog plus any fainter figure endpoints contains 8,871 unique HIP positions. HIP 55203 (Xi UMa / Alula Australis) is recovered from the HYG HR 4375 / HD 98231 row, whose HIP field is blank. Four further HYG constellation abbreviations disagree with the actual J2000 coordinate's IAU B1875 region; the generator corrects those display labels from `astronomy-engine`'s independently implemented boundary lookup. The generator validates source checksums, 88 figure names, all endpoint IDs, all IAU boundary owners, and duplicate IDs.
- HYG v4.1 and Stellarium `modern_iau` are CC BY-SA 4.0. IAU chart figure data is derived from the charts produced with Sky & Telescope and the IAU; the chart images are CC BY 4.0, while the machine-readable extraction source `constellation_lines_iau.dat` is GPL-3.0-or-later. The generator and the figure catalog derived from it are distributed under GPL-3.0-or-later. Boundary and star catalog data remain under CC BY-SA 4.0. See the source header and adjacent `COPYING.GPL-3.0.txt`; give chart credit to Roger Sinnott, Rick Fienberg, Alan MacRobert and Sky & Telescope.
- Sources: Stellarium project, `skycultures/modern_iau/index.json` at tag v25.4; Astronexus HYG Database v4.1, `hyg/CURRENT/hygdata_v41.csv`; Dominic Ford's `constellation-stick-figures` repository, `constellation_lines_iau.dat` at commit `f44c0220d77f38297be37da32546f9513ceb4759`. SHA-256: `8fd9bb281c425841162f8cd29bcbf71513bc1250d55287ab6dc233667539c6f2` (Stellarium), `d9f69fd86bbf90a4e4d52b4c5c53eacfa6dfc0bfdef85bfd94f095e0bebe4ebd` (HYG), and `f1c96efe972efd404c919c658bb4cdf13c96aa41b733587e9850f0277e6258a6` (IAU figure sequences).
- Regenerate with Python 3: `python scripts/build_catalog.py <hygdata_v41.csv> <modern_iau/index.json> <constellation_lines_iau.dat>`.

## Image registration

The equirectangular Milky Way panorama samples right ascension as `u = 0.25019444 − RA/24`; the 0.07° RA registration and 0.014° declination registration come from comparison with 27 OpenNGC globular-cluster centers. Six hours (90°) is near the seam and RA increases leftward. `THREE.TextureLoader` flips image rows; the effective texture coordinate is `v = 0.50007778 + Dec/180`. GPU texture coordinates use a bottom-left origin, putting the north pole at v=1.

The previous shader `u = 0.2239 − RA/24` was 9.396° from the source registration. In addition to restoring the projection direction, the sampled origin now includes a small measured image registration correction. The same J2000 orientation rotates stars, IAU boundary vertices and the Milky Way sampler.

## Verification landmarks

The 8K raster was compared against 27 globular clusters catalogued by OpenNGC. Median measured center offset after applying the fixed correction is <0.08° in RA and <0.02° in declination across 2K, 4K and 8K tiers. Cluster profiles and raster smoothing limit centroid precision. Registration is fixed and documented; none of the four texture tiers is separately stretched or warped.

The HIP positions were also cross-checked against the Yale Bright Star Catalog v5. Across the 746 chart endpoints, the median difference is 0.50 arcseconds and the 95th percentile is 1.37 arcseconds. Larger residuals concentrate in high-proper-motion stars such as HIP 71683 (Rigil Kentaurus), consistent with catalog epoch/proper-motion differences. Star positions are not individually shifted in the renderer.

## Accuracy limits

The renderer applies Astronomy Engine's J2000→horizontal matrix for a geometric horizon frame. HYG and the image do not provide a shared epoch/proper-motion solution for every pixel. Stellar proper motion, parallax, aberration, atmospheric refraction and realistic colours/brightness are not simulated. The catalog positions, IAU regions, chart figures and sampled raster are independently cross-checked, but this rendering is still not a measured telescope image.
