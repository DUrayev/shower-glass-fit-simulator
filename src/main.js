import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import { OBB } from "three/examples/jsm/math/OBB.js";
import "./styles.css";

const MM = 1;
const EPS = 0.5;
const ROTATION_ORDER = "YXZ";
const CONFIG_VERSION = 1;
const STORAGE_KEY = "carry-fit-simulator.configs.v1";

const BUILTIN_CONFIG = {
  version: CONFIG_VERSION,
  name: "Душевая",
  room: {
    width: 2750,
    depth: 2820,
    height: 3000,
    wallThickness: 36,
  },
  opening: {
    wall: "front",
    width: 700,
    height: 2300,
    offsetFromLeft: 1025,
    offsetFromFloor: 0,
  },
  object: {
    name: "Стеклянная перегородка",
    width: 1700,
    height: 2990,
    thickness: 10,
  },
  startPose: { x: 360, y: 1097, z: -1600, rx: 0, ry: 80, rz: 90 },
  goalPose: { x: 520, y: 1500, z: 1950, rx: 0, ry: 0, rz: 0 },
  scenario: {
    name: "Занос стекла в душевую",
    durationMs: 18000,
    keyframes: [
      {
        name: "Старт",
        note: "Снаружи перед проёмом",
        pose: { x: 360, y: 1097, z: -1600, rx: 0, ry: 80, rz: 90 },
      },
      {
        name: "Вход 1",
        note: "Нос стекла входит в проём",
        pose: { x: 280.4, y: 1217.3, z: -944.6, rx: 1.3, ry: 85.1, rz: 83.9 },
      },
      {
        name: "Вход 2",
        note: "Проход через 700 x 2300",
        pose: { x: 200.8, y: 1337.6, z: -289.3, rx: 3, ry: 90.1, rz: 77.8 },
      },
      {
        name: "Вход 3",
        note: "Основная часть уже внутри",
        pose: { x: 121.2, y: 1457.9, z: 366.1, rx: 5.3, ry: 94.9, rz: 72 },
      },
      {
        name: "Угол 1",
        note: "Уводим дальний край",
        pose: { x: 41.6, y: 1578.2, z: 1021.4, rx: 8.1, ry: 99.4, rz: 66.3 },
      },
      {
        name: "Угол 2",
        note: "Начинаем поднимать",
        pose: { x: 113.9, y: 1520.1, z: 1022.1, rx: 20.7, ry: 92, rz: 58.1 },
      },
      {
        name: "Угол 3",
        note: "Поворот в комнате",
        pose: { x: 160, y: 1543, z: 1108, rx: 30.1, ry: 89.8, rz: 45.3 },
      },
      {
        name: "Диагональ",
        note: "Уходим от задней стены",
        pose: { x: 133.3, y: 1489.5, z: 1288, rx: 37, ry: 63.1, rz: 24 },
      },
      {
        name: "Внутри",
        note: "Стекло целиком в комнате",
        pose: { x: -164.1, y: 1262.7, z: 1417.1, rx: 44.2, ry: 23.8, rz: 1 },
      },
      {
        name: "Подъём",
        note: "Разворачиваем к вертикали",
        pose: { x: -45.2, y: 1499, z: 1667.1, rx: 20.6, ry: 6.9, rz: -0.4 },
      },
      {
        name: "Вертикаль",
        note: "Небольшой запас пола и потолка",
        pose: { x: 220.3, y: 1500, z: 1552.5, rx: 0, ry: 9.6, rz: 0 },
      },
      {
        name: "Финиш",
        note: "Финальная установочная позиция",
        pose: { x: 520, y: 1500, z: 1950, rx: 0, ry: 0, rz: 0 },
      },
    ],
  },
};

const dims = {};
let projectName = "";
let objectName = "";
let startPose = {};
let goalPose = {};
let scenarioName = "";
let scenarioDurationMs = 18000;
let scenarioKeyframes = [];
let scenarioProgressStops = [];

const state = {
  space: "world",
  mode: "translate",
  syncing: false,
  scenarioPlaying: false,
  scenarioProgress: 0,
  scenarioLastTime: 0,
  activeWorkspace: "scenario",
  syncingConfigText: false,
};

Object.assign(dims, {
  roomX: BUILTIN_CONFIG.room.width,
  roomZ: BUILTIN_CONFIG.room.depth,
  roomY: BUILTIN_CONFIG.room.height,
  wallT: BUILTIN_CONFIG.room.wallThickness,
  doorW: BUILTIN_CONFIG.opening.width,
  doorH: BUILTIN_CONFIG.opening.height,
  doorOffsetX: BUILTIN_CONFIG.opening.offsetFromLeft,
  doorOffsetY: BUILTIN_CONFIG.opening.offsetFromFloor,
  glassW: BUILTIN_CONFIG.object.width,
  glassH: BUILTIN_CONFIG.object.height,
  glassT: BUILTIN_CONFIG.object.thickness,
});
projectName = BUILTIN_CONFIG.name;
objectName = BUILTIN_CONFIG.object.name;
startPose = structuredClone(BUILTIN_CONFIG.startPose);
goalPose = structuredClone(BUILTIN_CONFIG.goalPose);
scenarioName = BUILTIN_CONFIG.scenario.name;
scenarioDurationMs = BUILTIN_CONFIG.scenario.durationMs;
scenarioKeyframes = structuredClone(BUILTIN_CONFIG.scenario.keyframes);

const canvas = document.querySelector("#scene");
const transformFields = document.querySelector("#transform-fields");
const dimensionFields = document.querySelector("#dimension-fields");
const statusList = document.querySelector("#status-list");
const mainStatus = document.querySelector("#main-status");
const spaceToggle = document.querySelector("#space-toggle");
const scenarioControls = document.querySelector("#scenario-controls");
const sceneTitle = document.querySelector("#scene-title");
const sceneSubtitle = document.querySelector("#scene-subtitle");
const scenarioNameLabel = document.querySelector("#scenario-name");
const configNameInput = document.querySelector("#config-name");
const objectNameInput = document.querySelector("#object-name");
const configJsonInput = document.querySelector("#config-json");
const configFeedback = document.querySelector("#config-feedback");
const savedConfigsSelect = document.querySelector("#saved-configs");
const startPoseSummary = document.querySelector("#start-pose-summary");
const goalPoseSummary = document.querySelector("#goal-pose-summary");

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xe9eeee);

const camera = new THREE.PerspectiveCamera(45, 1, 1, 25000);
camera.position.set(3900, 2850, 5400);

