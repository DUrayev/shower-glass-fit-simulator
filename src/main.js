import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { TransformControls } from "three/examples/jsm/controls/TransformControls.js";
import "./styles.css";

const MM = 1;
const EPS = 0.5;
const ROTATION_ORDER = "YXZ";

const dims = {
  roomX: 2750,
  roomZ: 2820,
  roomY: 3000,
  doorW: 700,
  doorH: 2300,
  glassW: 1700,
  glassH: 2990,
  glassT: 10,
};

const state = {
  space: "world",
  mode: "translate",
  syncing: false,
  scenarioPlaying: false,
  scenarioProgress: 0,
  scenarioLastTime: 0,
};

const scenarioDurationMs = 18000;

const scenarioKeyframes = [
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
];

const canvas = document.querySelector("#scene");
const transformFields = document.querySelector("#transform-fields");
const dimensionFields = document.querySelector("#dimension-fields");
const statusList = document.querySelector("#status-list");
const mainStatus = document.querySelector("#main-status");
const spaceToggle = document.querySelector("#space-toggle");
const scenarioControls = document.querySelector("#scenario-controls");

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
renderer.shadowMap.type = THREE.PCFSoftShadowMap;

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

const grid = new THREE.GridHelper(5200, 52, 0x9aa5a2, 0xd2d8d6);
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
  { id: "roomX", label: "Стена с проёмом", min: 1000, max: 6000, step: 1, unit: "мм" },
  { id: "roomZ", label: "Глубина комнаты", min: 1000, max: 6000, step: 1, unit: "мм" },
  { id: "roomY", label: "Высота потолка", min: 1800, max: 4500, step: 1, unit: "мм" },
  { id: "doorW", label: "Ширина проёма", min: 300, max: 2500, step: 1, unit: "мм" },
  { id: "doorH", label: "Высота проёма", min: 1800, max: 4500, step: 1, unit: "мм" },
  { id: "glassW", label: "Ширина стекла", min: 300, max: 3200, step: 1, unit: "мм" },
  { id: "glassH", label: "Высота стекла", min: 1000, max: 4200, step: 1, unit: "мм" },
  { id: "glassT", label: "Толщина стекла", min: 4, max: 30, step: 1, unit: "мм" },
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

function makeField(def, parent, onInput) {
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

  numberInput.addEventListener("input", () => update(numberInput.value));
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
  const field = makeField(def, dimensionFields, (value, item) => {
    if (state.syncing) return;
    pauseScenario();
    dims[item.id] = value;
    dims.doorW = Math.min(dims.doorW, dims.roomX - 100);
    dims.doorH = Math.min(dims.doorH, dims.roomY);
    rebuildScene();
  });
  dimensionInputs.set(def.id, field);
}

function setDimensionInput(id, value) {
  const input = dimensionInputs.get(id);
  if (!input) return;
  input.numberInput.value = String(value);
  input.rangeInput.value = String(value);
}

