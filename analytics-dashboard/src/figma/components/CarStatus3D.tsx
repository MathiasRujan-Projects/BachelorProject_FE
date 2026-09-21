import { useEffect, useRef } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { damageLevel, tyreTempLevel } from "../thresholds";
import type { CarPartId, CarStatus } from "../types";

const MESH_EXACT: Record<CarPartId, string[]> = {
  frontWing: ["Object_127", "Object_165", "Object_168", "Object_351"],
  rearWing: ["Object_35", "Object_37", "Object_106", "Object_108", "Object_342", "Object_344"],
  tyreFL: ["Object_8", "Object_11", "Object_89", "Object_91", "Object_93"],
  tyreFR: ["Object_63", "Object_65", "Object_67", "Object_393"],
  tyreRL: ["Object_119"],
  tyreRR: ["Object_139", "Object_141", "Object_143", "Object_354", "Object_401"],
};

const GLB_CANDIDATES = [
  "/pitwall/fia_f1_2026_car.glb",
  "/3dModel/fia_f1_2026_car.glb",
  "/models/fia_f1_2026_car.glb",
];

const COLOR = {
  normal: new THREE.Color(0x18d35a),
  warning: new THREE.Color(0xffd23f),
  alert: new THREE.Color(0xfb923c),
  critical: new THREE.Color(0xff1e2d),
  hover: new THREE.Color(0x6c9eff),
};

function conditionColor(part: CarPartId, car: CarStatus): THREE.Color {
  if (part === "frontWing") return COLOR[damageLevel(car.frontWing.damagePct, "wing")];
  if (part === "rearWing") return COLOR[damageLevel(car.rearWing.damagePct, "wing")];
  const tyre = part === "tyreFL" ? car.tyres.FL : part === "tyreFR" ? car.tyres.FR : part === "tyreRL" ? car.tyres.RL : car.tyres.RR;
  return COLOR[tyreTempLevel(tyre.surfaceTempC)];
}

async function findGlb(): Promise<string | null> {
  for (const url of GLB_CANDIDATES) {
    try {
      const r = await fetch(url, { method: "HEAD" });
      if (r.ok) return url;
    } catch {
      /* try next */
    }
  }
  return null;
}