const renderer = new THREE.WebGLRenderer({
  canvas,
  antialias: true,
  alpha: false,
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;

const orbit = new OrbitControls(camera, renderer.domElement);
orbit.enableDamping = true;
orbit.target.set(0, 1400, 1300);
orbit.maxDistance = 9000;
orbit.minDistance = 1200;

const transform = new TransformControls(camera, renderer.domElement);
transform.setMode(state.mode);
transform.setSpace(state.space);
transform.setSize(0.78);
scene.add(transform.getHelper());

transform.addEventListener("dragging-changed", (event) => {
  orbit.enabled = !event.value;
});

transform.addEventListener("objectChange", () => {
  state.scenarioPlaying = false;
  syncInputsFromGlass();
  updateCollision();
  updateScenarioUi();
});

const roomGroup = new THREE.Group();
const markerGroup = new THREE.Group();
const labelGroup = new THREE.Group();
const pathGroup = new THREE.Group();
scene.add(roomGroup, pathGroup, markerGroup, labelGroup);
let roomObstacles = [];

const glassGroup = new THREE.Group();
glassGroup.name = "glass";
glassGroup.rotation.order = ROTATION_ORDER;
scene.add(glassGroup);
transform.attach(glassGroup);

let glassMesh;
let glassEdges;

const wallMaterial = new THREE.MeshStandardMaterial({
  color: 0xd8dedb,
  roughness: 0.8,
  metalness: 0.02,
  transparent: true,
  opacity: 0.58,
});

const wallEdgeMaterial = new THREE.LineBasicMaterial({ color: 0x788682 });
const floorMaterial = new THREE.MeshStandardMaterial({
  color: 0xf4f0e8,
  roughness: 0.75,
  transparent: true,
  opacity: 0.82,
});
const ceilingMaterial = new THREE.MeshBasicMaterial({
  color: 0x91aaa6,
  transparent: true,
  opacity: 0.11,
  side: THREE.DoubleSide,
});
const doorMaterial = new THREE.MeshBasicMaterial({
  color: 0x62b36f,
  transparent: true,
  opacity: 0.24,
  side: THREE.DoubleSide,
});
const glassMaterial = new THREE.MeshPhysicalMaterial({
  color: 0x45b8bd,
  transmission: 0.15,
  transparent: true,
  opacity: 0.46,
  roughness: 0.08,
  metalness: 0,
  side: THREE.DoubleSide,
});
const glassEdgeMaterial = new THREE.LineBasicMaterial({
  color: 0x16767d,
  linewidth: 2,
});
const hitMaterial = new THREE.MeshBasicMaterial({ color: 0xde5b4f });
const passMarkerMaterial = new THREE.MeshBasicMaterial({ color: 0x4e9f61 });
const pathLineMaterial = new THREE.LineBasicMaterial({
  color: 0x2f7f73,
  transparent: true,
  opacity: 0.72,
});
const pathPointMaterial = new THREE.MeshBasicMaterial({ color: 0x1f8f7a });
const pathPointActiveMaterial = new THREE.MeshBasicMaterial({ color: 0xf0a12a });
const pathPointBadMaterial = new THREE.MeshBasicMaterial({ color: 0xde5b4f });
const sharedMaterials = new Set([
  wallMaterial,
  wallEdgeMaterial,
  floorMaterial,
  ceilingMaterial,
  doorMaterial,
  glassMaterial,
  glassEdgeMaterial,
  hitMaterial,
  passMarkerMaterial,
  pathLineMaterial,
  pathPointMaterial,
  pathPointActiveMaterial,
  pathPointBadMaterial,
]);

const ambient = new THREE.HemisphereLight(0xffffff, 0x9ca7a5, 1.7);
scene.add(ambient);

const sun = new THREE.DirectionalLight(0xffffff, 2.2);
sun.position.set(-2200, 5000, 3600);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
scene.add(sun);

let grid = new THREE.GridHelper(5200, 52, 0x9aa5a2, 0xd2d8d6);
grid.position.set(0, 0.5, dims.roomZ / 2);
scene.add(grid);

const transformDefs = [
  { id: "posX", key: "x", label: "X: влево / вправо", type: "position", min: -1800, max: 1800, step: 1, unit: "мм" },
  { id: "posY", key: "y", label: "Y: высота центра", type: "position", min: -100, max: 3300, step: 1, unit: "мм" },
  { id: "posZ", key: "z", label: "Z: от двери вглубь", type: "position", min: -1300, max: 3600, step: 1, unit: "мм" },
  { id: "rotX", key: "x", label: "Наклон X: вперёд / назад", type: "rotation", min: -180, max: 180, step: 1, unit: "°" },
  { id: "rotY", key: "y", label: "Разворот Y: на плане", type: "rotation", min: -180, max: 180, step: 1, unit: "°" },
  { id: "rotZ", key: "z", label: "Завал Z: влево / вправо", type: "rotation", min: -180, max: 180, step: 1, unit: "°" },
];

const dimensionDefs = [
  { id: "roomX", label: "Ширина стены X", min: 500, max: 12000, step: 1, unit: "мм" },
  { id: "roomZ", label: "Глубина комнаты Z", min: 500, max: 12000, step: 1, unit: "мм" },
  { id: "roomY", label: "Высота помещения Y", min: 500, max: 8000, step: 1, unit: "мм" },
  { id: "wallT", label: "Толщина стен", min: 10, max: 1000, step: 1, unit: "мм" },
  { id: "doorW", label: "Ширина проёма", min: 100, max: 10000, step: 1, unit: "мм" },
  { id: "doorH", label: "Высота проёма", min: 100, max: 7000, step: 1, unit: "мм" },
  { id: "doorOffsetX", label: "Проём от левого края", min: 0, max: 10000, step: 1, unit: "мм" },
  { id: "doorOffsetY", label: "Проём от пола", min: 0, max: 7000, step: 1, unit: "мм" },
  { id: "glassW", label: "Ширина предмета", min: 10, max: 10000, step: 1, unit: "мм" },
  { id: "glassH", label: "Высота предмета", min: 10, max: 10000, step: 1, unit: "мм" },
  { id: "glassT", label: "Толщина предмета", min: 1, max: 5000, step: 1, unit: "мм" },
];

function rounded(value) {
  return Math.round(value * 10) / 10;
}

function degToRad(value) {
  return (value * Math.PI) / 180;
}

function radToDeg(value) {
  return (value * 180) / Math.PI;
}

function signedMm(value) {
  const roundedValue = Math.round(value);
  return `${roundedValue > 0 ? "+" : ""}${roundedValue} мм`;
}

function poseQuaternion(pose) {
  return new THREE.Quaternion().setFromEuler(
    new THREE.Euler(
      degToRad(pose.rx),
      degToRad(pose.ry),
      degToRad(pose.rz),
      ROTATION_ORDER,
    ),
  );
}

function poseFromGlass() {
  return {
    x: glassGroup.position.x,
    y: glassGroup.position.y,
    z: glassGroup.position.z,
    rx: radToDeg(glassGroup.rotation.x),
    ry: radToDeg(glassGroup.rotation.y),
    rz: radToDeg(glassGroup.rotation.z),
  };
}

function applyPose(pose, { sync = true } = {}) {
  glassGroup.position.set(pose.x, pose.y, pose.z);
  glassGroup.rotation.set(
    degToRad(pose.rx),
    degToRad(pose.ry),
    degToRad(pose.rz),
    ROTATION_ORDER,
  );
  if (sync) {
    syncInputsFromGlass();
    updateCollision();
  }
}

function applyPoseWithQuaternion(position, quaternion, { sync = true } = {}) {
  glassGroup.position.copy(position);
  glassGroup.quaternion.copy(quaternion);
  glassGroup.rotation.order = ROTATION_ORDER;
  if (sync) {
    syncInputsFromGlass();
    updateCollision();
  }
}

function formatPoseLine(pose) {
  return `X ${Math.round(pose.x)}, Y ${Math.round(pose.y)}, Z ${Math.round(pose.z)} | ${Math.round(pose.rx)}°, ${Math.round(pose.ry)}°, ${Math.round(pose.rz)}°`;
}

function clamp(value, min, max) {
  return Math.min(Math.max(value, min), max);
}

function sanitizeDimensions() {
  dims.roomX = Math.max(500, Number(dims.roomX) || 500);
  dims.roomZ = Math.max(500, Number(dims.roomZ) || 500);
  dims.roomY = Math.max(500, Number(dims.roomY) || 500);
  dims.wallT = Math.max(1, Number(dims.wallT) || 1);
  dims.doorW = clamp(Number(dims.doorW) || 1, 1, dims.roomX);
  dims.doorH = clamp(Number(dims.doorH) || 1, 1, dims.roomY);
  dims.doorOffsetX = clamp(Number(dims.doorOffsetX) || 0, 0, dims.roomX - dims.doorW);
  dims.doorOffsetY = clamp(Number(dims.doorOffsetY) || 0, 0, dims.roomY - dims.doorH);
  dims.glassW = Math.max(1, Number(dims.glassW) || 1);
  dims.glassH = Math.max(1, Number(dims.glassH) || 1);
  dims.glassT = Math.max(1, Number(dims.glassT) || 1);
}

function updateDimensionInputLimits() {
  const limits = {
    doorW: [1, dims.roomX],
    doorH: [1, dims.roomY],
    doorOffsetX: [0, Math.max(0, dims.roomX - dims.doorW)],
    doorOffsetY: [0, Math.max(0, dims.roomY - dims.doorH)],
  };
  for (const [id, [min, max]] of Object.entries(limits)) {
    const input = dimensionInputs.get(id);
    if (!input) continue;
    input.numberInput.min = String(min);
    input.numberInput.max = String(max);
    input.rangeInput.min = String(min);
    input.rangeInput.max = String(max);
  }
}

function openingBounds() {
  const minX = -dims.roomX / 2 + dims.doorOffsetX;
  return {
    minX,
    maxX: minX + dims.doorW,
    minY: dims.doorOffsetY,
    maxY: dims.doorOffsetY + dims.doorH,
    centerX: minX + dims.doorW / 2,
    centerY: dims.doorOffsetY + dims.doorH / 2,
  };
}

function requireNumber(value, path, { min = -Infinity } = {}) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < min) {
    throw new Error(`${path}: требуется число не меньше ${min}`);
  }
  return number;
}

function normalizePose(raw, path) {
  if (!raw || typeof raw !== "object") throw new Error(`${path}: позиция не задана`);
  return {
    x: requireNumber(raw.x, `${path}.x`),
    y: requireNumber(raw.y, `${path}.y`),
    z: requireNumber(raw.z, `${path}.z`),
    rx: requireNumber(raw.rx, `${path}.rx`),
    ry: requireNumber(raw.ry, `${path}.ry`),
    rz: requireNumber(raw.rz, `${path}.rz`),
  };
}

