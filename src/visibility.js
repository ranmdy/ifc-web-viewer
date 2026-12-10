import * as OBC from "@thatopen/components";

const storeyList = document.getElementById("storey-list");
const categoryList = document.getElementById("category-list");

// Revit exports rooms as solid boxes, which hide everything inside them.
// Start with them switched off.
const HIDDEN_BY_DEFAULT = new Set(["IFCSPACE"]);

let groups = [];

export function clearVisibilityPanel() {
  groups = [];
  storeyList.innerHTML = "";
  categoryList.innerHTML = "";
}

export async function buildVisibilityPanel(components) {
  const fragments = components.get(OBC.FragmentsManager);
  const hider = components.get(OBC.Hider);
  const onChange = () => applyVisibility(hider);

  clearVisibilityPanel();

  const storeys = await groupByStorey(fragments);
  const categories = await groupByCategory(components);
  addToggles(storeys, storeyList, onChange);
  addToggles(categories, categoryList, onChange);

  await applyVisibility(hider);
}

// I started with classifier.byIfcBuildingStorey(), but it only follows
// ContainsElements. Anything that hangs off the storey through IfcRelAggregates
// (spaces) or sits one level deeper (roof slabs under IfcRoof, flights and
// railings under IfcStair) was left out, so hiding "Roof" left the roof on.
// Walk IsDecomposedBy all the way down instead.
async function groupByStorey(fragments) {
  const byName = new Map();

  for (const [modelId, model] of fragments.list) {
    const found = await model.getItemsOfCategories([/^IFCBUILDINGSTOREY$/]);
    const storeyIds = Object.values(found).flat();
    if (storeyIds.length === 0) continue;

    const storeys = await model.getItemsData(storeyIds, {
      attributesDefault: true,
      relations: {
        ContainsElements: { attributes: true, relations: false },
        IsDecomposedBy: { attributes: true, relations: false },
      },
    });

    for (const storey of storeys) {
      const name = storey.Name?.value ?? `Storey #${storey._localId?.value}`;
      const direct = localIdsOf([...(storey.ContainsElements ?? []), ...(storey.IsDecomposedBy ?? [])]);
      const ids = await withChildren(model, direct);

      if (!byName.has(name)) byName.set(name, {});
      OBC.ModelIdMapUtils.append(byName.get(name), modelId, ...ids);
    }
  }

  return [...byName].map(([name, items]) => ({ name, items }));
}

async function withChildren(model, localIds) {
  const all = new Set(localIds);
  let frontier = [...localIds];

  while (frontier.length > 0) {
    const items = await model.getItemsData(frontier, {
      attributesDefault: false,
      relations: { IsDecomposedBy: { attributes: true, relations: false } },
    });
    frontier = [];
    for (const child of localIdsOf(items.flatMap((item) => item.IsDecomposedBy ?? []))) {
      if (all.has(child)) continue;
      all.add(child);
      frontier.push(child);
    }
  }

  return [...all];
}

function localIdsOf(items) {
  return items.map((item) => item._localId?.value).filter((id) => id !== undefined);
}

async function groupByCategory(components) {
  const classifier = components.get(OBC.Classifier);

  // Start clean for every model. The finder has to be cleared too: byCategory
  // only makes groups for categories the finder hasn't seen yet, so after
  // clearing just the classifier, IFCWALL etc. vanished on the second model.
  classifier.list.clear();
  components.get(OBC.ItemsFinder).list.clear();
  await classifier.byCategory({ classificationName: "Categories" });

  const list = classifier.list.get("Categories");
  if (!list) return [];

  const result = [];
  for (const [name, group] of list) {
    result.push({ name, items: await group.get() });
  }
  return result;
}

function addToggles(list, container, onChange) {
  const sorted = list
    .map((entry) => ({ ...entry, count: countItems(entry.items) }))
    .filter((entry) => entry.count > 0)
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));

  if (sorted.length === 0) {
    container.innerHTML = '<p class="hint">None found.</p>';
    return;
  }

  for (const entry of sorted) {
    entry.visible = !HIDDEN_BY_DEFAULT.has(entry.name);
    groups.push(entry);

    const label = document.createElement("label");
    label.className = "toggle";
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.checked = entry.visible;
    checkbox.addEventListener("change", () => {
      entry.visible = checkbox.checked;
      onChange();
    });
    const text = document.createElement("span");
    text.textContent = entry.name;
    const count = document.createElement("span");
    count.className = "count";
    count.textContent = entry.count;
    label.append(checkbox, text, count);
    container.append(label);
  }
}

function countItems(modelIdMap) {
  return Object.values(modelIdMap).reduce((sum, ids) => sum + ids.size, 0);
}

// An element is shown only if both its storey and its category are ticked,
// so rebuild the hidden set from scratch instead of toggling groups one by one.
async function applyVisibility(hider) {
  const hidden = OBC.ModelIdMapUtils.join(groups.filter((g) => !g.visible).map((g) => g.items));
  await hider.set(true);
  if (!OBC.ModelIdMapUtils.isEmpty(hidden)) await hider.set(false, hidden);
}
