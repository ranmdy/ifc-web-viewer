const panel = document.getElementById("properties");

// Only follow the relations I actually show. Asking for everything walks the
// whole graph (DefinesOccurrence points back to every element sharing the pset).
const ITEM_CONFIG = {
  attributesDefault: true,
  relations: {
    IsDefinedBy: { attributes: true, relations: true },
    DefinesOccurrence: { attributes: false, relations: false },
    ContainedInStructure: { attributes: true, relations: false },
    Decomposes: { attributes: true, relations: false },
  },
};

const HIDDEN_ATTRIBUTES = new Set(["_localId", "_category", "_guid"]);

export function clearProperties() {
  panel.innerHTML = '<p class="hint">Click an element in the model.</p>';
}

export async function showProperties(fragments, modelIdMap) {
  const [modelId, localIds] = Object.entries(modelIdMap)[0] ?? [];
  const localId = localIds ? [...localIds][0] : undefined;
  if (localId === undefined) return clearProperties();

  const model = fragments.list.get(modelId);
  const [item] = await model.getItemsData([localId], ITEM_CONFIG);
  if (!item) return clearProperties();

  panel.innerHTML = "";

  // walls, doors etc. are contained in a storey, spaces are aggregated under
  // it, and roof slabs or stair flights are parts of another element
  const parent = item.Decomposes?.[0];
  const parentIsStorey = parent && value(parent._category) === "IFCBUILDINGSTOREY";
  const storey = item.ContainedInStructure?.[0] ?? (parentIsStorey ? parent : undefined);
  const summary = [
    ["IFC class", value(item._category)],
    ["Name", value(item.Name)],
    ["GlobalId", value(item._guid) ?? value(item.GlobalId)],
    ["Storey", storey ? value(storey.Name) : undefined],
  ];
  if (parent && !parentIsStorey) {
    summary.push(["Part of", `${value(parent._category)} ${value(parent.Name) ?? ""}`.trim()]);
  }
  panel.append(table(summary));

  const attributes = Object.entries(item)
    .filter(([key, attr]) => !HIDDEN_ATTRIBUTES.has(key) && !Array.isArray(attr) && key !== "Name" && key !== "GlobalId")
    .map(([key, attr]) => [key, value(attr)]);
  panel.append(group("Attributes", attributes, false));

  const definitions = item.IsDefinedBy ?? [];
  const psets = definitions.filter((d) => value(d._category) === "IFCPROPERTYSET");
  const qsets = definitions.filter((d) => value(d._category) === "IFCELEMENTQUANTITY");

  for (const pset of psets) {
    const rows = (pset.HasProperties ?? []).map((prop) => [value(prop.Name), value(prop.NominalValue)]);
    panel.append(group(value(pset.Name) ?? "Property set", rows, true));
  }

  for (const qset of qsets) {
    const rows = (qset.Quantities ?? []).map((q) => [value(q.Name), quantityValue(q)]);
    panel.append(group(value(qset.Name) ?? "Quantities", rows, true));
  }

  if (psets.length === 0 && qsets.length === 0) {
    const note = document.createElement("p");
    note.className = "hint";
    note.textContent = "No property sets or quantities on this element.";
    panel.append(note);
  }
}

function value(attr) {
  if (attr === undefined || attr === null) return undefined;
  if (typeof attr === "object" && "value" in attr) return attr.value;
  return attr;
}

// IfcQuantityLength has LengthValue, IfcQuantityArea has AreaValue, and so on
function quantityValue(quantity) {
  const key = Object.keys(quantity).find((k) => k.endsWith("Value"));
  return key ? value(quantity[key]) : undefined;
}

function group(title, rows, open) {
  const details = document.createElement("details");
  details.open = open;
  const summary = document.createElement("summary");
  summary.textContent = title;
  details.append(summary, table(rows));
  return details;
}

function table(rows) {
  const tableEl = document.createElement("table");
  for (const [key, val] of rows) {
    const tr = tableEl.insertRow();
    tr.insertCell().textContent = key ?? "";
    tr.insertCell().textContent = format(val);
  }
  return tableEl;
}

function format(val) {
  if (val === undefined || val === null || val === "") return "-";
  if (typeof val === "boolean") return val ? "True" : "False";
  // Revit writes 2.900000000000013 instead of 2.9
  if (typeof val === "number" && !Number.isInteger(val)) return String(Number(val.toFixed(4)));
  return String(val);
}