function normalizeConfig(raw) {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    throw new Error("Корень конфигурации должен быть JSON-объектом");
  }
  if (Number(raw.version) !== CONFIG_VERSION) {
    throw new Error(`Поддерживается version: ${CONFIG_VERSION}`);
  }
  if (raw.opening?.wall && raw.opening.wall !== "front") {
    throw new Error("Сейчас поддерживается opening.wall: front");
  }

  const room = {
    width: requireNumber(raw.room?.width, "room.width", { min: 500 }),
    depth: requireNumber(raw.room?.depth, "room.depth", { min: 500 }),
    height: requireNumber(raw.room?.height, "room.height", { min: 500 }),
    wallThickness: requireNumber(raw.room?.wallThickness, "room.wallThickness", { min: 1 }),
  };
  const opening = {
    wall: "front",
    width: requireNumber(raw.opening?.width, "opening.width", { min: 1 }),
    height: requireNumber(raw.opening?.height, "opening.height", { min: 1 }),
    offsetFromLeft: requireNumber(raw.opening?.offsetFromLeft, "opening.offsetFromLeft", { min: 0 }),
    offsetFromFloor: requireNumber(raw.opening?.offsetFromFloor ?? 0, "opening.offsetFromFloor", { min: 0 }),
  };
  if (opening.width + opening.offsetFromLeft > room.width) {
    throw new Error("Проём выходит за правый край стены");
  }
  if (opening.height + opening.offsetFromFloor > room.height) {
    throw new Error("Проём выходит выше помещения");
  }

  const object = {
    name: String(raw.object?.name || "Предмет").trim() || "Предмет",
    width: requireNumber(raw.object?.width, "object.width", { min: 1 }),
    height: requireNumber(raw.object?.height, "object.height", { min: 1 }),
    thickness: requireNumber(raw.object?.thickness, "object.thickness", { min: 1 }),
  };
  const normalized = {
    version: CONFIG_VERSION,
    name: String(raw.name || "Новая конфигурация").trim() || "Новая конфигурация",
    room,
    opening,
    object,
    startPose: normalizePose(raw.startPose, "startPose"),
    goalPose: normalizePose(raw.goalPose ?? raw.startPose, "goalPose"),
  };

  if (raw.scenario != null) {
    if (!Array.isArray(raw.scenario.keyframes) || raw.scenario.keyframes.length < 2) {
      throw new Error("scenario.keyframes должен содержать минимум 2 точки");
    }
    normalized.scenario = {
      name: String(raw.scenario.name || "Сценарий заноса"),
      durationMs: requireNumber(raw.scenario.durationMs ?? 18000, "scenario.durationMs", { min: 1000 }),
      keyframes: raw.scenario.keyframes.map((keyframe, index) => ({
        name: String(keyframe.name || `Точка ${index + 1}`),
        note: String(keyframe.note || ""),
        pose: normalizePose(keyframe.pose, `scenario.keyframes[${index}].pose`),
      })),
    };
  }
  return normalized;
}

function currentConfig() {
  const config = {
    version: CONFIG_VERSION,
    name: projectName,
    coordinateSystem: {
      unit: "mm",
      rotationOrder: ROTATION_ORDER,
      x: "left/right; room center is 0",
      y: "vertical; floor is 0",
      z: "depth; inner face of front wall is 0",
    },
    room: {
      width: dims.roomX,
      depth: dims.roomZ,
      height: dims.roomY,
      wallThickness: dims.wallT,
    },
    opening: {
      wall: "front",
      width: dims.doorW,
      height: dims.doorH,
      offsetFromLeft: dims.doorOffsetX,
      offsetFromFloor: dims.doorOffsetY,
    },
    object: {
      name: objectName,
      width: dims.glassW,
      height: dims.glassH,
      thickness: dims.glassT,
    },
    startPose: structuredClone(startPose),
    goalPose: structuredClone(goalPose),
  };
  if (scenarioKeyframes.length >= 2) {
    config.scenario = {
      name: scenarioName,
      durationMs: scenarioDurationMs,
      keyframes: structuredClone(scenarioKeyframes),
    };
  }
  return config;
}

function updateMetaUi() {
  configNameInput.value = projectName;
  objectNameInput.value = objectName;
  sceneTitle.textContent = `${projectName} · ${dims.roomX} x ${dims.roomZ} x ${dims.roomY} мм`;
  sceneSubtitle.textContent = `${objectName} ${dims.glassW} x ${dims.glassH} x ${dims.glassT} мм`;
  scenarioNameLabel.textContent = scenarioKeyframes.length ? scenarioName : "маршрут не задан";
  scenarioNameLabel.classList.toggle("muted", !scenarioKeyframes.length);
  startPoseSummary.textContent = formatPoseLine(startPose);
  goalPoseSummary.textContent = formatPoseLine(goalPose);
}

function updateConfigText() {
  if (!configJsonInput || state.syncingConfigText) return;
  configJsonInput.value = JSON.stringify(currentConfig(), null, 2);
  updateMetaUi();
}

function showConfigFeedback(message, tone = "good") {
  configFeedback.textContent = message;
  configFeedback.className = `config-feedback ${tone}`;
  window.clearTimeout(showConfigFeedback.timeoutId);
  showConfigFeedback.timeoutId = window.setTimeout(() => {
    configFeedback.textContent = "";
    configFeedback.className = "config-feedback";
  }, 3500);
}

