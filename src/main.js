import * as THREE from "three";
import * as OBC from "@thatopen/components";
import * as OBF from "@thatopen/components-front";
// Ship the fragments worker with the app instead of FragmentsManager.getWorker(),
// which pulls it from unpkg at runtime.
import workerUrl from "@thatopen/fragments/worker?url";

import { showProperties, clearProperties } from "./properties.js";
import { buildVisibilityPanel, clearVisibilityPanel } from "./visibility.js";

const SAMPLE_URL = `${import.meta.env.BASE_URL}models/Duplex_A_20110907.ifc`;

const statusEl = document.getElementById("status");
const setStatus = (text) => (statusEl.textContent = text);

const components = new OBC.Components();

const world = components.get(OBC.Worlds).create();
world.scene = new OBC.SimpleScene(components);
world.renderer = new OBC.SimpleRenderer(components, document.getElementById("viewer"));
world.camera = new OBC.SimpleCamera(components);

components.init();
world.scene.setup();
world.scene.three.background = new THREE.Color("#e9ecef");
world.camera.controls.setLookAt(20, 15, 20, 0, 0, 0);

components.get(OBC.Grids).create(world);

const fragments = components.get(OBC.FragmentsManager);
fragments.init(workerUrl);

world.camera.controls.addEventListener("update", () => fragments.core.update());

fragments.list.onItemSet.add(({ value: model }) => {
  model.useCamera(world.camera.three);
  world.scene.three.add(model.object);
  fragments.core.update(true);
});

// Coplanar faces (slab tops vs floor finishes) flicker badly otherwise.
// Same trick as the That Open examples.
fragments.core.models.materials.list.onItemSet.add(({ value: material }) => {
  if (!("isLodMaterial" in material && material.isLodMaterial)) {
    material.polygonOffset = true;
    material.polygonOffsetUnits = 1;
    material.polygonOffsetFactor = Math.random();
  }
});

const ifcLoader = components.get(OBC.IfcLoader);
await ifcLoader.setup({
  autoSetWasm: false,
  wasm: { path: `${import.meta.env.BASE_URL}wasm/`, absolute: true },
});

const highlighter = components.get(OBF.Highlighter);
highlighter.setup({ world });
highlighter.zoomToSelection = false;

highlighter.events.select.onHighlight.add((modelIdMap) => showProperties(fragments, modelIdMap));
highlighter.events.select.onClear.add(() => clearProperties());

let currentModelId = null;

async function loadIfc(bytes, name) {
  if (currentModelId) {
    await highlighter.clear();
    await fragments.core.disposeModel(currentModelId);
    clearProperties();
    clearVisibilityPanel();
  }

  setStatus(`Converting ${name}...`);
  const started = performance.now();

  const model = await ifcLoader.load(bytes, true, name, {
    processData: {
      progressCallback: (progress) => setStatus(`Converting ${name}... ${Math.round(progress * 100)}%`),
    },
  });
  currentModelId = model.modelId;

  // build the panel first so spaces are already hidden when the camera arrives
  await buildVisibilityPanel(components);

  const seconds = ((performance.now() - started) / 1000).toFixed(1);
  setStatus(`${name} loaded in ${seconds} s`);

  // fitToItems animates and only resolves when the transition ends, which in a
  // background tab can take seconds, so don't hold the load up for it
  world.camera.fitToItems({ [model.modelId]: new Set(await model.getLocalIds()) });
}

async function loadSample() {
  try {
    setStatus("Downloading sample...");
    const response = await fetch(SAMPLE_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status} for ${SAMPLE_URL}`);
    const bytes = new Uint8Array(await response.arrayBuffer());
    await loadIfc(bytes, "Duplex_A_20110907");
  } catch (err) {
    console.error(err);
    setStatus(`Could not load the sample: ${err.message}`);
  }
}

async function loadFile(file) {
  if (!file) return;
  if (!file.name.toLowerCase().endsWith(".ifc")) {
    setStatus(`${file.name} is not an .ifc file`);
    return;
  }
  try {
    const bytes = new Uint8Array(await file.arrayBuffer());
    await loadIfc(bytes, file.name.replace(/\.ifc$/i, ""));
  } catch (err) {
    console.error(err);
    setStatus(`Could not load ${file.name}: ${err.message}`);
  }
}

document.getElementById("file-input").addEventListener("change", (event) => {
  loadFile(event.target.files[0]);
  event.target.value = "";
});

document.getElementById("load-sample").addEventListener("click", loadSample);

// dragenter/dragleave fire for every child element, so count them
let dragDepth = 0;
window.addEventListener("dragenter", (event) => {
  event.preventDefault();
  dragDepth++;
  document.body.classList.add("dragging");
});
window.addEventListener("dragleave", () => {
  dragDepth = Math.max(0, dragDepth - 1);
  if (dragDepth === 0) document.body.classList.remove("dragging");
});
window.addEventListener("dragover", (event) => event.preventDefault());
window.addEventListener("drop", (event) => {
  event.preventDefault();
  dragDepth = 0;
  document.body.classList.remove("dragging");
  loadFile(event.dataTransfer.files[0]);
});

loadSample();
