import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { journeyGeometry, type JourneyMapLayout } from './mapGeometry';
import { createJourneyExtension, createJourneyPath, roadSurfaceHeight } from './JourneyPath3D';
import type { Stage } from '../../types';

export interface MapScene {
  focus: (id: Stage) => void;
  zoom: (factor: number) => void;
  rotate: (angle: number) => void;
  reset: () => void;
  update: (loop: boolean) => void;
  dispose: () => void;
}
export type MapPositions = Record<number, { x: number; y: number; visible: boolean }>;

const minZoom = 0.65;
const maxZoom = 1.7;

function release(object: THREE.Object3D) {
  object.traverse((node) => {
    const mesh = node as THREE.Mesh;
    mesh.geometry?.dispose();
    const materials = Array.isArray(mesh.material)
      ? mesh.material
      : mesh.material
        ? [mesh.material]
        : [];
    materials.forEach((m) => m.dispose());
  });
}

/** The road uses fixed symbolic points and a boolean indicator for a documented extension. */
export function createTunisiaScene(
  host: HTMLElement,
  onProject: (p: MapPositions) => void,
  onFailure: () => void,
  layout: JourneyMapLayout,
): MapScene {
  const { points, extension: extensionCurve, surface } = journeyGeometry(layout);
  const fitPoints = [...surface, ...extensionCurve];
  const initialPosition = layout === 'horizontal' ? new THREE.Vector3(0, 11, 9) : new THREE.Vector3(0, 18, 6.5);
  const renderer = new THREE.WebGLRenderer({
    antialias: true,
    alpha: true,
    powerPreference: 'low-power',
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.setClearColor(0x000000, 0);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.domElement.setAttribute('aria-hidden', 'true');
  host.append(renderer.domElement);
  const scene = new THREE.Scene();
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 64);
  camera.position.copy(initialPosition);
  const controls = new OrbitControls(camera, renderer.domElement);
  controls.enableDamping = false;
  controls.enablePan = false;
  controls.minZoom = minZoom;
  controls.maxZoom = maxZoom;
  controls.minPolarAngle = 0.15;
  controls.maxPolarAngle = Math.PI / 2.35;
  controls.update();
  const fitCamera = new THREE.OrthographicCamera();
  fitCamera.position.copy(initialPosition);
  fitCamera.lookAt(0, 0, 0);
  fitCamera.updateMatrixWorld();

  scene.add(new THREE.HemisphereLight('#f1faff', '#a2b3c0', 1.45));
  const sun = new THREE.DirectionalLight('#fff5e7', 1.45);
  sun.position.set(-4, 10, 5);
  sun.castShadow = true;
  sun.shadow.mapSize.set(1024, 1024);
  sun.shadow.camera.left = -12;
  sun.shadow.camera.right = 12;
  sun.shadow.camera.top = 7;
  sun.shadow.camera.bottom = -7;
  sun.shadow.normalBias = 0.04;
  scene.add(sun);
  const ground = new THREE.Mesh(
    new THREE.PlaneGeometry(26, 26),
    new THREE.ShadowMaterial({ opacity: 0.17 }),
  );
  ground.rotation.x = -Math.PI / 2;
  ground.position.y = -0.12;
  ground.receiveShadow = true;
  scene.add(ground);

  const extension = createJourneyExtension(layout);
  extension.visible = false;
  const road = new THREE.Group();
  road.add(createJourneyPath(layout), extension);
  scene.add(road);

  let frame = 0;
  let animation = 0;
  let disposed = false;
  const projected = new THREE.Vector3();
  function project(id: Stage) {
    const [x, z] = points[id];
    return projected.set(x, roadSurfaceHeight + (layout === 'horizontal' ? 0.18 : 0), z).project(camera);
  }
  function render() {
    frame = 0;
    if (disposed) return;
    renderer.render(scene, camera);
    const positions: MapPositions = {};
    for (let id = 1; id <= 5; id++) {
      const { x, y, z } = project(id as Stage);
      positions[id] = {
        x: (x + 1) * 50,
        y: (1 - y) * 50,
        visible: z > -1 && z < 1 && Math.abs(x) < 1.15 && Math.abs(y) < 1.15,
      };
    }
    onProject(positions);
  }
  const invalidate = () => {
    if (!frame && !disposed) frame = requestAnimationFrame(render);
  };
  controls.addEventListener('change', invalidate);
  controls.addEventListener('start', () => cancelAnimationFrame(animation));

  function resize() {
    const width = host.clientWidth;
    const height = host.clientHeight;
    if (!width || !height) return;
    const aspect = width / height;
    let horizontal = 0;
    let vertical = 0;
    for (const [x, z] of fitPoints) {
      projected.set(x, roadSurfaceHeight, z).applyMatrix4(fitCamera.matrixWorldInverse);
      horizontal = Math.max(horizontal, Math.abs(projected.x));
      vertical = Math.max(vertical, Math.abs(projected.y));
    }
    const halfHeight = Math.max((horizontal + 0.45) / (aspect * 0.95), (vertical + 0.45) / 0.85);
    camera.left = -halfHeight * aspect;
    camera.right = halfHeight * aspect;
    camera.top = halfHeight;
    camera.bottom = -halfHeight;
    camera.updateProjectionMatrix();
    renderer.setSize(width, height);
    invalidate();
  }
  const observer = new ResizeObserver(resize);
  observer.observe(host);
  resize();

  const lost = (event: Event) => {
    event.preventDefault();
    if (!disposed) onFailure();
  };
  renderer.domElement.addEventListener('webglcontextlost', lost);

  function reset() {
    cancelAnimationFrame(animation);
    const start = performance.now();
    const oldPosition = camera.position.clone();
    const oldTarget = controls.target.clone();
    const oldZoom = camera.zoom;
    const origin = new THREE.Vector3();
    const duration = window.matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 500;
    function tick(now: number) {
      if (disposed) return;
      const progress = duration ? Math.min(1, (now - start) / duration) : 1;
      const ease = 1 - Math.pow(1 - progress, 3);
      camera.position.lerpVectors(oldPosition, initialPosition, ease);
      controls.target.lerpVectors(oldTarget, origin, ease);
      camera.zoom = THREE.MathUtils.lerp(oldZoom, 1, ease);
      camera.updateProjectionMatrix();
      controls.update();
      invalidate();
      if (progress < 1) animation = requestAnimationFrame(tick);
    }
    animation = requestAnimationFrame(tick);
  }

  return {
    focus(id) {
      const { x, y } = project(id);
      if (Math.abs(x) > 0.91 || Math.abs(y) > 0.9) reset();
    },
    zoom(factor) {
      cancelAnimationFrame(animation);
      camera.zoom = THREE.MathUtils.clamp(camera.zoom / factor, minZoom, maxZoom);
      camera.updateProjectionMatrix();
      controls.update();
      invalidate();
    },
    rotate(angle) {
      cancelAnimationFrame(animation);
      const offset = camera.position.clone().sub(controls.target);
      offset.applyAxisAngle(new THREE.Vector3(0, 1, 0), angle);
      camera.position.copy(offset.add(controls.target));
      controls.update();
      invalidate();
    },
    reset,
    update(loop) {
      extension.visible = loop;
      invalidate();
    },
    dispose() {
      disposed = true;
      cancelAnimationFrame(frame);
      cancelAnimationFrame(animation);
      observer.disconnect();
      renderer.domElement.removeEventListener('webglcontextlost', lost);
      controls.dispose();
      release(scene);
      sun.shadow.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer.domElement.remove();
    },
  };
}