export function CarStatus3D({
  car,
  selected,
  onSelect,
}: {
  car: CarStatus;
  selected: CarPartId | null;
  onSelect: (id: CarPartId | null) => void;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const statusRef = useRef<HTMLParagraphElement>(null);
  const selectedRef = useRef(selected);
  const carRef = useRef(car);
  const onSelectRef = useRef(onSelect);
  selectedRef.current = selected;
  carRef.current = car;
  onSelectRef.current = onSelect;

  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;

    const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: false });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setClearColor(0x0c0e12);
    renderer.shadowMap.enabled = true;

    const scene = new THREE.Scene();
    scene.add(new THREE.AmbientLight(0xffffff, 0.72));
    const key = new THREE.DirectionalLight(0xffffff, 2.35);
    key.position.set(2.2, 11, 6.5);
    scene.add(key);
    const fill = new THREE.DirectionalLight(0xa8b8ff, 0.55);
    fill.position.set(-6, 4, -2);
    scene.add(fill);
    const rim = new THREE.DirectionalLight(0xff6644, 0.38);
    rim.position.set(0, -2, -7);
    scene.add(rim);
    const ground = new THREE.DirectionalLight(0xffffff, 0.25);
    ground.position.set(0, -8, 2);
    scene.add(ground);

    const camera = new THREE.PerspectiveCamera(28, 1, 0.01, 500);
    const controls = new OrbitControls(camera, canvas);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.enablePan = false;
    controls.minPolarAngle = Math.PI * 0.16;
    controls.maxPolarAngle = Math.PI * 0.44;
    controls.minAzimuthAngle = -Math.PI * 0.5;
    controls.maxAzimuthAngle = Math.PI * 0.5;
    controls.minDistance = 1.4;
    controls.maxDistance = 8;
    controls.autoRotate = false;

    const raycaster = new THREE.Raycaster();
    const pointer = new THREE.Vector2();
    const meshByPart: Record<string, THREE.Mesh[]> = {};
    const meshToPart = new Map<THREE.Mesh, CarPartId>();
    let hover: CarPartId | null = null;
    let homePos = new THREE.Vector3();
    let homeTarget = new THREE.Vector3();
    let disposed = false;
    let anim = 0;

    const resize = () => {
      const w = wrap.clientWidth || 400;
      const h = wrap.clientHeight || 320;
      renderer.setSize(w, h, false);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    };
    const ro = new ResizeObserver(resize);
    ro.observe(wrap);
    resize();

    const setEmissive = (mesh: THREE.Mesh, color: THREE.Color, intensity: number) => {
      const apply = (mat: THREE.Material) => {
        const m = mat as THREE.MeshStandardMaterial;
        if (m.emissive) {
          m.emissive.copy(color);
          m.emissiveIntensity = intensity;
          m.needsUpdate = true;
        }
      };
      if (Array.isArray(mesh.material)) mesh.material.forEach(apply);
      else apply(mesh.material);
    };

    const paint = () => {
      const carNow = carRef.current;
      const selectedNow = selectedRef.current;
      for (const [part, meshes] of Object.entries(meshByPart)) {
        const id = part as CarPartId;
        const color =
          hover === id || selectedNow === id ? COLOR.hover : conditionColor(id, carNow);
        const intensity = hover === id || selectedNow === id ? 0.85 : 0.42;
        for (const mesh of meshes) {
          setEmissive(mesh, color, intensity);
        }
      }
    };

    const pick = (ev: MouseEvent): CarPartId | null => {
      const rect = canvas.getBoundingClientRect();
      pointer.x = ((ev.clientX - rect.left) / rect.width) * 2 - 1;
      pointer.y = -((ev.clientY - rect.top) / rect.height) * 2 + 1;
      raycaster.setFromCamera(pointer, camera);
      const hits = raycaster.intersectObjects([...meshToPart.keys()], false);
      if (!hits.length) return null;
      return meshToPart.get(hits[0].object as THREE.Mesh) ?? null;
    };

    const onMove = (ev: PointerEvent) => {
      const next = pick(ev);
      if (next !== hover) {
        hover = next;
        paint();
      }
      canvas.style.cursor = next ? "pointer" : "grab";
    };
    const onClick = (ev: MouseEvent) => {
      const next = pick(ev);
      onSelectRef.current(next);
    };

    canvas.addEventListener("pointermove", onMove);
    canvas.addEventListener("click", onClick);

    const loop = () => {
      anim = requestAnimationFrame(loop);
      controls.update();
      renderer.render(scene, camera);
    };
    loop();

    const resetBtn = wrap.querySelector<HTMLButtonElement>("[data-reset-cam]");
    const resetCam = () => {
      camera.position.copy(homePos);
      controls.target.copy(homeTarget);
      controls.update();
    };
    resetBtn?.addEventListener("click", resetCam);

    (async () => {
      if (statusRef.current) statusRef.current.textContent = "Loading 2026 F1 car…";
      const url = await findGlb();
      if (disposed) return;
      if (!url) {
        if (statusRef.current) statusRef.current.textContent = "Place fia_f1_2026_car.glb in Frontend/pitwall/";
        return;
      }
      const loader = new GLTFLoader();
      loader.load(
        url,
        (gltf) => {
          if (disposed) return;
          gltf.scene.name = "__f1car";
          scene.add(gltf.scene);
          gltf.scene.traverse((obj) => {
            if (!(obj as THREE.Mesh).isMesh) return;
            const mesh = obj as THREE.Mesh;
            mesh.material = Array.isArray(mesh.material)
              ? mesh.material.map((m) => m.clone())
              : mesh.material.clone();
          });
          const byName = new Map<string, THREE.Mesh>();
          gltf.scene.traverse((obj) => {
            if ((obj as THREE.Mesh).isMesh) byName.set(obj.name, obj as THREE.Mesh);
          });
          (Object.keys(MESH_EXACT) as CarPartId[]).forEach((part) => {
            meshByPart[part] = MESH_EXACT[part].map((n) => byName.get(n)).filter(Boolean) as THREE.Mesh[];
            meshByPart[part].forEach((m) => meshToPart.set(m, part));
          });
          const box = new THREE.Box3().setFromObject(gltf.scene);
          const center = box.getCenter(new THREE.Vector3());
          const size = box.getSize(new THREE.Vector3());
          const maxDim = Math.max(size.x, size.y, size.z);
          const dist = (maxDim / (2 * Math.tan((camera.fov * Math.PI) / 180 / 2))) * 0.92;
          camera.position.set(center.x + dist * 0.22, center.y + dist * 0.82, center.z + dist * 0.46);
          controls.target.set(center.x, center.y + size.y * 0.02, center.z);
          controls.minDistance = dist * 0.72;
          controls.maxDistance = dist * 1.7;
          camera.near = dist / 250;
          camera.far = dist * 80;
          camera.updateProjectionMatrix();
          controls.update();
          homePos = camera.position.clone();
          homeTarget = controls.target.clone();
          paint();
          if (statusRef.current) statusRef.current.hidden = true;
        },
        undefined,
        () => {
          if (statusRef.current) statusRef.current.textContent = "Could not load 2026 car model.";
        },
      );
    })();

    const paintTimer = window.setInterval(paint, 400);

    return () => {
      disposed = true;
      window.clearInterval(paintTimer);
      cancelAnimationFrame(anim);
      ro.disconnect();
      canvas.removeEventListener("pointermove", onMove);
      canvas.removeEventListener("click", onClick);
      resetBtn?.removeEventListener("click", resetCam);
      controls.dispose();
      renderer.dispose();
    };
  }, []);

  return (
    <div className="figma-car3d" ref={wrapRef}>
      <canvas ref={canvasRef} />
      <p className="figma-car3d__status" ref={statusRef}>
        Loading 3D model…
      </p>
      <button type="button" className="figma-car3d__reset" data-reset-cam>
        Reset camera
      </button>
    </div>
  );
}
