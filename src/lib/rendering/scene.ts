import * as THREE from "three";
import type { QualitySettings } from "./quality";
import type { ConstellationDefinition, StarRecord } from "@/types/astronomy";
import { createSky, type SkyHandle, type SkyOptions } from "./sky";
import type { MilkyWayTier } from "./milkyWayTexture";
import { createOcean, type OceanHandle } from "./ocean";

export type SceneHandle = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  renderer: THREE.WebGLRenderer;
  updateConstellation: (id: string) => void;
  setConstellationBoundariesVisible: (visible: boolean) => void;
  orient: SkyHandle["orient"];
  setMilkyWayTarget: (target: MilkyWayTier | "auto") => void;
  updateClouds: (density: number, elevation: number, coverage: number, offset?: { x: number; y: number }) => void;
  setWaveMode: (mode: number) => void;
  render: (elapsed: number) => void;
  dispose: () => void;
};

export function createScene(
  canvas: HTMLCanvasElement,
  quality: QualitySettings,
  stars: StarRecord[] = [],
  constellations: ConstellationDefinition[] = [],
  selectedConstellationId = "",
  initialWaveMode = 1.0,
  initialOrientation?: THREE.Matrix4,
  skyOptions?: SkyOptions,
): SceneHandle {
  const renderer = new THREE.WebGLRenderer({
    canvas,
    antialias: quality.maxPixelRatio > 1,
    alpha: false,
    powerPreference: "high-performance",
  });

  const pixelRatio = Math.min(
    typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1,
    quality.maxPixelRatio,
  );
  renderer.setPixelRatio(pixelRatio);
  renderer.setSize(canvas.clientWidth || window.innerWidth, canvas.clientHeight || window.innerHeight, false);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.12;
  renderer.localClippingEnabled = true;

  renderer.debug.onShaderError = (gl, program, vertex, fragment) => {
    throw new Error(
      [
        "Star Sea shader compilation failed.",
        gl.getProgramInfoLog(program),
        gl.getShaderInfoLog(vertex),
        gl.getShaderInfoLog(fragment),
      ]
        .filter(Boolean)
        .join("\n"),
    );
  };

  const scene = new THREE.Scene();
  scene.background = new THREE.Color("#02040a");

  // Perspective camera matching astrophotography composition (~62 deg FOV)
  const aspect = (canvas.clientWidth || window.innerWidth) / Math.max(canvas.clientHeight || window.innerHeight, 1);
  const camera = new THREE.PerspectiveCamera(62, aspect, 0.1, 50000);
  camera.position.set(0, 0, 0);
  // Default look direction: camera tilted up towards the starry sky (sky takes ~75-80% of screen)
  camera.lookAt(0, 0.28, -1);

  // 1. Sky & Celestial Layer
  const sky: SkyHandle = createSky(
    stars,
    constellations,
    selectedConstellationId,
    initialOrientation,
    {
      maxAnisotropy: renderer.capabilities.getMaxAnisotropy(),
      maxTextureSize: renderer.capabilities.maxTextureSize,
      onMilkyWayProgress: skyOptions?.onMilkyWayProgress,
    },
  );
  scene.add(sky.skyDome);
  scene.add(sky.starPoints);
  scene.add(sky.constellationLines);
  scene.add(sky.selectedLines);
  scene.add(sky.constellationBoundaries);
  scene.add(sky.selectedBoundaries);
  sky.selectedLines.name = "selected-constellation-lines";
  sky.selectedBoundaries.name = "selected-constellation-boundaries";

  // 2. Physical Ocean Surface (Planar Reflector)
  const ocean: OceanHandle = createOcean(quality);
  ocean.setWaveMode(initialWaveMode);
  scene.add(ocean.mesh);

  const updateConstellation = (id: string) => {
    sky.updateConstellations(id);
  };

  const setConstellationBoundariesVisible = (visible: boolean) => {
    sky.constellationBoundaries.visible = visible;
    sky.selectedBoundaries.visible = visible;
  };

  const setMilkyWayTarget = (target: MilkyWayTier | "auto") => {
    sky.setMilkyWayTarget(target);
  };

  const updateClouds = (density: number, elevation: number, coverage: number, offset?: { x: number; y: number }) => {
    sky.updateClouds(density, elevation, coverage, offset);
  };

  const setWaveMode = (mode: number) => {
    ocean.setWaveMode(mode);
  };

  const render = (elapsed: number) => {
    sky.update(elapsed);
    ocean.update(elapsed, camera);
    renderer.render(scene, camera);
  };

  const dispose = () => {
    sky.dispose();
    ocean.dispose();
    renderer.dispose();
  };

  return {
    scene,
    camera,
    renderer,
    orient: sky.orient,
    updateConstellation,
    setConstellationBoundariesVisible,
    setMilkyWayTarget,
    updateClouds,
    setWaveMode,
    render,
    dispose,
  };
}