function syncDimensionInputs() {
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

  const halfX = dims.roomX / 2;
  const wallT = 36;
  const doorW = Math.min(dims.doorW, dims.roomX - 100);
  const doorSideW = (dims.roomX - doorW) / 2;

  addBox(
    roomGroup,
    new THREE.Vector3(dims.roomX, 8, dims.roomZ),
    new THREE.Vector3(0, -4, dims.roomZ / 2),
    floorMaterial,
  );

  addBox(
    roomGroup,
    new THREE.Vector3(wallT, dims.roomY, dims.roomZ),
    new THREE.Vector3(-halfX - wallT / 2, dims.roomY / 2, dims.roomZ / 2),
    wallMaterial,
  );
  addBox(
    roomGroup,
    new THREE.Vector3(wallT, dims.roomY, dims.roomZ),
    new THREE.Vector3(halfX + wallT / 2, dims.roomY / 2, dims.roomZ / 2),
    wallMaterial,
  );
  addBox(
    roomGroup,
    new THREE.Vector3(dims.roomX + wallT * 2, dims.roomY, wallT),
    new THREE.Vector3(0, dims.roomY / 2, dims.roomZ + wallT / 2),
    wallMaterial,
  );

  addBox(
    roomGroup,
    new THREE.Vector3(doorSideW, dims.roomY, wallT),
    new THREE.Vector3(-doorW / 2 - doorSideW / 2, dims.roomY / 2, -wallT / 2),
    wallMaterial,
  );
  addBox(
    roomGroup,
    new THREE.Vector3(doorSideW, dims.roomY, wallT),
    new THREE.Vector3(doorW / 2 + doorSideW / 2, dims.roomY / 2, -wallT / 2),
    wallMaterial,
  );

  if (dims.doorH < dims.roomY) {
    addBox(
      roomGroup,
      new THREE.Vector3(doorW, dims.roomY - dims.doorH, wallT),
      new THREE.Vector3(0, dims.doorH + (dims.roomY - dims.doorH) / 2, -wallT / 2),
      wallMaterial,
    );
  }

  addPlane(
    roomGroup,
    new THREE.Vector2(dims.roomX, dims.roomZ),
    new THREE.Vector3(0, dims.roomY, dims.roomZ / 2),
    new THREE.Euler(-Math.PI / 2, 0, 0),
    ceilingMaterial,
  );

  addPlane(
    roomGroup,
    new THREE.Vector2(doorW, dims.doorH),
    new THREE.Vector3(0, dims.doorH / 2, -3),
    new THREE.Euler(0, 0, 0),
    doorMaterial,
  );

  const widthLabel = makeTextSprite(`${dims.roomX} мм`, "#26312e", 38);
  widthLabel.position.set(0, 130, -170);
  labelGroup.add(widthLabel);

  const depthLabel = makeTextSprite(`${dims.roomZ} мм`, "#26312e", 38);
  depthLabel.position.set(halfX + 190, 130, dims.roomZ / 2);
  labelGroup.add(depthLabel);

  const doorLabel = makeTextSprite(`проём ${doorW} мм`, "#236c35", 34);
  doorLabel.position.set(0, Math.min(dims.doorH - 160, 780), -125);
  labelGroup.add(doorLabel);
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

  const label = makeTextSprite(`${dims.glassW} x ${dims.glassH} мм`, "#126e75", 34);
  label.position.set(0, -dims.glassH / 2 - 130, 0);
  glassGroup.add(label);
}

function rebuildScene() {
  dims.doorW = Math.min(dims.doorW, dims.roomX - 100);
  dims.doorH = Math.min(dims.doorH, dims.roomY);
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
}