function applyConfig(rawConfig, { fitView = true } = {}) {
  const config = normalizeConfig(rawConfig);
  pauseScenario();
  projectName = config.name;
  objectName = config.object.name;
  Object.assign(dims, {
    roomX: config.room.width,
    roomZ: config.room.depth,
    roomY: config.room.height,
    wallT: config.room.wallThickness,
    doorW: config.opening.width,
    doorH: config.opening.height,
    doorOffsetX: config.opening.offsetFromLeft,
    doorOffsetY: config.opening.offsetFromFloor,
    glassW: config.object.width,
    glassH: config.object.height,
    glassT: config.object.thickness,
  });
  sanitizeDimensions();
  startPose = structuredClone(config.startPose);
  goalPose = structuredClone(config.goalPose);
  scenarioName = config.scenario?.name || "";
  scenarioDurationMs = config.scenario?.durationMs || 18000;
  scenarioKeyframes = structuredClone(config.scenario?.keyframes || []);
  scenarioProgressStops = scenarioCumulativeProgress();
  state.scenarioProgress = 0;
  rebuildScene();
  renderScenarioControls();
  if (scenarioKeyframes.length >= 2) setScenarioProgress(0);
  else applyPose(startPose);
  if (fitView) fitCameraToRoom();
  updateConfigText();
  return config;
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function makeField(def, parent, onInput, { commitNumberOnBlur = false } = {}) {
  const field = document.createElement("div");
  field.className = "field";

  const id = `${def.id}-number`;
  const rangeId = `${def.id}-range`;

  field.innerHTML = `
    <div class="field-header">
      <label for="${id}">${def.label}</label>
      <div class="value-input">
        <input id="${id}" type="number" min="${def.min}" max="${def.max}" step="${def.step}" value="0" />
        <span>${def.unit}</span>
      </div>
    </div>
    <input id="${rangeId}" type="range" min="${def.min}" max="${def.max}" step="${def.step}" value="0" aria-label="${def.label}" />
  `;

  const numberInput = field.querySelector("input[type='number']");
  const rangeInput = field.querySelector("input[type='range']");

  const update = (rawValue) => {
    const value = Number(rawValue);
    numberInput.value = String(value);
    rangeInput.value = String(value);
    onInput(value, def);
  };

  numberInput.addEventListener(
    commitNumberOnBlur ? "blur" : "input",
    () => update(numberInput.value),
  );
  if (commitNumberOnBlur) {
    numberInput.addEventListener("keydown", (event) => {
      if (event.key !== "Enter") return;
      event.preventDefault();
      numberInput.blur();
    });
  }
  rangeInput.addEventListener("input", () => update(rangeInput.value));

  parent.append(field);
  return { numberInput, rangeInput, update };
}

const transformInputs = new Map();
const dimensionInputs = new Map();
let scenarioPointList;
let scenarioStatus;
let scenarioProgressInput;
let scenarioPlayButton;
let scenarioTimeLabel;
let scenarioValidation = null;

for (const def of transformDefs) {
  transformInputs.set(def.id, makeField(def, transformFields, (value, item) => {
    if (state.syncing) return;
    pauseScenario();
    if (item.type === "position") {
      glassGroup.position[item.key] = value;
    } else {
      glassGroup.rotation[item.key] = degToRad(value);
    }
    updateCollision();
  }));
}

for (const def of dimensionDefs) {
  const field = makeField(
    def,
    dimensionFields,
    (value, item) => {
      if (state.syncing) return;
      pauseScenario();
      dims[item.id] = value;
      sanitizeDimensions();
      rebuildScene();
      updateConfigText();
    },
    { commitNumberOnBlur: true },
  );
  dimensionInputs.set(def.id, field);
}

function setDimensionInput(id, value) {
  const input = dimensionInputs.get(id);
  if (!input) return;
  input.numberInput.value = String(value);
  input.rangeInput.value = String(value);
}

function syncDimensionInputs() {
  updateDimensionInputLimits();
  state.syncing = true;
  for (const [key, value] of Object.entries(dims)) {
    setDimensionInput(key, value);
  }
  state.syncing = false;
}

function syncInputsFromGlass() {
  state.syncing = true;
  const values = {
    posX: rounded(glassGroup.position.x),
    posY: rounded(glassGroup.position.y),
    posZ: rounded(glassGroup.position.z),
    rotX: rounded(radToDeg(glassGroup.rotation.x)),
    rotY: rounded(radToDeg(glassGroup.rotation.y)),
    rotZ: rounded(radToDeg(glassGroup.rotation.z)),
  };

  for (const [id, value] of Object.entries(values)) {
    const input = transformInputs.get(id);
    input.numberInput.value = String(value);
    input.rangeInput.value = String(value);
  }
  state.syncing = false;
}

function clearGroup(group) {
  while (group.children.length) {
    const child = group.children.pop();
    child.traverse?.((node) => {
      if (node.geometry) node.geometry.dispose();
      if (node.material) disposeMaterial(node.material);
    });
  }
}

function disposeMaterial(material) {
  const materials = Array.isArray(material) ? material : [material];
  for (const item of materials) {
    if (!item || sharedMaterials.has(item)) continue;
    item.map?.dispose?.();
    item.dispose?.();
  }
}

function addBox(group, size, position, material, edges = true) {
  const geometry = new THREE.BoxGeometry(size.x, size.y, size.z);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(position);
  mesh.receiveShadow = true;
  mesh.castShadow = false;
  group.add(mesh);

  if (edges) {
    const edgeGeometry = new THREE.EdgesGeometry(geometry);
    const lines = new THREE.LineSegments(edgeGeometry, wallEdgeMaterial);
    lines.position.copy(position);
    group.add(lines);
  }

  return mesh;
}

function addRoomObstacle(name, kind, size, position, material = wallMaterial, { visible = true } = {}) {
  if (size.x <= 0 || size.y <= 0 || size.z <= 0) return;
  if (visible) addBox(roomGroup, size, position, material);
  roomObstacles.push({
    name,
    kind,
    obb: new OBB(
      position.clone(),
      size.clone().multiplyScalar(0.5),
      new THREE.Matrix3(),
    ),
  });
}

function addPlane(group, size, position, rotation, material) {
  const geometry = new THREE.PlaneGeometry(size.x, size.y);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(position);
  mesh.rotation.copy(rotation);
  group.add(mesh);

  const edgeGeometry = new THREE.EdgesGeometry(geometry);
  const lines = new THREE.LineSegments(edgeGeometry, wallEdgeMaterial);
  lines.position.copy(position);
  lines.rotation.copy(rotation);
  group.add(lines);
  return mesh;
}

function makeTextSprite(text, color = "#2f3a37", fontSize = 46) {
  const canvasEl = document.createElement("canvas");
  const ctx = canvasEl.getContext("2d");
  ctx.font = `700 ${fontSize}px Inter, Arial, sans-serif`;
  const metrics = ctx.measureText(text);
  const width = Math.ceil(metrics.width + 42);
  const height = Math.ceil(fontSize + 26);
  canvasEl.width = width * 2;
  canvasEl.height = height * 2;
  ctx.scale(2, 2);
  ctx.font = `700 ${fontSize}px Inter, Arial, sans-serif`;
  ctx.textBaseline = "middle";
  ctx.fillStyle = "rgba(255, 255, 255, 0.82)";
  ctx.strokeStyle = "rgba(95, 108, 104, 0.25)";
  ctx.lineWidth = 2;
  roundRect(ctx, 1, 1, width - 2, height - 2, 8);
  ctx.fill();
  ctx.stroke();
  ctx.fillStyle = color;
  ctx.fillText(text, 21, height / 2 + 1);

  const texture = new THREE.CanvasTexture(canvasEl);
  texture.colorSpace = THREE.SRGBColorSpace;
  const material = new THREE.SpriteMaterial({
    map: texture,
    transparent: true,
    depthTest: false,
  });
  const sprite = new THREE.Sprite(material);
  sprite.scale.set(width * 2.2, height * 2.2, 1);
  return sprite;
}

function roundRect(ctx, x, y, width, height, radius) {
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + width, y, x + width, y + height, radius);
  ctx.arcTo(x + width, y + height, x, y + height, radius);
  ctx.arcTo(x, y + height, x, y, radius);
  ctx.arcTo(x, y, x + width, y, radius);
  ctx.closePath();
}

function rebuildRoom() {
  clearGroup(roomGroup);
  clearGroup(labelGroup);
  roomObstacles = [];

  const halfX = dims.roomX / 2;
  const opening = openingBounds();
  const leftWidth = dims.doorOffsetX;
  const rightWidth = dims.roomX - dims.doorOffsetX - dims.doorW;
  const upperHeight = dims.roomY - dims.doorOffsetY - dims.doorH;

  addRoomObstacle(
    "пол",
    "floor",
    new THREE.Vector3(dims.roomX, dims.wallT, dims.roomZ),
    new THREE.Vector3(0, -dims.wallT / 2, dims.roomZ / 2),
    floorMaterial,
  );
  addRoomObstacle(
    "левая стена",
    "side",
    new THREE.Vector3(dims.wallT, dims.roomY, dims.roomZ),
    new THREE.Vector3(-halfX - dims.wallT / 2, dims.roomY / 2, dims.roomZ / 2),
  );
  addRoomObstacle(
    "правая стена",
    "side",
    new THREE.Vector3(dims.wallT, dims.roomY, dims.roomZ),
    new THREE.Vector3(halfX + dims.wallT / 2, dims.roomY / 2, dims.roomZ / 2),
  );
  addRoomObstacle(
    "дальняя стена",
    "back",
    new THREE.Vector3(dims.roomX + dims.wallT * 2, dims.roomY, dims.wallT),
    new THREE.Vector3(0, dims.roomY / 2, dims.roomZ + dims.wallT / 2),
  );
  addRoomObstacle(
    "потолок",
    "ceiling",
    new THREE.Vector3(dims.roomX, dims.wallT, dims.roomZ),
    new THREE.Vector3(0, dims.roomY + dims.wallT / 2, dims.roomZ / 2),
    wallMaterial,
    { visible: false },
  );

  addRoomObstacle(
    "передняя стена слева от проёма",
    "front",
    new THREE.Vector3(leftWidth, dims.roomY, dims.wallT),
    new THREE.Vector3(-halfX + leftWidth / 2, dims.roomY / 2, -dims.wallT / 2),
  );
  addRoomObstacle(
    "передняя стена справа от проёма",
    "front",
    new THREE.Vector3(rightWidth, dims.roomY, dims.wallT),
    new THREE.Vector3(opening.maxX + rightWidth / 2, dims.roomY / 2, -dims.wallT / 2),
  );
  addRoomObstacle(
    "передняя стена под проёмом",
    "front",
    new THREE.Vector3(dims.doorW, dims.doorOffsetY, dims.wallT),
    new THREE.Vector3(opening.centerX, dims.doorOffsetY / 2, -dims.wallT / 2),
  );
  addRoomObstacle(
    "передняя стена над проёмом",
    "front",
    new THREE.Vector3(dims.doorW, upperHeight, dims.wallT),
    new THREE.Vector3(opening.centerX, opening.maxY + upperHeight / 2, -dims.wallT / 2),
  );

  addPlane(
    roomGroup,
    new THREE.Vector2(dims.roomX, dims.roomZ),
    new THREE.Vector3(0, dims.roomY, dims.roomZ / 2),
    new THREE.Euler(-Math.PI / 2, 0, 0),
    ceilingMaterial,
  );

  addPlane(
    roomGroup,
    new THREE.Vector2(dims.doorW, dims.doorH),
    new THREE.Vector3(opening.centerX, opening.centerY, -dims.wallT - 2),
    new THREE.Euler(0, 0, 0),
    doorMaterial,
  );

  const widthLabel = makeTextSprite(`${dims.roomX} мм`, "#26312e", 38);
  widthLabel.position.set(0, 130, -170);
  labelGroup.add(widthLabel);

  const depthLabel = makeTextSprite(`${dims.roomZ} мм`, "#26312e", 38);
  depthLabel.position.set(halfX + 190, 130, dims.roomZ / 2);
  labelGroup.add(depthLabel);

  const doorLabel = makeTextSprite(`проём ${dims.doorW} x ${dims.doorH} мм`, "#236c35", 34);
  doorLabel.position.set(opening.centerX, opening.centerY, -dims.wallT - 125);
  labelGroup.add(doorLabel);

  rebuildGrid();
}

