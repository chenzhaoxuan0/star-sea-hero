# Astronomy data and coordinate checks

## The sky frame

- Stellarium's modern sky culture supplies the 88 constellation figure sequences. Each line is an ordered HIP sequence; adjacent HIP identifiers form line segments. IAU boundaries define membership, not a single mandatory stick figure. HYG v4.1 `con` therefore records the IAU constellation even when a traditional figure endpoint belongs to a neighbouring constellation.
- The HYG v4.1 CSV contains 117,951 HIP records. The 88 modern figures have 710 unique HIP endpoints. The displayed magnitude ≤ 6.5 catalog plus any fainter figure endpoints produces 8,872 unique stars. The generator checks SHA-256 digests before accepting inputs and rejects any absent or duplicate HIP. Retaining the complete magnitude-filtered catalog keeps line endpoints consistent for every view.
- Stellarium modern culture text/data and HYG v4.1 data are licensed CC BY-SA 4.0. The generated `figures.json` and `hip.json` data are distributed under the same license. Stellarium's modern-culture text also requests attribution to its authors, the Stellarium team; HYG credits David Nash (Astronexus). The program and UI remain under the repository's MIT license. The root MIT license does not replace the catalog data licenses.
- Sources: Stellarium project, `skycultures/modern/index.json` at tag v25.4; Astronexus HYG Database v4.1, `hyg/CURRENT/hygdata_v41.csv`. SHA-256: `9ed2143eb38767e9e6f19ed06a330ee2e164dfe5d350b2a5bd917b7d68b78374` and `d9f69fd86bbf90a4e4d52b4c5c53eacfa6dfc0bfdef85bfd94f095e0bebe4ebd`.
- Regenerate with Python 3: `python scripts/build_catalog.py <hygdata_v41.csv> <modern/index.json>`.

## Image registration

The local 8192×4096 equirectangular Milky Way panorama encodes right ascension as `u = 0.25 − RA/24`; six hours (90°) is at the seam and RA increases leftward. It encodes declination as `v = 0.5 − Dec/180`; `THREE.TextureLoader` flips the image rows on upload. GPU and render-target texture coordinates use a bottom-left origin, so the shader's effective pre-upload sampling is `v = 0.5 + Dec/180`. This compensating vertical sign is required for northern and southern landmarks to land in the right hemisphere.

The shader's previous `u = 0.2239 − RA/24` displaced every star by 0.0261 turns, or 9.396° (and sampled opposite the increasing-RA direction). Replacing `0.2239` with `0.25` restores the panorama seam to RA 6h. Constellation geometry and the panorama now use the same rotation matrix.

## Verification landmarks

On the 8K image, inspect the center of known catalogue clusters and nebulae using the formula above. Relevant J2000 coordinates: ω Centauri RA 13h26m47s, Dec −47°28′; 47 Tucanae 00h24m05s, −72°05′; M13 16h41m42s, +36°28′; M22 18h36m24s, −23°54′; Lagoon Nebula 18h03m37s, −24°23′. The Milky Way raster landmarks are diffuse and are useful for spotting large orientation errors; precise registration is established by the shared RA/Dec projection and reference stars, not by measuring a few nebula centroids.

## Accuracy limits

HYG's HIP positions are mean J2000. The renderer applies Astronomy Engine's J2000→horizontal matrix, including precession/nutation, for one consistent, geometric (unrefracted) horizon frame; the legacy apparent refraction path is intentionally avoided because the panorama depicts vacuum directions. Proper motion, parallax, aberration, extinction, and realistic star colours/brightness are not modeled. Familiar star figures and sky orientation can be registered and internally consistent; the deliberately exaggerated appearance still needs external user acceptance before the display should be called an accurate sky map.
