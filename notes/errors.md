# Errors and surprises

Running log of what broke while building this, in the order I hit it.

## 2026-12-09, docs pages missing for the parts I needed

The tutorial pages for the Highlighter and for item data (`getItemsData`, psets) on docs.thatopen.com return 404. The IfcLoader, FragmentsManager, Hider, Classifier and Worlds pages are fine. I worked from the type definitions shipped in the packages instead (`node_modules/@thatopen/*/dist/index.d.ts`), which have decent doc comments. Versions used: components 3.6.1, components-front 3.6.2, fragments 3.6.2, web-ifc 0.0.81, three 0.187.0. Pinned exactly in package.json because the API has moved a lot between releases.

## 2026-12-09, autoSetWasm would build a broken URL

Not hit at runtime, found while reading the source. `IfcLoader.autoSetWasm()` reads the web-ifc version from the components package's peerDependencies and drops it into an unpkg URL. In 3.6.1 that peer is `">=0.0.77"`, so the URL becomes `https://unpkg.com/web-ifc@>=0.0.77/`. It also means a runtime dependency on unpkg. Fixed by setting `autoSetWasm: false` and copying `web-ifc.wasm` from node_modules into `public/wasm/` with the `copy-wasm` npm script (it runs before dev and build).

The fragments worker has the same CDN issue: the docs use `FragmentsManager.getWorker()`, which fetches it from unpkg. I import `@thatopen/fragments/worker?url` instead so Vite ships it with the build. Checked in the network tab that nothing goes to unpkg.

## 2026-12-09, spaces had no storey and ignored the storey toggle

Clicking a room showed Storey "-". Revit puts IfcSpace under the storey with IfcRelAggregates, not containment, so `ContainedInStructure` is empty. In the panel I now fall back to `Decomposes` when the parent is an IfcBuildingStorey.

Same cause on the visibility side: `classifier.byIfcBuildingStorey()` only follows `ContainsElements`. First fix was a second `aggregateItemRelations(..., "IsDecomposedBy")` pass.

## 2026-12-09, hiding the Roof storey left the roof on

The first fix wasn't enough. The green roof slab is a part of an IfcRoof, which is what sits in the storey, and stair flights, railings and members hang under IfcStair in the same way. They are one level deeper than either relation reaches. Replaced the classifier for storeys with my own grouping in `visibility.js`: start from each storey's contained and aggregated items, then walk `IsDecomposedBy` until nothing new turns up. Level 1 went from 52 to 72 elements and Roof from 8 to 9. In the panel, those child parts now get a "Part of" row (e.g. IFCROOF ...).

## 2026-12-09, categories missing after loading a second file

Dropped the buildingSMART Building-Structural.ifc after the Duplex and only got IFCBUILDINGELEMENTPROXY, IFCCHIMNEY and IFCDISCRETEACCESSORY. IFCBEAM, IFCWALL and IFCFOOTING were gone. `ItemsFinder.addFromCategories()` skips any category that already has a finder query, and `byCategory()` only creates groups for the ones it returns. I was clearing the classifier but not the finder. Fixed by clearing `ItemsFinder.list` as well before classifying.

## 2026-12-09, load time jumped from 1.9 s to 9.1 s

Happened after I switched to `world.camera.fitToItems()`. It animates the camera and only resolves when the transition ends, and the preview tab was in the background, so frames were throttled. The camera move isn't needed to finish loading, so it isn't awaited any more and the visibility panel builds first. Back to about 2 s.

## 2026-12-09, chunk size warning on build

`vite build` warns that `index-*.js` is over 500 kB (4.9 MB, 778 kB gzipped). That's @thatopen/components as one bundle, so there's nothing useful to split. Raised `chunkSizeWarningLimit` in vite.config.js. Still open, and probably not worth fixing: the fragments worker is copied unminified (1.3 MB) because the package only exports `worker.mjs`, not `worker.min.mjs`.

## 2026-12-10, first Pages deploy

No errors. The first Deploy run passed in 43 s. The live site loads the Duplex in about 2.3 s, and the wasm and worker are served from the Pages domain. I was worried the ignored `public/wasm/` would leave the build without the wasm, but `prebuild` runs inside `npm run build` on the runner as well, so it gets copied there too.

## 2026-12-25, final pass

Re-read the README against the code and the sample file. Checked: the version numbers match package.json, the 1,459 property sets and 4 storeys are what the file contains, and the sample's SHA-256 matches the file I downloaded. The claim that quantities only exist on spaces holds too (all 21 IfcElementQuantity sets, GSA Space Areas, are attached to IfcSpace). Fixed two small things: the sample source link had unencoded brackets in it, and I'd written that a deploy takes "under a minute" when the latest took 62 s.

One thing still open: I could not reach https://ranmdy.github.io/ifc-web-viewer/ from my network today. curl timed out on all three Pages IPs and the browser pane timed out too, while github.com and the API answered, githubstatus.com reported everything operational, and the last three Deploy runs are green. It looks like a network problem on my side rather than the site, but I haven't confirmed the site loads since 2026-12-10.