function rebuildGrid() {
  scene.remove(grid);
  grid.geometry.dispose();
  grid.material.dispose();
  const size = Math.max(4000, dims.roomX * 1.6, dims.roomZ * 1.6);
  const divisions = Math.max(20, Math.min(100, Math.round(size / 100)));
  grid = new THREE.GridHelper(size, divisions, 0x9aa5a2, 0xd2d8d6);
  grid.position.set(0, 0.5, dims.roomZ / 2);
  scene.add(grid);
}

function rebuildGlass() {
  clearGroup(glassGroup);

  const geometry = new THREE.BoxGeometry(dims.glassW, dims.glassH, dims.glassT);
  glassMesh = new THREE.Mesh(geometry, glassMaterial);
  glassMesh.castShadow = true;
  glassMesh.receiveShadow = true;
  glassGroup.add(glassMesh);

  const edgeGeometry = new THREE.EdgesGeometry(geometry);
  glassEdges = new THREE.LineSegments(edgeGeometry, glassEdgeMaterial);
  glassGroup.add(glassEdges);

  const label = makeTextSprite(`${objectName}: ${dims.glassW} x ${dims.glassH} x ${dims.glassT} мм`, "#126e75", 34);
  label.position.set(0, -dims.glassH / 2 - 130, 0);
  glassGroup.add(label);
}

function rebuildScene() {
  sanitizeDimensions();
  rebuildRoom();
  rebuildGlass();
  syncDimensionInputs();
  transform.detach();
  transform.attach(glassGroup);
  updateSliderRanges();
  syncInputsFromGlass();
  updateCollision();
  if (scenarioPointList) {
    validateScenario();
    drawScenarioPath();
    updateScenarioUi();
  }
  updateMetaUi();
}

function updateSliderRanges() {
  const ranges = {
    posX: [-Math.max(dims.roomX, dims.glassH), Math.max(dims.roomX, dims.glassH)],
    posY: [-Math.max(200, dims.glassH / 2), dims.roomY + Math.max(400, dims.glassH / 2)],
    posZ: [-Math.max(1600, dims.glassH), dims.roomZ + Math.max(900, dims.glassH / 2)],
  };

  for (const [id, [min, max]] of Object.entries(ranges)) {
    const input = transformInputs.get(id);
    input.numberInput.min = String(min);
    input.numberInput.max = String(max);
    input.rangeInput.min = String(min);
    input.rangeInput.max = String(max);
  }
}

function fitCameraToRoom() {
  const span = Math.max(dims.roomX, dims.roomZ, dims.roomY, dims.glassH);
  camera.position.set(span * 1.25, span * 0.95, dims.roomZ + span * 1.25);
  orbit.target.set(0, dims.roomY * 0.45, dims.roomZ * 0.45);
  orbit.minDistance = Math.max(500, span * 0.35);
  orbit.maxDistance = span * 5;
  camera.far = span * 12;
  camera.updateProjectionMatrix();
  orbit.update();
}

function setGlassPose(position, rotationDeg) {
  pauseScenario();
  applyPose({
    x: position.x,
    y: position.y,
    z: position.z,
    rx: rotationDeg.x,
    ry: rotationDeg.y,
    rz: rotationDeg.z,
  });
}

function applyPreset(name) {
  const centerZ = dims.roomZ / 2;
  const centerY = dims.roomY / 2;
  const opening = openingBounds();
  const presets = {
    "door-edge": {
      position: { x: opening.centerX, y: opening.centerY, z: Math.max(330, dims.wallT + 100) },
      rotationDeg: { x: 0, y: 90, z: 0 },
    },
    "vertical-diagonal": {
      position: { x: 0, y: centerY, z: centerZ },
      rotationDeg: { x: 0, y: 43, z: 0 },
    },
    "back-wall": {
      position: { x: 0, y: centerY, z: dims.roomZ - dims.glassT / 2 },
      rotationDeg: { x: 0, y: 0, z: 0 },
    },
    "flat-check": {
      position: { x: 0, y: dims.glassT / 2, z: centerZ },
      rotationDeg: { x: 90, y: 0, z: 0 },
    },
    "tilt-lift": {
      position: { x: 0, y: Math.min(1180, dims.roomY / 2), z: centerZ + 260 },
      rotationDeg: { x: 52, y: 38, z: 0 },
    },
  };

  const preset = presets[name];
  if (preset) setGlassPose(preset.position, preset.rotationDeg);
}

function getLocalGlassVertices() {
  const hw = dims.glassW / 2;
  const hh = dims.glassH / 2;
  const ht = dims.glassT / 2;
  return [
    [-hw, -hh, -ht],
    [hw, -hh, -ht],
    [hw, hh, -ht],
    [-hw, hh, -ht],
    [-hw, -hh, ht],
    [hw, -hh, ht],
    [hw, hh, ht],
    [-hw, hh, ht],
  ];
}

function getVerticesFromMatrix(matrix) {
  return getLocalGlassVertices().map((coords) =>
    new THREE.Vector3(coords[0], coords[1], coords[2]).applyMatrix4(matrix),
  );
}

function getGlassVertices() {
  glassGroup.updateMatrixWorld(true);
  return getVerticesFromMatrix(glassGroup.matrixWorld);
}

function getPoseVertices(pose) {
  const matrix = new THREE.Matrix4().compose(
    new THREE.Vector3(pose.x, pose.y, pose.z),
    poseQuaternion(pose),
    new THREE.Vector3(1, 1, 1),
  );
  return getVerticesFromMatrix(matrix);
}

function getBoxPlaneIntersection(vertices, axis, value) {
  const edges = [
    [0, 1],
    [1, 2],
    [2, 3],
    [3, 0],
    [4, 5],
    [5, 6],
    [6, 7],
    [7, 4],
    [0, 4],
    [1, 5],
    [2, 6],
    [3, 7],
  ];
  const points = [];

  for (const [a, b] of edges) {
    const start = vertices[a];
    const end = vertices[b];
    const da = start[axis] - value;
    const db = end[axis] - value;

    if (Math.abs(da) <= EPS) points.push(start.clone());
    if (da * db < 0) {
      const t = da / (da - db);
      points.push(start.clone().lerp(end, t));
    }
    if (Math.abs(db) <= EPS) points.push(end.clone());
  }

  const unique = [];
  for (const point of points) {
    const exists = unique.some((item) => item.distanceToSquared(point) < 1);
    if (!exists) unique.push(point);
  }
  return unique;
}

function addMarker(point, color = 0xde5b4f, radius = 32) {
  const geometry = new THREE.SphereGeometry(radius, 16, 10);
  const material = color === 0xde5b4f ? hitMaterial : passMarkerMaterial;
  const marker = new THREE.Mesh(geometry, material);
  marker.position.copy(point);
  markerGroup.add(marker);
}

function obbFromVertices(vertices) {
  const center = vertices.reduce((sum, vertex) => sum.add(vertex), new THREE.Vector3()).multiplyScalar(1 / vertices.length);
  const axisXVector = vertices[1].clone().sub(vertices[0]);
  const axisYVector = vertices[3].clone().sub(vertices[0]);
  const axisZVector = vertices[4].clone().sub(vertices[0]);
  const halfSize = new THREE.Vector3(
    Math.max(0.001, axisXVector.length() / 2 - EPS),
    Math.max(0.001, axisYVector.length() / 2 - EPS),
    Math.max(0.001, axisZVector.length() / 2 - EPS),
  );
  const axisX = axisXVector.normalize();
  const axisY = axisYVector.normalize();
  const axisZ = axisZVector.normalize();
  const rotation = new THREE.Matrix3().set(
    axisX.x, axisY.x, axisZ.x,
    axisX.y, axisY.y, axisZ.y,
    axisX.z, axisY.z, axisZ.z,
  );
  return new OBB(center, halfSize, rotation);
}

function analyzeFlatFit() {
  const a = dims.glassH;
  const b = dims.glassW;
  let best = {
    angle: 0,
    x: Number.POSITIVE_INFINITY,
    z: Number.POSITIVE_INFINITY,
    overflowX: Number.POSITIVE_INFINITY,
    overflowZ: Number.POSITIVE_INFINITY,
    score: Number.POSITIVE_INFINITY,
  };

  for (let i = 0; i <= 18000; i += 1) {
    const angle = (i / 18000) * Math.PI;
    const c = Math.abs(Math.cos(angle));
    const s = Math.abs(Math.sin(angle));
    const x = a * c + b * s;
    const z = a * s + b * c;
    const overflowX = Math.max(0, x - dims.roomX);
    const overflowZ = Math.max(0, z - dims.roomZ);
    const score = Math.max(overflowX, overflowZ);

    if (score < best.score) {
      best = { angle, x, z, overflowX, overflowZ, score };
    }
  }

  return {
    fits: best.score <= EPS,
    best,
  };
}

