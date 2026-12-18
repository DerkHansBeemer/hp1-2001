# HP1 (PC, 2001) — Modulaire Three.js r128 Build (Route A — v5)

Volledige 2001 PC hoofdcast live in `werkplaats_1i.html`-splitsing voor GitHub Pages: **Harry** (`skharryMesh_posed.obj` + 4 texturesheets uit `skharryMesh.mtl`), **Perkamentus** (`skdumbledoreMesh.obj` + 4 texturesheets) én **Ron** (`skronMesh.obj` + 3 texturesheets).
Er is niets gewijzigd of versimpeld aan architectuur, 0% Z-fighting tunnels (`x = ±16.04` / wanden `x = ±16.45`), trap-physics (`maxY = 7.0`), 12 Smekkies, raycast-camera, 3-vinger iOS multi-touch, orkestrale `Audio2001` en de 15-slots 🎨 Bitmap Studio.

## Structuur
- `index.html`, `style.css`, `.nojekyll`
- `js/error-trap.js` — globale foutbadge en toast
- `js/audio-2001.js` — `Audio2001` (ConvolverNode kasteelgalm + ondergrond-voetstappen)
- `js/assets-2001.js` — `SharedAssets`, materialen, prefabs, `buildCharacter2001` (veilige fallback), Smekkies & burst
- `js/obj-loader-2001.js` — dependency-vrije 2001 `.obj`-loader (sRGB, `flipY`, `alphaTest`, auto-schaal, voeten op `y = 0`, kijkrichting `-Z`, plus `isPlayer` loopcadans/leuning/landingsveer)
- `js/dim1-entreehal.js` — `buildScene()` (Entreehal + live Perkamentus & Ron `.obj`-koppeling)
- `js/engine.js` — `state`, `SafeStorage`, Bitmap Studio UI, physics, iOS multi-touch, live Harry `.obj`-koppeling, `init` & `animate`
- `assets/models/` — `skharryMesh.obj` *(ongewijzigde T-pose bron)*, `skharryMesh_posed.obj` *(ontspannen A-pose 76°/14° uit exacte FBX-botgewichten)*, `skharryMesh.mtl/.fbx`, `skdumbledoreMesh.obj/.mtl/.fbx`, `skronMesh.obj/.mtl/.fbx`
- `assets/textures/` — `skharryTex0..3.png` *(`Tex2` bril omgezet naar RGBA-cutout met transparante achtergrond)*, `skdumbledoreTex0..3.png` *(`Tex3` RGBA transparante halvemaanbril)*, `skronTex0..2.png`

## GitHub Pages activeren / updaten
1. Upload de **inhoud** van deze zip naar de root van je repo (`index.html` direct in root).
2. Zet **Settings → Pages → Build and deployment** op `Deploy from a branch` → `main` / `/ (root)` → **Save**.
3. Open je Pages-URL op iPhone en controleer of de melding **"2001 Harry + Perkamentus + Ron (.obj) geladen"** verschijnt zonder rode `⚠ FOUT`-badge.
