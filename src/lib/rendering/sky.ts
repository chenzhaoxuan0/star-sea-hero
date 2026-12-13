import * as THREE from "three";
import { SkyShader } from "./shaders/skyShader";
import { equatorialVector } from "@/lib/astronomy/coordinates";
import { IAU_BOUNDARIES } from "@/lib/astronomy/iauBoundaries";
import {
  chooseMilkyWayLadder,
  loadMilkyWayTexture,
  readNetworkHints,
  shouldClimbToTier,
  type MilkyWayProgress,
  type MilkyWayTier,
} from "./milkyWayTexture";
import type { ConstellationDefinition, StarRecord } from "@/types/astronomy";

const IAU_BOUNDARIES_BY_ID = new Map(IAU_BOUNDARIES.map((edge) => [edge.id, edge]));

export type SkyOptions = {
  /** Upper bound reported by the GL implementation, used to cap anisotropy. */
  maxAnisotropy?: number;
  /** Upper bound reported by the GL implementation, used to cap texture size. */
  maxTextureSize?: number;
  onMilkyWayProgress?: (progress: MilkyWayProgress) => void;
};

export type SkyHandle = {
  skyDome: THREE.Mesh;
  starPoints: THREE.Points;
  constellationLines: THREE.LineSegments;
  selectedLines: THREE.LineSegments;
  constellationBoundaries: THREE.LineSegments;
  selectedBoundaries: THREE.LineSegments;
  update: (elapsed: number) => void;
  updateConstellations: (selectedId: string) => void;
  orient: (equatorialToWorld: THREE.Matrix4) => void;
  /**
   * Re-run the panorama ladder. A concrete tier is treated as an explicit request and
   * bypasses the measured-throughput gate; "auto" restores the adaptive behaviour.
   */
  setMilkyWayTarget: (target: MilkyWayTier | "auto") => void;
  updateClouds: (density: number, elevation: number, coverage: number, offset?: { x: number; y: number }) => void;
  dispose: () => void;
};