function analyzeCollision(vertices, { mark = false } = {}) {
  const halfX = dims.roomX / 2;
  const bounds = {
    minX: -halfX,
    maxX: halfX,
    minY: 0,
    maxY: dims.roomY,
    minZ: 0,
    maxZ: dims.roomZ,
  };

  const min = new THREE.Vector3(
    Math.min(...vertices.map((v) => v.x)),
    Math.min(...vertices.map((v) => v.y)),
    Math.min(...vertices.map((v) => v.z)),
  );
  const max = new THREE.Vector3(
    Math.max(...vertices.map((v) => v.x)),
    Math.max(...vertices.map((v) => v.y)),
    Math.max(...vertices.map((v) => v.z)),
  );

  const checks = {
    left: min.x - bounds.minX,
    right: bounds.maxX - max.x,
    floor: min.y - bounds.minY,
    ceiling: bounds.maxY - max.y,
    front: min.z - bounds.minZ,
    back: bounds.maxZ - max.z,
  };

  const objectObb = obbFromVertices(vertices);
  const collisions = roomObstacles.filter((obstacle) => objectObb.intersectsOBB(obstacle.obb, 1e-8));
  const frontCollision = collisions.some((collision) => collision.kind === "front");
  const sideCollisions = [...new Set(
    collisions.filter((collision) => collision.kind !== "front").map((collision) => collision.name),
  )];

  const crossingFront = min.z < EPS && max.z > -dims.wallT - EPS;
  const frontPoints = crossingFront
    ? [
        ...getBoxPlaneIntersection(vertices, "z", 0),
        ...getBoxPlaneIntersection(vertices, "z", -dims.wallT),
        ...vertices.filter((vertex) => vertex.z <= EPS && vertex.z >= -dims.wallT - EPS).map((vertex) => vertex.clone()),
      ]
    : [];
  const opening = openingBounds();
  const outsideDoorPoints = frontPoints.filter(
    (point) =>
      point.x < opening.minX - EPS ||
      point.x > opening.maxX + EPS ||
      point.y < opening.minY - EPS ||
      point.y > opening.maxY + EPS,
  );

  if (mark) for (const point of frontPoints) {
    addMarker(point, outsideDoorPoints.includes(point) ? 0xde5b4f : 0x4e9f61, 22);
  }

  const hasHardCollision = collisions.length > 0;
  const fullyInside =
    !hasHardCollision &&
    min.x >= bounds.minX - EPS &&
    max.x <= bounds.maxX + EPS &&
    min.y >= bounds.minY - EPS &&
    max.y <= bounds.maxY + EPS &&
    min.z >= bounds.minZ - EPS &&
    max.z <= bounds.maxZ + EPS;
  const partlyOutsideThroughDoor = !hasHardCollision && crossingFront && !fullyInside;
  const outsideFront = !hasHardCollision && max.z <= -dims.wallT + EPS;
  const tightCeiling = Math.abs(checks.ceiling) <= 2 || Math.abs(checks.floor) <= 2;
  const flatFit = analyzeFlatFit();

  return {
    bounds,
    checks,
    collisions,
    crossingFront,
    flatFit,
    frontCollision,
    frontPoints,
    fullyInside,
    hasHardCollision,
    max,
    min,
    outsideDoorPoints,
    outsideFront,
    partlyOutsideThroughDoor,
    sideCollisions,
    tightCeiling,
  };
}

function rowsForReport(report) {
  const {
    checks,
    crossingFront,
    flatFit,
    frontCollision,
    fullyInside,
    hasHardCollision,
    outsideFront,
    partlyOutsideThroughDoor,
    sideCollisions,
    tightCeiling,
  } = report;
  const rows = [];
  rows.push({
    tone: fullyInside ? (tightCeiling ? "warn" : "good") : partlyOutsideThroughDoor || outsideFront ? "warn" : "bad",
    text: fullyInside
      ? "Предмет целиком находится внутри комнаты."
      : partlyOutsideThroughDoor
        ? "Предмет частично снаружи и проходит внутри объёма проёма."
        : outsideFront
          ? "Предмет находится перед комнатой и сейчас не задевает стену."
          : "Предмет находится вне внутреннего габарита комнаты.",
  });

  rows.push({
    tone: hasHardCollision ? "bad" : "good",
    text: hasHardCollision
      ? `Конфликт: ${[...sideCollisions, frontCollision ? "передняя стена вне проёма" : ""].filter(Boolean).join(", ")}.`
      : "Пересечений со стенами, полом и потолком не найдено.",
  });

  rows.push({
    tone: frontCollision ? "bad" : crossingFront ? "good" : "warn",
    text: crossingFront
      ? frontCollision
        ? `В объёме стены предмет выходит за проём ${dims.doorW} x ${dims.doorH} x ${dims.wallT} мм.`
        : `Предмет проходит через проём ${dims.doorW} x ${dims.doorH} x ${dims.wallT} мм.`
      : "Предмет сейчас не пересекает объём входного проёма.",
  });

  rows.push({
    tone: tightCeiling ? "warn" : checks.ceiling < 0 ? "bad" : "good",
    text: `Зазор до потолка: ${signedMm(checks.ceiling)}; до пола: ${signedMm(checks.floor)}.`,
  });

  rows.push({
    tone: flatFit.fits ? "good" : "bad",
    text: flatFit.fits
      ? `Лёжа на полу предмет ${dims.glassH} x ${dims.glassW} мм помещается при повороте около ${Math.round(radToDeg(flatFit.best.angle))}°.`
      : `Лёжа на полу предмет ${dims.glassH} x ${dims.glassW} мм не помещается: лучший вариант всё равно даёт превышение примерно ${Math.round(flatFit.best.score)} мм.`,
  });
  return rows;
}

function updateCollision() {
  clearGroup(markerGroup);

  const report = analyzeCollision(getGlassVertices(), { mark: true });
  const {
    flatFit,
    fullyInside,
    hasHardCollision,
    outsideFront,
    partlyOutsideThroughDoor,
    tightCeiling,
  } = report;

  glassMaterial.color.set(hasHardCollision ? 0xde5b4f : partlyOutsideThroughDoor || outsideFront || tightCeiling ? 0xcf8b2a : 0x45b8bd);
  glassMaterial.opacity = hasHardCollision ? 0.62 : 0.46;
  glassEdgeMaterial.color.set(hasHardCollision ? 0xa53028 : partlyOutsideThroughDoor || outsideFront || tightCeiling ? 0xa36514 : 0x16767d);

  mainStatus.classList.toggle("bad", hasHardCollision);
  mainStatus.classList.toggle("warn", !hasHardCollision && (partlyOutsideThroughDoor || outsideFront || tightCeiling || !flatFit.fits));

  if (hasHardCollision) {
    mainStatus.textContent = "Есть пересечение";
  } else if (partlyOutsideThroughDoor) {
    mainStatus.textContent = "Проходит через проём";
  } else if (fullyInside && tightCeiling) {
    mainStatus.textContent = "Внутри, но без запаса";
  } else if (fullyInside) {
    mainStatus.textContent = "Внутри габарита";
  } else if (outsideFront) {
    mainStatus.textContent = "Перед комнатой";
  } else {
    mainStatus.textContent = "Вне комнаты";
  }

  statusList.innerHTML = rowsForReport(report)
    .map(
      (row) => `
        <div class="status-row">
          <span class="dot ${row.tone === "good" ? "" : row.tone}"></span>
          <span>${row.text}</span>
        </div>
      `,
    )
    .join("");
  updateScenarioActiveState();
  return report;
}

function interpolatePose(a, b, t) {
  const quaternion = poseQuaternion(a).slerp(poseQuaternion(b), t);
  const rotation = new THREE.Euler().setFromQuaternion(quaternion, ROTATION_ORDER);
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
    rx: radToDeg(rotation.x),
    ry: radToDeg(rotation.y),
    rz: radToDeg(rotation.z),
  };
}

function scenarioMetric(a, b) {
  const positionDistance = Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z) / 420;
  const angleDistance = (poseQuaternion(a).angleTo(poseQuaternion(b)) * 180) / Math.PI / 28;
  return Math.max(0.3, positionDistance + angleDistance);
}

function scenarioCumulativeProgress() {
  if (scenarioKeyframes.length < 2) return [0];
  const weights = scenarioKeyframes.slice(0, -1).map((item, index) =>
    scenarioMetric(item.pose, scenarioKeyframes[index + 1].pose),
  );
  const total = weights.reduce((sum, value) => sum + value, 0);
  let cursor = 0;
  const cumulative = [0];
  for (const weight of weights) {
    cursor += weight / total;
    cumulative.push(cursor);
  }
  cumulative[cumulative.length - 1] = 1;
  return cumulative;
}