function updateSliderRanges() {
  const ranges = {
    posX: [-dims.roomX, dims.roomX],
    posY: [-200, dims.roomY + 400],
    posZ: [-1600, dims.roomZ + 900],
  };

  for (const [id, [min, max]] of Object.entries(ranges)) {
    const input = transformInputs.get(id);
    input.numberInput.min = String(min);
    input.numberInput.max = String(max);
    input.rangeInput.min = String(min);
    input.rangeInput.max = String(max);
  }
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
  const presets = {
    "door-edge": {
      position: { x: 0, y: centerY, z: 330 },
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

  const sideCollisions = [];
  if (checks.left < -EPS) sideCollisions.push("левая стена");
  if (checks.right < -EPS) sideCollisions.push("правая стена");
  if (checks.floor < -EPS) sideCollisions.push("пол");
  if (checks.ceiling < -EPS) sideCollisions.push("потолок");
  if (checks.back < -EPS) sideCollisions.push("дальняя стена");

  for (const vertex of vertices) {
    const outside =
      vertex.x < bounds.minX - EPS ||
      vertex.x > bounds.maxX + EPS ||
      vertex.y < bounds.minY - EPS ||
      vertex.y > bounds.maxY + EPS ||
      vertex.z > bounds.maxZ + EPS;
    if (outside && mark) addMarker(vertex);
  }

  const crossingFront = min.z < EPS && max.z > -EPS;
  const frontPoints = crossingFront ? getBoxPlaneIntersection(vertices, "z", 0) : [];
  const outsideDoorPoints = frontPoints.filter(
    (point) =>
      point.x < -dims.doorW / 2 - EPS ||
      point.x > dims.doorW / 2 + EPS ||
      point.y < -EPS ||
      point.y > dims.doorH + EPS,
  );

  if (mark) for (const point of frontPoints) {
    addMarker(point, outsideDoorPoints.includes(point) ? 0xde5b4f : 0x4e9f61, 22);
  }

  const frontCollision = outsideDoorPoints.length > 0;
  const hasHardCollision = sideCollisions.length > 0 || frontCollision;
  const fullyInside = !hasHardCollision && min.z >= -EPS;
  const partlyOutsideThroughDoor = !hasHardCollision && min.z < -EPS && max.z > EPS && crossingFront;
  const outsideFront = !hasHardCollision && min.z < -EPS && !partlyOutsideThroughDoor;
  const tightCeiling = Math.abs(checks.ceiling) <= 2 || Math.abs(checks.floor) <= 2;
  const flatFit = analyzeFlatFit();

  return {
    bounds,
    checks,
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
      ? "Стекло целиком находится внутри комнаты."
      : partlyOutsideThroughDoor
        ? "Стекло частично снаружи, но пересекает переднюю стену в пределах проёма."
        : outsideFront
          ? "Стекло находится перед комнатой и сейчас не задевает переднюю стену."
          : "Стекло не помещается в текущем положении.",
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
        ? `На плоскости входа стекло выходит за проём ${dims.doorW} x ${dims.doorH} мм.`
        : `На плоскости входа стекло проходит через проём ${dims.doorW} x ${dims.doorH} мм.`
      : "Стекло сейчас не пересекает плоскость дверного проёма.",
  });

  rows.push({
    tone: tightCeiling ? "warn" : checks.ceiling < 0 ? "bad" : "good",
    text: `Зазор до потолка: ${signedMm(checks.ceiling)}; до пола: ${signedMm(checks.floor)}.`,
  });

  rows.push({
    tone: flatFit.fits ? "good" : "bad",
    text: flatFit.fits
      ? `Лёжа на полу стекло ${dims.glassH} x ${dims.glassW} мм помещается при повороте около ${Math.round(radToDeg(flatFit.best.angle))}°.`
      : `Лёжа на полу стекло ${dims.glassH} x ${dims.glassW} мм не помещается: лучший вариант всё равно даёт превышение примерно ${Math.round(flatFit.best.score)} мм.`,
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

const scenarioProgressStops = scenarioCumulativeProgress();

function sampleScenario(progress) {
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
          <strong>${keyframe.name}</strong>
          <small>${keyframe.note}</small>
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
  if (!scenarioValidation) return;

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
  if (!scenarioPointList) return;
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
  if (!scenarioProgressInput || !scenarioStatus || !scenarioTimeLabel) return;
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
  state.scenarioProgress = THREE.MathUtils.clamp(progress, 0, 1);
  const sample = sampleScenario(state.scenarioProgress);
  applyPoseWithQuaternion(sample.position, sample.quaternion);
  updateScenarioUi();
}

function playScenario() {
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
  spaceToggle.title = state.space === "local" ? "Оси стекла" : "Оси комнаты";
});

document.querySelectorAll("[data-preset]").forEach((button) => {
  button.addEventListener("click", () => applyPreset(button.dataset.preset));
});

window.addEventListener("resize", resize);

syncDimensionInputs();
renderScenarioControls();
rebuildScene();
setScenarioProgress(0);
resize();
animate();