export function createSky(
  stars: StarRecord[],
  constellations: ConstellationDefinition[] = [],
  initialSelectedId = "",
  initialOrientation = new THREE.Matrix4(),
  options?: SkyOptions,
): SkyHandle {
  // 1. Sky Dome Mesh with smooth celestial curvature
  const skyGeometry = new THREE.SphereGeometry(500, 64, 48);

  const skyMaterial = new THREE.ShaderMaterial({
    vertexShader: SkyShader.vertexShader,
    fragmentShader: SkyShader.fragmentShader,
    uniforms: THREE.UniformsUtils.clone(SkyShader.uniforms),
    side: THREE.BackSide,
    depthWrite: false,
    depthTest: false,
  });

  // Astrophotography Milky Way panorama, delivered progressively.
  // The smallest encode lands almost immediately so the galaxy is never missing, then
  // each larger encode is bound as it arrives. Nothing here blocks scene construction:
  // the dome renders stars and gradient while the panorama streams in behind them.
  let milkyWayTexture: THREE.Texture | null = null;
  let milkyWayDisposed = false;
  // Bumped whenever a new run supersedes the previous one, so a late-arriving texture
  // from an abandoned run is discarded instead of replacing a newer one.
  let milkyWayRunId = 0;
  // "auto" lets the ladder stop where the measured link speed says it should; a concrete
  // tier is a user request to go at least that sharp, and the gate is bypassed.
  let milkyWayTarget: MilkyWayTier | "auto" = "auto";

  const bindMilkyWayTexture = (texture: THREE.Texture) => {
    const previous = milkyWayTexture;
    milkyWayTexture = texture;
    skyMaterial.uniforms.uMilkyWayMap.value = texture;
    previous?.dispose();
  };

  const startMilkyWayLadder = () => {
    const runId = (milkyWayRunId += 1);
    const forced = milkyWayTarget;
    const ladder = chooseMilkyWayLadder({
      viewportWidth: typeof window !== "undefined" ? window.innerWidth : 1920,
      maxTextureSize: options?.maxTextureSize ?? 4096,
      hints: readNetworkHints(),
      forcedTier: forced === "auto" ? undefined : forced,
    });

    // Throughput sample for the rung just finished. Only bandwidth-dominated transfers
    // are usable; shouldClimbToTier ignores anything smaller. Browser-reported link
    // estimates are cold and unreliable at first load, so measured bytes are the only
    // trustworthy input here.
    let sampleBytes = 0;
    let sampleMs = 0;

    void (async () => {
      for (let index = 0; index < ladder.length; index += 1) {
        if (milkyWayDisposed || runId !== milkyWayRunId) return;
        const tier = ladder[index];
        const nextTier = ladder[index + 1];

        if (
          forced === "auto" &&
          nextTier &&
          !shouldClimbToTier({ nextTier, bytesSoFar: sampleBytes, msSoFar: sampleMs })
        ) {
          // The link is not delivering fast enough to make the next encode feel like an
          // improvement. Keep what is on screen instead of stalling behind a 7 MB wait.
          return;
        }

        const startedAt = performance.now();
        try {
          const { texture, bytes } = await loadMilkyWayTexture(tier, {
            maxAnisotropy: options?.maxAnisotropy ?? 1,
            onProgress: options?.onMilkyWayProgress,
          });
          if (milkyWayDisposed || runId !== milkyWayRunId) {
            texture.dispose();
            return;
          }
          bindMilkyWayTexture(texture);
          // Measure this rung alone. A cumulative rate would be dominated by the latency
          // of the tiny leading encodes and would report a hopelessly slow link.
          sampleBytes = bytes;
          sampleMs = performance.now() - startedAt;
        } catch (error) {
          // A failed tier is not fatal: keep whatever lower-resolution encode is already
          // on screen and stop climbing rather than retrying into a dead end.
          console.warn(`Star Sea: Milky Way ${tier} texture failed to load.`, error);
          return;
        }
      }
    })();
  };

  const setMilkyWayTarget = (target: MilkyWayTier | "auto") => {
    milkyWayTarget = target;
    startMilkyWayLadder();
  };

  startMilkyWayLadder();

  const skyDome = new THREE.Mesh(skyGeometry, skyMaterial);

  // All geometry stays in the same J2000 frame. Time changes only rotate
  // three objects, without cycling buffers as stars cross the horizon.
  const index = new Map(stars.map((star, i) => [star.id, i]));
  const positions = new Float32Array(stars.length * 3);
  const colors = new Float32Array(stars.length * 3);
  const sizes = new Float32Array(stars.length);
  const twinkles = new Float32Array(stars.length * 2);
  const isBright = new Float32Array(stars.length);
  const color = new THREE.Color();
  stars.forEach((star, i) => {
    const v = equatorialVector(star);
    positions.set([v.x * 420, v.y * 420, v.z * 420], i * 3);
    twinkles[i * 2] = 1.5 + Math.random();
    twinkles[i * 2 + 1] = Math.random() * Math.PI * 2;
  });

  const starGeometry = new THREE.BufferGeometry();
  starGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  starGeometry.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  starGeometry.setAttribute("size", new THREE.BufferAttribute(sizes, 1));
  starGeometry.setAttribute("twinkle", new THREE.BufferAttribute(twinkles, 2));
  starGeometry.setAttribute("isBright", new THREE.BufferAttribute(isBright, 1));

  const starMaterial = new THREE.ShaderMaterial({
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending,
    vertexColors: true,
    uniforms: {
      time: { value: 0 },
      pixelRatio: { value: Math.min(typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1, 2.0) },
    },
    vertexShader: `
      attribute float size;
      attribute vec2 twinkle;
      attribute float isBright;

      uniform float time;
      uniform float pixelRatio;

      varying vec3 vColor;
      varying float vAlpha;
      varying float vIsBright;
      varying float vAltitude;

      void main() {
        vColor = color;
        vIsBright = isBright;
        vAltitude = (modelMatrix * vec4(position, 1.0)).y;

        // Strictly occlude any star below the sea level horizon (vAltitude <= 0.0)
        // Discard immediately before rasterization by moving outside clip space
        if (vAltitude <= 0.0) {
          gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
          return;
        }

        // Twinkle calculation
        float freq = twinkle.x + 4.5 * (1.0 - vAltitude / 420.0);
        float phase = twinkle.y;
        float tw = 0.75 + 0.25 * sin(time * freq + phase) + 0.12 * cos(time * freq * 1.5 + phase * 0.7);
        vAlpha = clamp(tw, 0.3, 1.3);

        // Soft celestial extinction as stars set into the sea surface (0.0 to 3.5 altitude units)
        float horizonExtinction = smoothstep(0.0, 3.5, vAltitude);
        vAlpha *= horizonExtinction;

        vec4 mvPosition = modelViewMatrix * vec4(position, 1.0);
        gl_PointSize = size * pixelRatio * (vAlpha * 0.3 + 0.7);
        gl_Position = projectionMatrix * mvPosition;
      }
    `,
    fragmentShader: `
      varying vec3 vColor;
      varying float vAlpha;
      varying float vIsBright;
      varying float vAltitude;

      void main() {
        // Discard any star fragment below the water line
        if (vAltitude <= 0.0) discard;

        vec2 p = gl_PointCoord - vec2(0.5);
        float d = length(p);

        if (d > 0.5) discard;

        // Smooth circular antialiased falloff
        float circle = 1.0 - smoothstep(0.28, 0.50, d);
        // Soft glowing gaussian core
        float core = exp(-d * d * 16.0);
        float intensity = core * circle * 1.6;

        // 4-point cross diffraction spikes and radiant halo for bright hero stars
        if (vIsBright > 0.5) {
          float spikeH = max(0.0, 1.0 - abs(p.y) * 16.0) * max(0.0, 1.0 - abs(p.x) * 2.0);
          float spikeV = max(0.0, 1.0 - abs(p.x) * 16.0) * max(0.0, 1.0 - abs(p.y) * 2.0);
          float halo = exp(-d * 3.5) * 0.5;
          intensity += (spikeH + spikeV) * 0.8 + halo;
        }

        vec3 rgb = vColor * intensity * vAlpha;
        gl_FragColor = vec4(rgb, clamp(intensity * vAlpha, 0.0, 1.0));
      }
    `,
  });

  const starPoints = new THREE.Points(starGeometry, starMaterial);

  const boundaryPositions = new Float32Array(
    IAU_BOUNDARIES.reduce((total, edge) => total + edge.positions.length, 0),
  );
  const boundaryIndexById = new Map<string, number>();
  let boundaryFloatOffset = 0;
  for (const edge of IAU_BOUNDARIES) {
    boundaryIndexById.set(edge.id, boundaryFloatOffset / 3);
    boundaryPositions.set(edge.positions, boundaryFloatOffset);
    boundaryFloatOffset += edge.positions.length;
  }
  const boundaryGeometry = new THREE.BufferGeometry();
  boundaryGeometry.setAttribute(
    "position",
    new THREE.BufferAttribute(boundaryPositions, 3),
  );

  // Reuse the actual star vertices. Three clips crossing segments in world
  // space, even when one endpoint is far below the horizon.
  const horizon = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  function lines(selected: boolean, source: THREE.BufferGeometry, opacity: number) {
    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute("position", source.getAttribute("position"));
    const material = new THREE.LineBasicMaterial({
      color: selected ? "#00f0ff" : "#7faac9",
      transparent: true,
      opacity,
      depthWrite: false,
      depthTest: false,
      clippingPlanes: [horizon],
    });
    return new THREE.LineSegments(geometry, material);
  }
  const constellationBoundaries = lines(false, boundaryGeometry, 0.13);
  const selectedBoundaries = lines(true, boundaryGeometry, 0.7);
  constellationBoundaries.visible = false;
  selectedBoundaries.visible = false;
  const constellationLines = lines(false, starGeometry, 0.24);
  const selectedLines = lines(true, starGeometry, 1);
  constellationBoundaries.renderOrder = 70;
  constellationLines.renderOrder = 80;
  starPoints.renderOrder = 90;
  selectedLines.renderOrder = 100;
  selectedBoundaries.renderOrder = 110;
  const objects = [
    starPoints,
    constellationLines,
    selectedLines,
    constellationBoundaries,
    selectedBoundaries,
  ];
  for (const object of objects) {
    object.matrixAutoUpdate = false;
    object.frustumCulled = false;
  }

  const orient = (equatorialToWorld: THREE.Matrix4) => {
    for (const object of objects) {
      object.matrix.copy(equatorialToWorld);
      object.matrixWorldNeedsUpdate = true;
    }
    // The panorama needs the inverse rotation, from world ray back to J2000.
    skyMaterial.uniforms.milkyWayMatrix.value.copy(equatorialToWorld).transpose();
  };
  orient(initialOrientation);

  const updateConstellations = (selectedId: string) => {
    const normal: number[] = [];
    const selected: number[] = [];
    const normalBoundary: number[] = [];
    const selectedBoundary: number[] = [];
    const selectedBoundaryIds = new Set<string>();
    for (const c of constellations) {
      const isSelected = c.id === selectedId;
      const destination = isSelected ? selected : normal;
      for (const [a, b] of c.segments) {
        destination.push(index.get(a)!, index.get(b)!);
      }
      for (const boundaryId of c.boundarySegmentIds) {
        const edge = IAU_BOUNDARIES_BY_ID.get(boundaryId);
        const firstVertex = boundaryIndexById.get(boundaryId);
        if (!edge || firstVertex === undefined) continue;
        if (isSelected) selectedBoundaryIds.add(boundaryId);
      }
    }
    for (const edge of IAU_BOUNDARIES) {
      const boundaryDestination = selectedBoundaryIds.has(edge.id) ? selectedBoundary : normalBoundary;
      const firstVertex = boundaryIndexById.get(edge.id);
      if (firstVertex === undefined) continue;
      const vertexCount = edge.positions.length / 3;
      for (let i = 1; i < vertexCount; ++i) {
        boundaryDestination.push(firstVertex + i - 1, firstVertex + i);
      }
    }
    constellationLines.geometry.setIndex(normal);
    selectedLines.geometry.setIndex(selected);
    constellationBoundaries.geometry.setIndex(normalBoundary);
    selectedBoundaries.geometry.setIndex(selectedBoundary);
    const highlighted = new Set(selected);
    stars.forEach((star, i) => {
      const active = highlighted.has(i);
      color.set(active ? "#40f5ff" : star.color).toArray(colors, i * 3);
      const size = Math.max(1.6, 5.2 - star.magnitude * 0.6);
      sizes[i] = active ? Math.max(size * 2.4, 9) : size;
      isBright[i] = active || star.magnitude < 2.2 ? 1 : 0;
    });
    for (const attr of ["size", "color", "isBright"]) {
      starGeometry.getAttribute(attr).needsUpdate = true;
    }
  };
  updateConstellations(initialSelectedId);

  const updateClouds = (
    density: number,
    elevation: number,
    coverage: number,
    offset?: { x: number; y: number },
  ) => {
    skyMaterial.uniforms.uCloudDensity.value = density;
    skyMaterial.uniforms.uCloudElevation.value = elevation;
    skyMaterial.uniforms.uCloudCoverage.value = coverage;
    if (offset) {
      skyMaterial.uniforms.uCloudOffset.value.set(offset.x, offset.y);
    }
  };

  const update = (elapsed: number) => {
    skyMaterial.uniforms.time.value = elapsed;
    starMaterial.uniforms.time.value = elapsed;
  };

  const dispose = () => {
    milkyWayDisposed = true;
    // Invalidate any in-flight run so a late texture cannot bind after teardown.
    milkyWayRunId += 1;
    milkyWayTexture?.dispose();
    milkyWayTexture = null;
    skyGeometry.dispose();
    skyMaterial.dispose();
    starGeometry.dispose();
    starMaterial.dispose();
    for (const layer of [
      constellationLines,
      selectedLines,
      constellationBoundaries,
      selectedBoundaries,
    ]) {
      layer.geometry.dispose();
      layer.material.dispose();
    }
    boundaryGeometry.dispose();
  };

  return {
    skyDome,
    starPoints,
    constellationLines,
    selectedLines,
    constellationBoundaries,
    selectedBoundaries,
    orient,
    update,
    updateConstellations,
    setMilkyWayTarget,
    updateClouds,
    dispose,
  };
}