function sampleScenario(progress) {
  if (scenarioKeyframes.length < 2) {
    return {
      pose: startPose,
      position: new THREE.Vector3(startPose.x, startPose.y, startPose.z),
      quaternion: poseQuaternion(startPose),
      index: 0,
      localProgress: 0,
    };
  }
  const clamped = THREE.MathUtils.clamp(progress, 0, 1);
  const lastIndex = scenarioKeyframes.length - 1;
  if (clamped >= 1) {
    const pose = scenarioKeyframes[lastIndex].pose;
    return {
      pose,
      position: new THREE.Vector3(pose.x, pose.y, pose.z),
      quaternion: poseQuaternion(pose),
      index: lastIndex,
      localProgress: 1,
    };
  }

  let index = 0;
  while (index < lastIndex - 1 && scenarioProgressStops[index + 1] < clamped) index += 1;
  const start = scenarioProgressStops[index];
  const end = scenarioProgressStops[index + 1];
  const localProgress = (clamped - start) / (end - start);
  const a = scenarioKeyframes[index].pose;
  const b = scenarioKeyframes[index + 1].pose;
  const quaternion = poseQuaternion(a).slerp(poseQuaternion(b), localProgress);
  const rotation = new THREE.Euler().setFromQuaternion(quaternion, ROTATION_ORDER);
  const pose = {
    x: a.x + (b.x - a.x) * localProgress,
    y: a.y + (b.y - a.y) * localProgress,
    z: a.z + (b.z - a.z) * localProgress,
    rx: radToDeg(rotation.x),
    ry: radToDeg(rotation.y),
    rz: radToDeg(rotation.z),
  };

  return {
    pose,
    position: new THREE.Vector3(pose.x, pose.y, pose.z),
    quaternion,
    index,
    localProgress,
  };
}

function validateScenario() {
  if (scenarioKeyframes.length < 2) {
    scenarioValidation = null;
    return null;
  }
  const pointReports = scenarioKeyframes.map((keyframe) =>
    analyzeCollision(getPoseVertices(keyframe.pose)),
  );
  let segmentFailures = 0;
  let checkedSamples = 0;

  for (let index = 0; index < scenarioKeyframes.length - 1; index += 1) {
    for (let step = 0; step <= 80; step += 1) {
      checkedSamples += 1;
      const pose = interpolatePose(
        scenarioKeyframes[index].pose,
        scenarioKeyframes[index + 1].pose,
        step / 80,
      );
      const report = analyzeCollision(getPoseVertices(pose));
      if (report.hasHardCollision) segmentFailures += 1;
    }
  }

  scenarioValidation = {
    checkedSamples,
    pointReports,
    segmentFailures,
  };
  return scenarioValidation;
}

function renderScenarioControls() {
  scenarioProgressStops = scenarioCumulativeProgress();
  scenarioPointList = null;
  scenarioStatus = null;
  scenarioProgressInput = null;
  scenarioPlayButton = null;
  scenarioTimeLabel = null;

  if (scenarioKeyframes.length < 2) {
    scenarioControls.innerHTML = `
      <div class="empty-scenario">
        <strong>Маршрут ещё не задан</strong>
        <span>Старт и цель сохранены в JSON для построения нового сценария.</span>
      </div>
    `;
    scenarioValidation = null;
    clearGroup(pathGroup);
    updateMetaUi();
    return;
  }

  scenarioControls.innerHTML = `
    <div class="scenario-transport">
      <button type="button" id="scenario-reset" title="В начало">⏮</button>
      <button type="button" id="scenario-play" title="Проиграть">▶</button>
      <button type="button" id="scenario-end" title="В конец">⏭</button>
    </div>
    <input id="scenario-progress" class="scenario-progress" type="range" min="0" max="1000" value="0" aria-label="Позиция сценария" />
    <div class="scenario-meta">
      <span id="scenario-time">0%</span>
      <span id="scenario-status"></span>
    </div>
    <div id="scenario-point-list" class="scenario-point-list"></div>
  `;

  scenarioPointList = document.querySelector("#scenario-point-list");
  scenarioStatus = document.querySelector("#scenario-status");
  scenarioProgressInput = document.querySelector("#scenario-progress");
  scenarioPlayButton = document.querySelector("#scenario-play");
  scenarioTimeLabel = document.querySelector("#scenario-time");

  document.querySelector("#scenario-reset").addEventListener("click", () => {
    pauseScenario();
    setScenarioProgress(0);
  });
  scenarioPlayButton.addEventListener("click", () => {
    if (state.scenarioPlaying) pauseScenario();
    else playScenario();
  });
  document.querySelector("#scenario-end").addEventListener("click", () => {
    pauseScenario();
    setScenarioProgress(1);
  });
  scenarioProgressInput.addEventListener("input", () => {
    pauseScenario();
    setScenarioProgress(Number(scenarioProgressInput.value) / 1000);
  });

  scenarioPointList.innerHTML = scenarioKeyframes
    .map(
      (keyframe, index) => `
        <button type="button" class="scenario-point" data-scenario-index="${index}">
          <span>${index + 1}</span>
          <strong>${escapeHtml(keyframe.name)}</strong>
          <small>${escapeHtml(keyframe.note)}</small>
          <em>${formatPoseLine(keyframe.pose)}</em>
        </button>
      `,
    )
    .join("");

  scenarioPointList.querySelectorAll("[data-scenario-index]").forEach((button) => {
    button.addEventListener("click", () => {
      pauseScenario();
      const index = Number(button.dataset.scenarioIndex);
      setScenarioProgress(scenarioProgressStops[index]);
    });
  });

  validateScenario();
  drawScenarioPath();
  updateScenarioUi();
}

function drawScenarioPath() {
  clearGroup(pathGroup);
  if (!scenarioValidation || scenarioKeyframes.length < 2) return;

  const points = scenarioKeyframes.map(({ pose }) => new THREE.Vector3(pose.x, pose.y, pose.z));
  const lineGeometry = new THREE.BufferGeometry().setFromPoints(points);
  pathGroup.add(new THREE.Line(lineGeometry, pathLineMaterial));

  for (const [index, keyframe] of scenarioKeyframes.entries()) {
    const report = scenarioValidation.pointReports[index];
    const geometry = new THREE.SphereGeometry(index === 0 || index === scenarioKeyframes.length - 1 ? 46 : 34, 18, 12);
    const material = report.hasHardCollision ? pathPointBadMaterial : pathPointMaterial;
    const point = new THREE.Mesh(geometry, material);
    point.position.set(keyframe.pose.x, keyframe.pose.y, keyframe.pose.z);
    pathGroup.add(point);

    const label = makeTextSprite(String(index + 1), report.hasHardCollision ? "#a53028" : "#116b5d", 26);
    label.position.set(keyframe.pose.x, keyframe.pose.y + 95, keyframe.pose.z);
    pathGroup.add(label);
  }
}

function updateScenarioActiveState() {
  if (!scenarioPointList || scenarioKeyframes.length < 2) return;
  const current = sampleScenario(state.scenarioProgress);
  const activeIndex = current.localProgress > 0.5
    ? Math.min(current.index + 1, scenarioKeyframes.length - 1)
    : current.index;

  scenarioPointList.querySelectorAll("[data-scenario-index]").forEach((button) => {
    const index = Number(button.dataset.scenarioIndex);
    const invalid = scenarioValidation?.pointReports[index]?.hasHardCollision;
    button.classList.toggle("active", index === activeIndex);
    button.classList.toggle("bad", Boolean(invalid));
  });
}

function updateScenarioUi() {
  if (!scenarioProgressInput || !scenarioStatus || !scenarioTimeLabel || !scenarioPlayButton) return;
  scenarioProgressInput.value = String(Math.round(state.scenarioProgress * 1000));
  scenarioTimeLabel.textContent = `${Math.round(state.scenarioProgress * 100)}%`;
  scenarioPlayButton.textContent = state.scenarioPlaying ? "Ⅱ" : "▶";

  if (scenarioValidation?.segmentFailures) {
    scenarioStatus.textContent = `Есть ${scenarioValidation.segmentFailures} конфликтных кадров`;
    scenarioStatus.classList.add("bad");
  } else {
    scenarioStatus.textContent = `${scenarioValidation?.checkedSamples ?? 0} кадров без пересечений`;
    scenarioStatus.classList.remove("bad");
  }
  updateScenarioActiveState();
}

function setScenarioProgress(progress) {
  if (scenarioKeyframes.length < 2) return;
  state.scenarioProgress = THREE.MathUtils.clamp(progress, 0, 1);
  const sample = sampleScenario(state.scenarioProgress);
  applyPoseWithQuaternion(sample.position, sample.quaternion);
  updateScenarioUi();
}

