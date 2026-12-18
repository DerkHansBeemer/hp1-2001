(function () {
  var HP1 = window.HP1 = window.HP1 || {};

  /* =========================================================================
     BUILD ENTREEHAL (STAP 1I)
     ========================================================================= */
  function buildScene() {
    var state = HP1.state;
    var scene = HP1.scene;
    var SharedAssets = HP1.SharedAssets;
    var SafeStorage = HP1.SafeStorage;
    var STORAGE_KEY = HP1.STORAGE_KEY;
    var applyDataUrlToSlot = HP1.applyDataUrlToSlot;
    var A = HP1.Assets;
    var getMaterials = A.getMaterials, addSolidBox = A.addSolidBox, addPropCol = A.addPropCol,
        buildWallWithPortal = A.buildWallWithPortal, createGreatHallPreview = A.createGreatHallPreview,
        createBarrelVault = A.createBarrelVault, createGothicRoseWindow = A.createGothicRoseWindow,
        createPersianCarpet = A.createPersianCarpet, createHallLantern = A.createHallLantern,
        createArmorStand = A.createArmorStand, createHBrazierPillar = A.createHBrazierPillar,
        createBroomShieldCluster = A.createBroomShieldCluster, createHouseCrest = A.createHouseCrest,
        createRichPortrait = A.createRichPortrait, buildCharacter2001 = A.buildCharacter2001,
        createBlobShadow = A.createBlobShadow, spawnSmekkies = A.spawnSmekkies;

    var mats = getMaterials();
    scene.add(new THREE.HemisphereLight(0xd8b482, 0x3a2d36, 0.76));
    var keyLight = new THREE.DirectionalLight(0xffdfa8, 0.54); keyLight.position.set(6, 14, 8); scene.add(keyLight);

    addSolidBox(scene, 0, -0.25, 1, 32, 0.5, 30, mats.floor, true, 'stone', false);
    var ceil = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('ceilPlane', function () { var cg = new THREE.PlaneGeometry(34, 32); cg.rotateX(Math.PI / 2); return cg; }), mats.oak));
    ceil.position.set(0, 14.0, 1); scene.add(ceil);

    var instBeams = SharedAssets.mark(new THREE.InstancedMesh(SharedAssets.getGeo('ceilBeam', function () { return new THREE.BoxGeometry(32, 0.60, 0.55); }), mats.oak, 5));
    var bd = new THREE.Object3D();
    [-11, -5, 1, 7, 13].forEach(function (bz, idx) { bd.position.set(0, 13.70, bz); bd.updateMatrix(); instBeams.setMatrixAt(idx, bd.matrix); });
    instBeams.instanceMatrix.needsUpdate = true; scene.add(instBeams);

    createPersianCarpet(scene);
    [[0, 13.6, 27.2, 0.85], [0, -12.6, 27.2, 0.85], [-13.6, 0.5, 0.85, 25.35], [13.6, 0.5, 0.85, 25.35]].forEach(function (q) {
      var g = new THREE.PlaneGeometry(q[2], q[3]); g.rotateX(-Math.PI / 2);
      var uv = g.attributes.uv; for (var i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * q[2], uv.getY(i) * q[3]);
      SharedAssets.mark(g); var m = SharedAssets.mark(new THREE.Mesh(g, mats.qf)); m.position.set(q[0], 0.015, q[1]); scene.add(m);
    });

    buildWallWithPortal(scene, { axis: 'x', pos: 16.3, minU: -8, maxU: 16, baseY: 0, topY: 14.0, portalU: 1.0, portalW: 5.6, portalH: 5.2, inwardSign: -1, wallMat: mats.warm, doorMode: 'openInward', plinth: true, corniceYs: [4.2, 8.4, 13.4] }, mats);
    createGreatHallPreview(scene, mats);
    buildWallWithPortal(scene, { axis: 'x', pos: -16.3, minU: -8, maxU: 16, baseY: 0, topY: 14.0, portalU: 1.0, portalW: 4.4, portalH: 4.8, inwardSign: 1, wallMat: mats.warm, doorMode: 'closed', plinth: true, corniceYs: [4.2, 8.4, 13.4] }, mats);
    buildWallWithPortal(scene, { axis: 'z', pos: 16.3, minU: -16, maxU: 16, baseY: 0, topY: 14.0, portalU: 0.0, portalW: 4.8, portalH: 5.6, inwardSign: -1, wallMat: mats.warm, doorMode: 'closed', archDepth: 1.10, plinth: true, corniceYs: [4.2, 8.4, 13.4] }, mats);

    addSolidBox(scene, 16.3, 2.0, -11.0, 0.6, 4.0, 6.0, mats.cool, false, 'stone', true, 0.52, 0.68);
    buildWallWithPortal(scene, { axis: 'x', pos: 16.3, minU: -14, maxU: -8, baseY: 4.0, topY: 14.0, portalU: -11.0, portalW: 4.4, portalH: 4.6, circularR: 2.2, inwardSign: -1, wallMat: mats.warm, doorMode: 'none', plinth: false, corniceYs: [8.6, 13.4] }, mats);
    createBarrelVault(scene, 1, 14.0, mats);

    addSolidBox(scene, -16.3, 2.0, -11.0, 0.6, 4.0, 6.0, mats.cool, false, 'stone', true, 0.52, 0.68);
    buildWallWithPortal(scene, { axis: 'x', pos: -16.3, minU: -14, maxU: -8, baseY: 4.0, topY: 14.0, portalU: -11.0, portalW: 4.4, portalH: 4.6, circularR: 2.2, inwardSign: 1, wallMat: mats.warm, doorMode: 'none', plinth: false, corniceYs: [8.6, 13.4] }, mats);
    createBarrelVault(scene, -1, 14.0, mats);

    [-15.95, 15.95].forEach(function (px) { addSolidBox(scene, px, 7.0, -8.0, 0.45, 14.0, 0.45, mats.arch, false, 'stone', true); });

    addSolidBox(scene, 0, 2.0, -14.3, 32, 4.0, 0.6, mats.cool, false, 'stone', true, 0.48, 0.62);
    addSolidBox(scene, 0, 9.0, -14.3, 32, 10.0, 0.6, mats.warm, false, 'stone', true, 0.65, 0.72);
    [-3.6, 3.6].forEach(function (px) { addSolidBox(scene, px, 9.0, -13.9, 0.55, 10.0, 0.35, mats.arch, false, 'stone', true); });
    createGothicRoseWindow(scene, mats);

    // 5 ARCHITECTURE & ENVIRONMENT BITMAP STUDIO SLOTS (STAP 1I)
    state.artSlots['wall_sandstone'] = {
      id: 'wall_sandstone', title: 'Muur: Zandsteen (Warm)', loc: 'Entreezaal wanden', isTile: true,
      mat: mats.warm, defaultTex: mats.warm.map, defaultThumb: mats.warm.map.image.toDataURL('image/jpeg', 0.8),
      view: { x: 8.0, y: 0, z: 4.0, yaw: -Math.PI / 2, pitch: -0.05 }
    };
    state.artSlots['wall_purple_stone'] = {
      id: 'wall_purple_stone', title: 'Muur: Grijs-Paars Steen', loc: 'Nissen & Tongewelf-tunnels', isTile: true,
      mat: mats.cool, extraMats: [mats.coolVault], defaultTex: mats.cool.map, defaultThumb: mats.cool.map.image.toDataURL('image/jpeg', 0.8),
      view: { x: 13.8, y: 4.0, z: -11.0, yaw: -Math.PI / 2, pitch: 0.08 }
    };
    state.artSlots['floor_tiles'] = {
      id: 'floor_tiles', title: 'Vloer: Kasteelplavuizen', loc: 'Entreezaal & Bovenbordes', isTile: true,
      mat: mats.floor, defaultTex: mats.floor.map, defaultThumb: mats.floor.map.image.toDataURL('image/jpeg', 0.8),
      view: { x: 0.0, y: 0.0, z: 10.5, yaw: 0.0, pitch: 0.36 }
    };
    state.artSlots['wood_door'] = {
      id: 'wood_door', title: 'Hout: Paneeldeuren', loc: 'Grote Zaal & Ingangen', isTile: true,
      mat: mats.door, defaultTex: mats.door.map, defaultThumb: mats.door.map.image.toDataURL('image/jpeg', 0.8),
      view: { x: 11.2, y: 0.0, z: 1.0, yaw: -Math.PI / 2, pitch: -0.04 }
    };
    state.artSlots['rose_window'] = {
      id: 'rose_window', title: 'Roosraam: Glas-in-lood', loc: 'Noordwand bovenbordes', isTile: false,
      mat: SharedAssets.mat.m_roseDisc, defaultTex: SharedAssets.mat.m_roseDisc.map, defaultThumb: SharedAssets.mat.m_roseDisc.map.image.toDataURL('image/jpeg', 0.8),
      view: { x: 0.0, y: 4.0, z: -8.8, yaw: 0.0, pitch: -0.32 }
    };

    // Upper Landing Floor strictly x = -16.00..+16.00 (ZERO overlap with tunnel floor at ±16.04!)
    addSolidBox(scene, 0, 3.8, -11.0, 32.0, 0.4, 6.0, mats.floor, true, 'stone', false);
    addSolidBox(scene, 0, 1.8, -11.0, 6.1, 3.6, 6.0, mats.bal, false, 'wood', true);

    var instSteps = SharedAssets.mark(new THREE.InstancedMesh(SharedAssets.getGeo('stairStep12', function () { return new THREE.BoxGeometry(6.04, 4.0 / 12, 0.54); }), mats.oak, 12));
    var sd = new THREE.Object3D();
    for (var s = 0; s < 12; s++) { sd.position.set(0, (s + 1) * (4.0 / 12) - 2.0 / 24, -2.0 - (s + 0.5) * 0.5); sd.updateMatrix(); instSteps.setMatrixAt(s, sd.matrix); }
    instSteps.instanceMatrix.needsUpdate = true; scene.add(instSteps);

    var cheekGeo = SharedAssets.getGeo('stairCheekTri', function () {
      var cheekShape = new THREE.Shape(); cheekShape.moveTo(0, 0); cheekShape.lineTo(6.0, 0); cheekShape.lineTo(6.0, 4.0); cheekShape.closePath();
      var cg = new THREE.ExtrudeGeometry(cheekShape, { depth: 0.30, bevelEnabled: false }); cg.rotateY(Math.PI / 2); return cg;
    });
    var cheekPanGeo = SharedAssets.getGeo('stairCheekPan', function () { return new THREE.BoxGeometry(0.06, 1.4, 2.8); });
    var railGeo = SharedAssets.getGeo('stairRail', function () { return new THREE.BoxGeometry(0.32, 1.1, 7.2); });
    [-3.05, 3.05].forEach(function (bx) {
      var cheek = SharedAssets.mark(new THREE.Mesh(cheekGeo, mats.oak)); cheek.position.set(bx - 0.15, 0.0, -2.0); scene.add(cheek); state.camObstacles.push(cheek);
      var pan = SharedAssets.mark(new THREE.Mesh(cheekPanGeo, mats.oakDark)); pan.position.set(bx + (bx > 0 ? 0.14 : -0.14), 1.1, -6.2); scene.add(pan);
      var rail = SharedAssets.mark(new THREE.Mesh(railGeo, mats.bal)); rail.position.set(bx, 2.55, -5.0); rail.rotation.x = Math.atan2(4.0, 6.0); scene.add(rail); state.camObstacles.push(rail);
    });
    state.colliders.push({ minX: -3.40, maxX: -2.95, minY: 0.0, maxY: 7.0, minZ: -8.25, maxZ: -1.75, isFloor: false });
    state.colliders.push({ minX:  2.95, maxX:  3.40, minY: 0.0, maxY: 7.0, minZ: -8.25, maxZ: -1.75, isFloor: false });

    var balGeo = SharedAssets.getGeo('balSpan', function () { return new THREE.BoxGeometry(12.95, 1.05, 0.26); });
    [-9.525, 9.525].forEach(function (rx) { var bal = SharedAssets.mark(new THREE.Mesh(balGeo, mats.bal)); bal.position.set(rx, 4.52, -8.05); scene.add(bal); state.camObstacles.push(bal); });
    state.colliders.push({ minX: -16.0, maxX: -2.95, minY: 4.0, maxY: 7.0, minZ: -8.30, maxZ: -7.85, isFloor: false });
    state.colliders.push({ minX:  2.95, maxX:  16.0, minY: 4.0, maxY: 7.0, minZ: -8.30, maxZ: -7.85, isFloor: false });

    createHallLantern(scene, -3.6, 0.0, -1.6, mats, true);
    createHallLantern(scene,  3.6, 0.0, -1.6, mats, true);
    createHallLantern(scene, -3.6, 4.0, -8.2, mats, false);
    createHallLantern(scene,  3.6, 4.0, -8.2, mats, false);

    createArmorStand(scene,  15.1, 0.0, -2.6, -Math.PI / 2, mats);
    createArmorStand(scene,  15.1, 0.0,  4.6, -Math.PI / 2, mats);
    createArmorStand(scene, -15.1, 0.0, -2.6,  Math.PI / 2, mats);
    createArmorStand(scene, -15.1, 0.0,  4.6,  Math.PI / 2, mats);
    createArmorStand(scene,  -2.8, 4.0, -13.3, 0, mats);
    createArmorStand(scene,   2.8, 4.0, -13.3, 0, mats);

    createHBrazierPillar(scene, -3.8, 14.6, mats, true);
    createHBrazierPillar(scene,  3.8, 14.6, mats, false);
    createHBrazierPillar(scene, 14.4,  8.5, mats, false);

    createBroomShieldCluster(scene, -6.2, 6.6, -13.80, mats);
    createBroomShieldCluster(scene,  6.2, 6.6, -13.80, mats);

    // ALL 10 REPLACEABLE ART BITMAP STUDIO SLOTS (6 PAINTINGS + 4 HOUSE CRESTS)
    createRichPortrait(scene, 'p_edelman',  'Edelman met rode baret',   'Oostwand (z = -4.5)', 'nobleman',  15.88, 2.5, -4.5, -Math.PI / 2, { x: 11.8, y: 0, z: -4.5, yaw: -Math.PI / 2, pitch: -0.05 }, mats);
    createRichPortrait(scene, 'p_geleerde', 'Middeleeuwse Geleerde',    'Oostwand (z = +6.6)', 'scholar',   15.88, 2.5,  6.6, -Math.PI / 2, { x: 11.8, y: 0, z:  6.6, yaw: -Math.PI / 2, pitch: -0.05 }, mats);
    createRichPortrait(scene, 'p_sterren',  'Blauwe Sterren & Puntmuts','Westwand (z = -4.5)', 'witchhat', -15.88, 2.5, -4.5,  Math.PI / 2, { x:-11.8, y: 0, z: -4.5, yaw:  Math.PI / 2, pitch: -0.05 }, mats);
    createRichPortrait(scene, 'p_tovenaar', 'Oude Tovenaar met Bol',    'Westwand (z = +6.6)', 'elder',    -15.88, 2.5,  6.6,  Math.PI / 2, { x:-11.8, y: 0, z:  6.6, yaw:  Math.PI / 2, pitch: -0.05 }, mats);
    createRichPortrait(scene, 'p_nis_w',    'Nis-portret West',         'Nis West (x=-10.5)',  'nis_w',    -10.5,  2.1,-13.85, 0,            { x:-10.5, y: 0, z:-10.2, yaw:  0.0,         pitch: -0.04 }, mats);
    createRichPortrait(scene, 'p_nis_o',    'Nis-portret Oost',         'Nis Oost (x=+10.5)',  'nis_o',     10.5,  2.1,-13.85, 0,            { x: 10.5, y: 0, z:-10.2, yaw:  0.0,         pitch: -0.04 }, mats);

    createHouseCrest(scene, 'crest_gryffindor', 'Wapen: Gryffindor', 'Westwand (z = +4.2)', 'gryffindor', -15.88, 6.8,  4.2,  Math.PI / 2, { x:-10.0, y: 0, z:  4.2, yaw:  Math.PI / 2, pitch: -0.26 }, mats);
    createHouseCrest(scene, 'crest_ravenclaw',  'Wapen: Ravenclaw',  'Westwand (z = -2.2)', 'ravenclaw',  -15.88, 6.8, -2.2,  Math.PI / 2, { x:-10.0, y: 0, z: -2.2, yaw:  Math.PI / 2, pitch: -0.26 }, mats);
    createHouseCrest(scene, 'crest_hufflepuff', 'Wapen: Hufflepuff', 'Oostwand (z = +4.2)', 'hufflepuff',  15.88, 6.8,  4.2, -Math.PI / 2, { x: 10.0, y: 0, z:  4.2, yaw: -Math.PI / 2, pitch: -0.26 }, mats);
    createHouseCrest(scene, 'crest_slytherin',  'Wapen: Slytherin',  'Oostwand (z = -2.2)', 'slytherin',   15.88, 6.8, -2.2, -Math.PI / 2, { x: 10.0, y: 0, z: -2.2, yaw: -Math.PI / 2, pitch: -0.26 }, mats);

    // Load any previously saved custom bitmaps from SafeStorage
    var saved = SafeStorage.get(STORAGE_KEY, {});
    if (saved && typeof saved === 'object') {
      Object.keys(saved).forEach(function (sid) {
        if (state.artSlots[sid] && typeof saved[sid] === 'string') applyDataUrlToSlot(sid, saved[sid], false);
      });
    }

    var dumbledore = buildCharacter2001({ height: 1.95, hair: 0xebeef2, baseHex: '#631d25', shadeHex: '#481218', trimHex: '#d4a644', eyeColor: 0x2563eb, glasses: true, halfMoon: true, dumbledore: true });
    dumbledore.position.set(-2.2, 0.0, 1.5); dumbledore.rotation.y = Math.PI;
    scene.add(dumbledore); state.npcs.push(dumbledore); createBlobShadow(scene, -2.2, 0.0, 1.5, 1.05, 1.05); addPropCol(-2.2, 0, 1.5, 0.42, 1.95, 0.42);

    var reportObjLoaded = HP1.reportObjLoaded || function (label) {
      if (window.showToast) window.showToast('2001 ' + label + ' (.obj) geladen');
    };

    // Originele 2001 PC Perkamentus (.obj + 4 texturesheets uit skdumbledoreMesh.mtl) — kijkt in OBJ naar +X
    if (HP1.loadObj2001) {
      HP1.loadObj2001({
        objUrl: 'assets/models/skdumbledoreMesh.obj',
        targetHeight: 1.95,
        faceYawOffset: Math.PI / 2,
        materials: {
          'Mat':   { map: 'assets/textures/skdumbledoreTex0.png', roughness: 0.90, metalness: 0.0, doubleSide: true },
          'Mat_1': { map: 'assets/textures/skdumbledoreTex1.png', roughness: 0.88, metalness: 0.0, doubleSide: true },
          'Mat_2': { map: 'assets/textures/skdumbledoreTex2.png', roughness: 0.92, metalness: 0.0, doubleSide: true },
          'Mat_3': { map: 'assets/textures/skdumbledoreTex3.png', roughness: 0.34, metalness: 0.35, doubleSide: true, alphaTest: 0.42 }
        }
      }, function (realDumbledore) {
        realDumbledore.position.copy(dumbledore.position);
        realDumbledore.rotation.copy(dumbledore.rotation);
        scene.add(realDumbledore);
        var idx = state.npcs.indexOf(dumbledore);
        if (idx >= 0) state.npcs[idx] = realDumbledore;
        else state.npcs.push(realDumbledore);
        scene.remove(dumbledore);
        reportObjLoaded('Perkamentus');
      }, function (err) {
        if (window.console && console.warn) console.warn('Perkamentus OBJ fallback actief:', err);
      });
    }

    var ron = buildCharacter2001({ height: 1.48, hair: 0xd15822, baseHex: '#23262e', shadeHex: '#171920', trimHex: '#8b1818', eyeColor: 0x2563eb, tie: true, freckles: true });
    ron.position.set(2.4, 0.0, 2.2); ron.rotation.y = Math.PI;
    scene.add(ron); state.npcs.push(ron); createBlobShadow(scene, 2.4, 0.0, 2.2, 0.90, 0.90); addPropCol(2.4, 0, 2.2, 0.42, 1.50, 0.42);

    // Originele 2001 PC Ron (.obj + 3 texturesheets uit skronMesh.mtl) — kijkt in OBJ naar -X
    if (HP1.loadObj2001) {
      HP1.loadObj2001({
        objUrl: 'assets/models/skronMesh.obj',
        targetHeight: 1.48,
        faceYawOffset: -Math.PI / 2,
        materials: {
          'skronTex0': { map: 'assets/textures/skronTex0.png', roughness: 0.90, metalness: 0.0, doubleSide: true },
          'skronTex1': { map: 'assets/textures/skronTex1.png', roughness: 0.85, metalness: 0.0, doubleSide: true },
          'skronTex2': { map: 'assets/textures/skronTex2.png', roughness: 0.88, metalness: 0.0, doubleSide: true }
        }
      }, function (realRon) {
        realRon.position.copy(ron.position);
        realRon.rotation.copy(ron.rotation);
        scene.add(realRon);
        var idxR = state.npcs.indexOf(ron);
        if (idxR >= 0) state.npcs[idxR] = realRon;
        else state.npcs.push(realRon);
        scene.remove(ron);
        reportObjLoaded('Ron');
      }, function (err) {
        if (window.console && console.warn) console.warn('Ron OBJ fallback actief:', err);
      });
    }

    spawnSmekkies(scene);
  }

  HP1.buildScene = buildScene;
})();
