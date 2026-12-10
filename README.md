# IFC web viewer

A small browser viewer for IFC building models. It opens a sample model straight away, or you can drop your own `.ifc` file on the page. Click an element to see its IFC class, name, GlobalId, storey, property sets and quantities. The sidebar also lets you switch storeys and IFC categories on and off.

It runs entirely in the browser (the IFC is converted on the client), so it can be hosted as a static site on GitHub Pages.

Live: https://ranmdy.github.io/ifc-web-viewer/

![Duplex sample on the live site, with the roof storey and ceilings hidden and an exterior door selected](notes/screenshot.jpg)

The screenshot is from the deployed site. The Roof storey and IFCCOVERING are switched off so you can see into Level 2, and the front door is selected, which shows its Pset_DoorCommon and the Revit property sets that came with the export.

## Running it

```bash
npm install
npm run dev
```

`npm run build` writes the static site to `dist/`. Both commands first copy `web-ifc.wasm` out of node_modules into `public/wasm/`.

## How it's put together

Built on That Open Engine (`@thatopen/components` 3.6.1, `@thatopen/components-front` 3.6.2, `@thatopen/fragments` 3.6.2) with three.js and Vite. `IfcLoader` converts the IFC to fragments in the browser using web-ifc. `Highlighter` handles click selection, and `Hider` handles visibility.

- `src/main.js` sets up the scene, loads the sample or the dropped file, and wires up selection.
- `src/properties.js` reads the selected item with `model.getItemsData()`, following `IsDefinedBy` for psets and quantities, and `ContainedInStructure` / `Decomposes` for the storey.
- `src/visibility.js` builds the storey and category toggles. An element is visible only if both its storey and its category are ticked.

I didn't use the classifier's built-in storey grouping. It only follows containment, so spaces, roof slabs and stair parts didn't switch off with their storey. The details are in `notes/errors.md`, along with everything else that broke along the way.

The fragments worker and the wasm are bundled with the site, so nothing loads from a CDN at runtime.

## Sample model

`public/models/Duplex_A_20110907.ifc` is the architectural model of the Duplex Apartment test files (IFC2x3, exported from Revit 2011). It has 4 storeys and about 1,460 property sets.

Source: BSI (2020) "Duplex Apartment Test Files," buildingSMART International.
https://github.com/buildingsmart-community/Community-Sample-Test-Files/tree/main/IFC%202.3.0.1%20(IFC%202x3)/Duplex%20Apartment
Licensed CC BY 4.0. The file is unmodified.

I also tested loading a second file with `Building-Structural.ifc` from https://github.com/buildingSMART/Sample-Test-Files (CC BY 4.0). It isn't bundled.

## Deploying to GitHub Pages

`.github/workflows/deploy.yml` builds on every push to `main` and publishes `dist/` with the official Pages actions. Pages > Source in the repo settings is set to "GitHub Actions". A push takes under a minute to go live.

A project page is served from `/<repo-name>/`, so the workflow passes `BASE_PATH=/<repo-name>/` to Vite, which here works out to `/ifc-web-viewer/`. For a `<user>.github.io` repo it would have to be `/` instead.

`public/wasm/` is in .gitignore, so the repo never holds the wasm. In CI, `npm run build` triggers the `prebuild` script, which copies `web-ifc.wasm` out of node_modules after `npm ci`. That way the wasm always matches the web-ifc version in the lockfile. On the live site I checked the network tab: the model, wasm and worker all come from `ranmdy.github.io`, and nothing goes to unpkg.

## Known limits

- One model at a time. Loading a new file replaces the old one.
- Quantities only show up if the file has IfcElementQuantity sets. In the Duplex those are only on the spaces (GSA Space Areas). The walls carry their dimensions in Revit psets instead.
- Type property sets (through IsTypedBy) aren't shown, only the ones on the instance.
- Revit exports rooms as solid IfcSpace boxes, so spaces start hidden.
- Large files are limited by browser memory, since the conversion runs in the tab. I haven't tested anything bigger than a few MB.