function playScenario() {
  if (scenarioKeyframes.length < 2) return;
  if (state.scenarioProgress >= 1) setScenarioProgress(0);
  state.scenarioPlaying = true;
  state.scenarioLastTime = performance.now();
  updateScenarioUi();
}

function pauseScenario() {
  state.scenarioPlaying = false;
  updateScenarioUi();
}

function updateScenarioAnimation(now) {
  if (!state.scenarioPlaying) return;
  const delta = now - state.scenarioLastTime;
  state.scenarioLastTime = now;
  const nextProgress = state.scenarioProgress + delta / scenarioDurationMs;

  if (nextProgress >= 1) {
    state.scenarioPlaying = false;
    setScenarioProgress(1);
    return;
  }

  state.scenarioProgress = nextProgress;
  const sample = sampleScenario(state.scenarioProgress);
  applyPoseWithQuaternion(sample.position, sample.quaternion);
  updateScenarioUi();
}

function setWorkspaceTab(name) {
  state.activeWorkspace = name;
  document.querySelectorAll("[data-workspace-tab]").forEach((button) => {
    const active = button.dataset.workspaceTab === name;
    button.classList.toggle("active", active);
    button.setAttribute("aria-selected", String(active));
  });
  document.querySelectorAll("[data-workspace-panel]").forEach((panel) => {
    const active = panel.dataset.workspacePanel === name;
    panel.classList.toggle("active", active);
    panel.hidden = !active;
  });
  document.querySelector(".panel").scrollTop = 0;
}

function updateScenarioEndpoint(type, pose) {
  if (type === "start") {
    startPose = structuredClone(pose);
    if (scenarioKeyframes.length >= 2) scenarioKeyframes[0].pose = structuredClone(pose);
  } else {
    goalPose = structuredClone(pose);
    if (scenarioKeyframes.length >= 2) scenarioKeyframes[scenarioKeyframes.length - 1].pose = structuredClone(pose);
  }
  scenarioProgressStops = scenarioCumulativeProgress();
  renderScenarioControls();
  updateConfigText();
}

function readSavedConfigs() {
  try {
    const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || "[]");
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function writeSavedConfigs(configs) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(configs));
}

function refreshSavedConfigs(selectedId = "") {
  const configs = readSavedConfigs();
  savedConfigsSelect.innerHTML = [
    '<option value="">Выберите конфигурацию</option>',
    ...configs.map((item) => `<option value="${escapeHtml(item.id)}">${escapeHtml(item.config?.name || "Без названия")}</option>`),
  ].join("");
  savedConfigsSelect.value = configs.some((item) => item.id === selectedId) ? selectedId : "";
  document.querySelector("#delete-config").disabled = !savedConfigsSelect.value;
}

function filenameForConfig() {
  const safeName = projectName
    .toLowerCase()
    .replace(/[^a-zа-яё0-9]+/gi, "-")
    .replace(/^-|-$/g, "")
    .slice(0, 60);
  return `${safeName || "carry-config"}.json`;
}

async function copyCurrentConfig() {
  const text = JSON.stringify(currentConfig(), null, 2);
  await navigator.clipboard.writeText(text);
  showConfigFeedback("Скопировано");
}

function downloadCurrentConfig() {
  const blob = new Blob([JSON.stringify(currentConfig(), null, 2)], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filenameForConfig();
  link.click();
  URL.revokeObjectURL(url);
  showConfigFeedback("Файл скачан");
}

function resize() {
  const rect = canvas.parentElement.getBoundingClientRect();
  renderer.setSize(rect.width, rect.height, false);
  camera.aspect = rect.width / rect.height;
  camera.updateProjectionMatrix();
}

function animate(now = performance.now()) {
  updateScenarioAnimation(now);
  orbit.update();
  renderer.render(scene, camera);
  requestAnimationFrame(animate);
}

document.querySelectorAll("[data-mode]").forEach((button) => {
  button.addEventListener("click", () => {
    state.mode = button.dataset.mode;
    transform.setMode(state.mode);
    document.querySelectorAll("[data-mode]").forEach((item) => {
      item.classList.toggle("active", item === button);
    });
  });
});

spaceToggle.addEventListener("click", () => {
  state.space = state.space === "world" ? "local" : "world";
  transform.setSpace(state.space);
  spaceToggle.classList.toggle("active", state.space === "local");
  spaceToggle.title = state.space === "local" ? "Оси предмета" : "Оси комнаты";
});

document.querySelectorAll("[data-preset]").forEach((button) => {
  button.addEventListener("click", () => applyPreset(button.dataset.preset));
});

document.querySelectorAll("[data-workspace-tab]").forEach((button) => {
  button.addEventListener("click", () => setWorkspaceTab(button.dataset.workspaceTab));
});

configNameInput.addEventListener("change", () => {
  projectName = configNameInput.value.trim() || "Новая конфигурация";
  updateConfigText();
});

objectNameInput.addEventListener("change", () => {
  objectName = objectNameInput.value.trim() || "Предмет";
  rebuildGlass();
  transform.detach();
  transform.attach(glassGroup);
  updateCollision();
  updateConfigText();
});

document.querySelector("#restore-example").addEventListener("click", () => {
  applyConfig(BUILTIN_CONFIG);
  showConfigFeedback("Пример восстановлен");
});

document.querySelector("#clear-scenario").addEventListener("click", () => {
  pauseScenario();
  scenarioKeyframes = [];
  scenarioName = "";
  scenarioValidation = null;
  scenarioProgressStops = [0];
  clearGroup(pathGroup);
  renderScenarioControls();
  updateConfigText();
  showConfigFeedback("Маршрут удалён");
});

document.querySelector("#set-start-pose").addEventListener("click", () => {
  updateScenarioEndpoint("start", poseFromGlass());
  showConfigFeedback("Старт обновлён");
});

document.querySelector("#go-start-pose").addEventListener("click", () => {
  pauseScenario();
  applyPose(startPose);
});

document.querySelector("#set-goal-pose").addEventListener("click", () => {
  updateScenarioEndpoint("goal", poseFromGlass());
  showConfigFeedback("Цель обновлена");
});

document.querySelector("#go-goal-pose").addEventListener("click", () => {
  pauseScenario();
  applyPose(goalPose);
});

document.querySelector("#apply-config").addEventListener("click", () => {
  try {
    const parsed = JSON.parse(configJsonInput.value);
    applyConfig(parsed);
    showConfigFeedback("Конфигурация применена");
  } catch (error) {
    showConfigFeedback(error.message, "bad");
  }
});

document.querySelector("#copy-config").addEventListener("click", () => {
  copyCurrentConfig().catch(() => showConfigFeedback("Не удалось скопировать", "bad"));
});

document.querySelector("#download-config").addEventListener("click", downloadCurrentConfig);
document.querySelector("#upload-config").addEventListener("click", () => document.querySelector("#config-file").click());
document.querySelector("#config-file").addEventListener("change", async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  try {
    const parsed = JSON.parse(await file.text());
    applyConfig(parsed);
    showConfigFeedback("Файл применён");
  } catch (error) {
    showConfigFeedback(error.message, "bad");
  } finally {
    event.target.value = "";
  }
});

document.querySelector("#save-config").addEventListener("click", () => {
  const configs = readSavedConfigs();
  const selectedId = savedConfigsSelect.value;
  const id = selectedId || crypto.randomUUID();
  const entry = { id, config: currentConfig(), savedAt: new Date().toISOString() };
  const index = configs.findIndex((item) => item.id === id);
  if (index >= 0) configs[index] = entry;
  else configs.push(entry);
  writeSavedConfigs(configs);
  refreshSavedConfigs(id);
  showConfigFeedback("Сохранено в браузере");
});

savedConfigsSelect.addEventListener("change", () => {
  document.querySelector("#delete-config").disabled = !savedConfigsSelect.value;
  if (!savedConfigsSelect.value) return;
  const entry = readSavedConfigs().find((item) => item.id === savedConfigsSelect.value);
  if (!entry) return;
  try {
    applyConfig(entry.config);
    showConfigFeedback("Сохранённая конфигурация открыта");
  } catch (error) {
    showConfigFeedback(error.message, "bad");
  }
});

document.querySelector("#delete-config").addEventListener("click", () => {
  const selectedId = savedConfigsSelect.value;
  if (!selectedId) return;
  writeSavedConfigs(readSavedConfigs().filter((item) => item.id !== selectedId));
  refreshSavedConfigs();
  showConfigFeedback("Удалено");
});

window.addEventListener("resize", resize);

applyConfig(BUILTIN_CONFIG);
refreshSavedConfigs();
setWorkspaceTab("scenario");
resize();
animate();
