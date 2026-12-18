(function () {
  var HP1 = window.HP1 = window.HP1 || {};

  /* SHARED ASSETS CACHE (userData.shared = true) */
  var SharedAssets = {
    tex: {}, geo: {}, mat: {},
    mark: function (obj) { if (!obj) return obj; obj.userData = obj.userData || {}; obj.userData.shared = true; return obj; },
    getTex: function (key, w, h, drawFn, repeat) {
      if (this.tex[key]) return this.tex[key];
      var c = document.createElement('canvas'); c.width = w; c.height = h;
      var ctx = c.getContext('2d'); if (ctx) drawFn(ctx, w, h);
      var t = new THREE.CanvasTexture(c); t.encoding = THREE.sRGBEncoding;
      if (repeat) { t.wrapS = THREE.RepeatWrapping; t.wrapT = THREE.RepeatWrapping; }
      this.mark(t); this.tex[key] = t; return t;
    },
    getGeo: function (key, buildFn) { if (this.geo[key]) return this.geo[key]; var g = buildFn(); this.mark(g); this.geo[key] = g; return g; },
    getMat: function (key, buildFn) { if (this.mat[key]) return this.mat[key]; var m = buildFn(); this.mark(m); this.mat[key] = m; return m; }
  };

  function applyTexelLock(geo, w, h, d, tile) {
    tile = tile || 2.0;
    var uv = geo.attributes.uv; if (!uv || uv.count !== 24) return;
    var sc = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
    for (var f = 0; f < 6; f++) for (var k = 0; k < 4; k++) {
      var i = f * 4 + k; uv.setXY(i, uv.getX(i) * (sc[f][0] / tile), uv.getY(i) * (sc[f][1] / tile));
    }
    uv.needsUpdate = true;
  }

  function applyVerticalAO(geom, bottomFactor, topFactor) {
    if (!geom || !geom.attributes || !geom.attributes.position) return geom;
    geom.computeBoundingBox();
    var bb = geom.boundingBox, minY = bb.min.y, spanY = Math.max(0.001, bb.max.y - minY);
    var pos = geom.attributes.position, cols = new Float32Array(pos.count * 3);
    var bf = bottomFactor !== undefined ? bottomFactor : 0.62, tf = topFactor !== undefined ? topFactor : 0.72;
    for (var i = 0; i < pos.count; i++) {
      var nY = (pos.getY(i) - minY) / spanY, ao = 1.0;
      if (nY < 0.28) { var t0 = nY / 0.28; ao = bf + (1.0 - bf) * (t0 * t0 * (3 - 2 * t0)); }
      else if (nY > 0.76) { var t1 = (nY - 0.76) / 0.24; ao = 1.0 - (1.0 - tf) * (t1 * t1 * (3 - 2 * t1)); }
      cols[i * 3] = ao; cols[i * 3 + 1] = ao * (0.98 + 0.02 * ao); cols[i * 3 + 2] = ao * (0.95 + 0.05 * ao);
    }
    geom.setAttribute('color', new THREE.BufferAttribute(cols, 3));
    return geom;
  }

  function getBlobShadowMat() {
    var tex = SharedAssets.getTex('blob_shadow_1h', 128, 128, function (ctx, s) {
      var g = ctx.createRadialGradient(s / 2, s / 2, 4, s / 2, s / 2, s / 2);
      g.addColorStop(0.0, 'rgba(10, 6, 3, 0.62)'); g.addColorStop(0.48, 'rgba(10, 6, 3, 0.32)');
      g.addColorStop(0.82, 'rgba(10, 6, 3, 0.07)'); g.addColorStop(1.0, 'rgba(10, 6, 3, 0.0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    }, false);
    return SharedAssets.getMat('m_blobShadow', function () {
      return new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -3 });
    });
  }

  function createBlobShadow(parent, x, y, z, scaleX, scaleZ) {
    var geo = SharedAssets.getGeo('blobShadowPlane', function () { var pg = new THREE.PlaneGeometry(1.0, 1.0); pg.rotateX(-Math.PI / 2); return pg; });
    var m = SharedAssets.mark(new THREE.Mesh(geo, getBlobShadowMat()));
    m.position.set(x, y + 0.015, z); m.scale.set(scaleX, 1, scaleZ !== undefined ? scaleZ : scaleX);
    m.renderOrder = 2; parent.add(m); return m;
  }

  function makeGlowSprite(colorRgba, size) {
    var tex = SharedAssets.getTex('glow_' + colorRgba, 128, 128, function (ctx, s) {
      var g = ctx.createRadialGradient(s / 2, s / 2, 2, s / 2, s / 2, s / 2);
      g.addColorStop(0, 'rgba(255,248,215,0.88)'); g.addColorStop(0.38, colorRgba); g.addColorStop(1, 'rgba(0,0,0,0)');
      ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    }, false);
    var mat = SharedAssets.getMat('glow_mat_' + colorRgba, function () {
      return new THREE.SpriteMaterial({ map: tex, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
    });
    var sp = new THREE.Sprite(mat); SharedAssets.mark(sp); sp.scale.set(size, size, 1); return sp;
  }

  function createMatteRobeTexture(baseHex, shadeHex, trimHex) {
    return SharedAssets.getTex('matte_robe_1h_' + baseHex + '_' + shadeHex + '_' + (trimHex || 'n'), 256, 256, function (ctx, s) {
      ctx.fillStyle = baseHex; ctx.fillRect(0, 0, s, s);
      var folds = 8;
      for (var i = 0; i < folds; i++) {
        var x0 = (i / folds) * s, w = s / folds;
        var g = ctx.createLinearGradient(x0, 0, x0 + w, 0);
        g.addColorStop(0.0, shadeHex); g.addColorStop(0.45, baseHex); g.addColorStop(0.65, baseHex); g.addColorStop(1.0, shadeHex);
        ctx.fillStyle = g; ctx.globalAlpha = 0.35; ctx.fillRect(x0, 0, w, s);
      }
      ctx.globalAlpha = 1.0;
      for (var y = 0; y < s; y += 4) { ctx.fillStyle = (y % 8 === 0) ? 'rgba(0,0,0,0.035)' : 'rgba(255,255,255,0.015)'; ctx.fillRect(0, y, s, 2); }
      var vg = ctx.createLinearGradient(0, 0, 0, s);
      vg.addColorStop(0.0, 'rgba(255,255,255,0.02)'); vg.addColorStop(0.82, 'rgba(0,0,0,0.02)'); vg.addColorStop(1.0, 'rgba(0,0,0,0.16)');
      ctx.fillStyle = vg; ctx.fillRect(0, 0, s, s);
      if (trimHex) { ctx.fillStyle = trimHex; ctx.fillRect(0, s - 12, s, 12); }
    }, true);
  }

  function getMaterials() {
    var warmTex = SharedAssets.getTex('warm_stone', HP1.TEX_SIZE, HP1.TEX_SIZE, function (ctx, s) {
      ctx.fillStyle = '#5c4124'; ctx.fillRect(0, 0, s, s);
      var rh = s / 3, cw = s / 2;
      for (var r = 0; r < 3; r++) {
        var off = (r % 2) * (cw * 0.5);
        for (var col = -1; col <= 2; col++) {
          var h = Math.sin(r * 17.3 + col * 31.7) * 14;
          var x = col * cw + off + 2, y = r * rh + 2, w = cw - 4, bh = rh - 4;
          var g = ctx.createLinearGradient(x, y, x, y + bh);
          g.addColorStop(0, 'rgb(' + ((204 + h) | 0) + ',' + ((152 + h * 0.8) | 0) + ',' + ((78 + h * 0.5) | 0) + ')');
          g.addColorStop(1, 'rgb(' + ((168 + h) | 0) + ',' + ((120 + h * 0.7) | 0) + ',' + ((58 + h * 0.5) | 0) + ')');
          ctx.fillStyle = g; ctx.fillRect(x, y, w, bh);
          ctx.fillStyle = 'rgba(255,240,210,0.12)'; ctx.fillRect(x, y, w, 2);
        }
      }
    }, true);

    var stoneBump = SharedAssets.getTex('stone_bump', HP1.TEX_SIZE, HP1.TEX_SIZE, function (ctx, s) {
      ctx.fillStyle = '#d0d0d0'; ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#383838'; ctx.lineWidth = Math.max(3, s / 64);
      var rh = s / 3, cw = s / 2;
      for (var r = 0; r <= 3; r++) {
        ctx.beginPath(); ctx.moveTo(0, r * rh); ctx.lineTo(s, r * rh); ctx.stroke();
        var off = (r % 2) * (cw * 0.5);
        for (var col = 0; col <= 2; col++) { ctx.beginPath(); ctx.moveTo(col * cw + off, r * rh); ctx.lineTo(col * cw + off, (r + 1) * rh); ctx.stroke(); }
      }
    }, true);

    var coolTex = SharedAssets.getTex('cool_stone', HP1.TEX_SIZE, HP1.TEX_SIZE, function (ctx, s) {
      ctx.fillStyle = '#332d40'; ctx.fillRect(0, 0, s, s);
      var rh = s / 3, cw = s / 2;
      for (var r = 0; r < 3; r++) {
        var off = (r % 2) * (cw * 0.5);
        for (var col = -1; col <= 2; col++) {
          var h = Math.cos(r * 23.1 + col * 41.3) * 10;
          var x = col * cw + off + 2, y = r * rh + 2, w = cw - 4, bh = rh - 4;
          ctx.fillStyle = 'rgb(' + ((100 + h) | 0) + ',' + ((93 + h) | 0) + ',' + ((117 + h) | 0) + ')';
          ctx.fillRect(x, y, w, bh);
          ctx.fillStyle = 'rgba(195,188,225,0.09)'; ctx.fillRect(x, y, w, 2);
        }
      }
    }, true);

    var carvedTex = SharedAssets.getTex('carved_sand', HP1.TEX_SIZE, HP1.TEX_SIZE, function (ctx, s) {
      var g = ctx.createLinearGradient(0, 0, s, s); g.addColorStop(0, '#d2ad76'); g.addColorStop(1, '#a67f4a');
      ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = 'rgba(65,42,20,0.28)'; ctx.lineWidth = Math.max(2, s / 90);
      for (var y = s / 4; y < s; y += s / 4) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(s, y); ctx.stroke(); }
      for (var x = s / 3; x < s; x += s / 3) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, s); ctx.stroke(); }
    }, true);

    var floorTex = SharedAssets.getTex('floor_stone', HP1.TEX_SIZE, HP1.TEX_SIZE, function (ctx, s) {
      ctx.fillStyle = '#634525'; ctx.fillRect(0, 0, s, s);
      var st = s / 2;
      for (var y = 0; y < 2; y++) for (var x = 0; x < 2; x++) {
        var h = ((x * 29 + y * 53) % 18) - 9;
        ctx.fillStyle = 'rgb(' + (178 + h) + ',' + (134 + h) + ',' + (76 + (h >> 1)) + ')';
        ctx.fillRect(x * st + 2, y * st + 2, st - 4, st - 4);
      }
    }, true);

    var oakTex = SharedAssets.getTex('oak_wood', HP1.TEX_SIZE, HP1.TEX_SIZE, function (ctx, s) {
      ctx.fillStyle = '#482b16'; ctx.fillRect(0, 0, s, s);
      for (var y = 0; y < s; y += 3) { ctx.fillStyle = (y % 6 === 0) ? 'rgba(20,10,4,0.20)' : 'rgba(130,85,42,0.11)'; ctx.fillRect(0, y, s, 1.5); }
    }, true);

    var doorTex = SharedAssets.getTex('door_oak', HP1.TEX_SIZE, HP1.TEX_SIZE, function (ctx, s) {
      ctx.fillStyle = '#331d0f'; ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#4d2815';
      ctx.fillRect(s * 0.12, s * 0.08, s * 0.76, s * 0.38); ctx.fillRect(s * 0.12, s * 0.54, s * 0.76, s * 0.38);
      ctx.strokeStyle = '#180c06'; ctx.lineWidth = Math.max(4, s / 48);
      ctx.strokeRect(s * 0.12, s * 0.08, s * 0.76, s * 0.38); ctx.strokeRect(s * 0.12, s * 0.54, s * 0.76, s * 0.38);
    }, true);

    var qfTex = SharedAssets.getTex('quatrefoil', HP1.TEX_SIZE, HP1.TEX_SIZE, function (ctx, s) {
      ctx.fillStyle = '#201812'; ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#c49d5a'; ctx.lineWidth = Math.max(3, s / 34); ctx.strokeRect(4, 4, s - 8, s - 8);
      var cx = s * 0.5, cy = s * 0.5, r = s * 0.175; ctx.fillStyle = '#3e3328';
      [[cx - r, cy], [cx + r, cy], [cx, cy - r], [cx, cy + r]].forEach(function (pt) {
        ctx.beginPath(); ctx.arc(pt[0], pt[1], r * 0.9, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#d4b272'; ctx.lineWidth = Math.max(2, s / 46); ctx.stroke();
      });
    }, true);

    var balTex = SharedAssets.getTex('gothic_bal', HP1.TEX_SIZE, HP1.TEX_SIZE, function (ctx, s) {
      ctx.fillStyle = '#3b2314'; ctx.fillRect(0, 0, s, s);
      var aw = s / 4;
      for (var i = 0; i < 4; i++) {
        var x0 = i * aw + aw * 0.14, x1 = (i + 1) * aw - aw * 0.14, xm = (x0 + x1) * 0.5;
        ctx.fillStyle = '#1b0f07'; ctx.beginPath(); ctx.moveTo(x0, s * 0.88); ctx.lineTo(x0, s * 0.36);
        ctx.quadraticCurveTo(x0, s * 0.14, xm, s * 0.06); ctx.quadraticCurveTo(x1, s * 0.14, x1, s * 0.36);
        ctx.lineTo(x1, s * 0.88); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#78502e'; ctx.lineWidth = 3; ctx.stroke();
      }
    }, true);

    var hPlaque = SharedAssets.getTex('h_plaque', 128, 128, function (ctx, s) {
      ctx.fillStyle = '#c29c64'; ctx.fillRect(0, 0, s, s);
      ctx.strokeStyle = '#6e5028'; ctx.lineWidth = 6; ctx.strokeRect(5, 5, s - 10, s - 10);
      ctx.fillStyle = '#4a3216'; ctx.font = 'bold 84px Georgia'; ctx.textAlign = 'center'; ctx.textBaseline = 'middle';
      ctx.fillText('H', s / 2 + 2, s / 2 + 4); ctx.fillStyle = '#f2da9e'; ctx.fillText('H', s / 2, s / 2 + 2);
    }, false);

    return {
      warm: SharedAssets.getMat('m_warm', function () { return new THREE.MeshStandardMaterial({ map: warmTex, bumpMap: stoneBump, bumpScale: 0.03, roughness: 0.86, vertexColors: true }); }),
      cool: SharedAssets.getMat('m_cool', function () { return new THREE.MeshStandardMaterial({ map: coolTex, bumpMap: stoneBump, bumpScale: 0.03, roughness: 0.88, vertexColors: true }); }),
      coolVault: SharedAssets.getMat('m_coolVault', function () { return new THREE.MeshStandardMaterial({ map: coolTex, bumpMap: stoneBump, bumpScale: 0.025, roughness: 0.88, side: THREE.BackSide }); }),
      arch: SharedAssets.getMat('m_arch', function () { return new THREE.MeshStandardMaterial({ map: carvedTex, roughness: 0.78 }); }),
      floor: SharedAssets.getMat('m_floor', function () { return new THREE.MeshStandardMaterial({ map: floorTex, roughness: 0.76 }); }),
      oak: SharedAssets.getMat('m_oak', function () { return new THREE.MeshStandardMaterial({ map: oakTex, roughness: 0.85 }); }),
      oakDark: SharedAssets.getMat('m_oakDark', function () { return new THREE.MeshStandardMaterial({ color: 0x26150a, roughness: 0.90 }); }),
      door: SharedAssets.getMat('m_door', function () { return new THREE.MeshStandardMaterial({ map: doorTex, roughness: 0.82 }); }),
      bal: SharedAssets.getMat('m_bal', function () { return new THREE.MeshStandardMaterial({ map: balTex, roughness: 0.85 }); }),
      qf: SharedAssets.getMat('m_qf', function () { return new THREE.MeshStandardMaterial({ map: qfTex, roughness: 0.74, polygonOffset: true, polygonOffsetFactor: -1 }); }),
      hPlaque: SharedAssets.getMat('m_hPlaque', function () { return new THREE.MeshStandardMaterial({ map: hPlaque, roughness: 0.72 }); }),
      gold: SharedAssets.getMat('m_gold', function () { return new THREE.MeshStandardMaterial({ color: 0xd4a644, metalness: 0.62, roughness: 0.34 }); }),
      brass: SharedAssets.getMat('m_brass', function () { return new THREE.MeshStandardMaterial({ color: 0xd8aa4c, metalness: 0.75, roughness: 0.30 }); }),
      iron: SharedAssets.getMat('m_iron', function () { return new THREE.MeshStandardMaterial({ color: 0x1a1c22, metalness: 0.68, roughness: 0.36 }); }),
      silver: SharedAssets.getMat('m_silver', function () { return new THREE.MeshStandardMaterial({ color: 0xb8bec8, metalness: 0.68, roughness: 0.30 }); }),
      lanternGlass: SharedAssets.getMat('m_lanternGlass', function () { return new THREE.MeshStandardMaterial({ color: 0xfff4d6, emissive: 0xffcc77, emissiveIntensity: 0.75, roughness: 0.28 }); })
    };
  }

  /* =========================================================================
     ARCHITECTURE HELPERS (buildWallWithPortal + ZERO Z-FIGHTING TUNNELS)
     ========================================================================= */
  function addSolidBox(parent, x, y, z, w, h, d, mat, isFloor, surface, occlude, aoBottom, aoTop) {
    if (w <= 0.02 || h <= 0.02 || d <= 0.02) return null;
    var geo = new THREE.BoxGeometry(w, h, d);
    applyTexelLock(geo, w, h, d, 2.0);
    if (aoBottom !== undefined) applyVerticalAO(geo, aoBottom, aoTop !== undefined ? aoTop : 0.72);
    SharedAssets.mark(geo);
    var m = new THREE.Mesh(geo, mat); m.position.set(x, y, z);
    SharedAssets.mark(m); parent.add(m);
    HP1.state.colliders.push({ minX: x - w / 2, maxX: x + w / 2, minY: y - h / 2, maxY: y + h / 2, minZ: z - d / 2, maxZ: z + d / 2, isFloor: !!isFloor, surface: surface || 'stone' });
    if (occlude !== false) HP1.state.camObstacles.push(m);
    return m;
  }

  function addPropCol(x, y, z, hw, h, hd) {
    HP1.state.colliders.push({ minX: x - hw, maxX: x + hw, minY: y, maxY: y + h, minZ: z - hd, maxZ: z + hd, isFloor: false });
  }

  function createTudorArchSurround(openW, openH, depth, matStone, doorMode, matDoor, circularR, mats) {
    var grp = new THREE.Group(); SharedAssets.mark(grp);
    var hw = openW / 2, pad = 0.56;
    var archGeo = SharedAssets.getGeo('arch_' + openW + '_' + openH + '_' + depth + '_' + (circularR ? 'c' : 't'), function () {
      var sh = new THREE.Shape();
      sh.moveTo(-hw - pad, 0); sh.lineTo(-hw - pad, openH + (circularR ? 0.0 : pad));
      sh.lineTo(hw + pad, openH + (circularR ? 0.0 : pad)); sh.lineTo(hw + pad, 0); sh.lineTo(hw, 0);
      if (circularR) { var springH = openH - circularR; sh.lineTo(hw, springH); sh.absarc(0, springH, circularR, 0, Math.PI, false); }
      else {
        var h0 = openH * 0.65; sh.lineTo(hw, h0);
        sh.bezierCurveTo(hw, openH * 0.92, hw * 0.45, openH * 0.98, 0, openH);
        sh.bezierCurveTo(-hw * 0.45, openH * 0.98, -hw, openH * 0.92, -hw, h0);
      }
      sh.lineTo(-hw, 0); sh.closePath();
      var g = new THREE.ExtrudeGeometry(sh, { depth: depth, curveSegments: 24, bevelEnabled: false });
      g.translate(0, 0, -depth / 2); return g;
    });
    grp.add(SharedAssets.mark(new THREE.Mesh(archGeo, matStone)));

    if (doorMode && doorMode !== 'none' && matDoor) {
      var h0d = openH * 0.65;
      var leafLGeo = SharedAssets.getGeo('doorL_' + hw + '_' + openH, function () {
        var shL = new THREE.Shape(); shL.moveTo(0, 0); shL.lineTo(hw, 0); shL.lineTo(hw, openH);
        shL.bezierCurveTo(hw * 0.55, openH * 0.98, 0, openH * 0.92, 0, h0d); shL.closePath();
        return new THREE.ExtrudeGeometry(shL, { depth: 0.16, curveSegments: 18, bevelEnabled: false });
      });
      var leafRGeo = SharedAssets.getGeo('doorR_' + hw + '_' + openH, function () {
        var shR = new THREE.Shape(); shR.moveTo(0, 0); shR.lineTo(-hw, 0); shR.lineTo(-hw, openH);
        shR.bezierCurveTo(-hw * 0.55, openH * 0.98, 0, openH * 0.92, 0, h0d); shR.closePath();
        return new THREE.ExtrudeGeometry(shR, { depth: 0.16, curveSegments: 18, bevelEnabled: false });
      });
      var ringGeo = SharedAssets.getGeo('doorRing', function () { return new THREE.TorusGeometry(0.10, 0.024, 6, 14); });

      var pL = new THREE.Group(); pL.position.set(-hw, 0, 0);
      pL.add(SharedAssets.mark(new THREE.Mesh(leafLGeo, matDoor)));
      var rL = SharedAssets.mark(new THREE.Mesh(ringGeo, mats.brass)); rL.position.set(hw - 0.26, 2.0, 0.18); pL.add(rL);
      if (doorMode === 'openInward') pL.rotation.y = 1.48;
      SharedAssets.mark(pL); grp.add(pL);

      var pR = new THREE.Group(); pR.position.set(hw, 0, 0);
      pR.add(SharedAssets.mark(new THREE.Mesh(leafRGeo, matDoor)));
      var rR = SharedAssets.mark(new THREE.Mesh(ringGeo, mats.brass)); rR.position.set(-hw + 0.26, 2.0, 0.18); pR.add(rR);
      if (doorMode === 'openInward') pR.rotation.y = -1.48;
      SharedAssets.mark(pR); grp.add(pR);
    }
    return grp;
  }

  function buildWallWithPortal(parent, o, mats) {
    var thick = 0.6, h = o.topY - o.baseY;
    var pMin = o.portalU - o.portalW / 2, pMax = o.portalU + o.portalW / 2;
    var leftW = pMin - o.minU, rightW = o.maxU - pMax, topH = o.topY - (o.baseY + o.portalH);

    function placeSeg(uCenter, uLen, yCenter, yLen, dOffset, dThick, mat, isCol, aoB, aoT) {
      if (uLen <= 0.02 || yLen <= 0.02) return;
      var x = o.axis === 'x' ? o.pos + dOffset : uCenter, z = o.axis === 'z' ? o.pos + dOffset : uCenter;
      var w = o.axis === 'x' ? dThick : uLen, d = o.axis === 'z' ? dThick : uLen;
      if (isCol) addSolidBox(parent, x, yCenter, z, w, yLen, d, mat, false, 'stone', true, aoB, aoT);
      else {
        var g = new THREE.BoxGeometry(w, yLen, d); applyTexelLock(g, w, yLen, d, 2.0); SharedAssets.mark(g);
        var m = new THREE.Mesh(g, mat); m.position.set(x, yCenter, z); SharedAssets.mark(m); parent.add(m);
      }
    }

    placeSeg(o.minU + leftW / 2, leftW, o.baseY + h / 2, h, 0, thick, o.wallMat, true, 0.62, 0.70);
    placeSeg(pMax + rightW / 2, rightW, o.baseY + h / 2, h, 0, thick, o.wallMat, true, 0.62, 0.70);
    placeSeg(o.portalU, o.portalW, o.baseY + o.portalH + topH / 2, topH, 0, thick, o.wallMat, true, 0.85, 0.70);

    var trimOff = o.inwardSign * (thick / 2 + 0.10);
    if (o.plinth !== false) {
      placeSeg(o.minU + leftW / 2, leftW, o.baseY + 0.20, 0.40, trimOff, 0.22, mats.arch, false);
      placeSeg(pMax + rightW / 2, rightW, o.baseY + 0.20, 0.40, trimOff, 0.22, mats.arch, false);
    }
    (o.corniceYs || []).forEach(function (cy) {
      if (cy <= o.baseY + o.portalH + 0.55) {
        placeSeg(o.minU + leftW / 2, leftW, cy, 0.24, trimOff, 0.24, mats.arch, false);
        placeSeg(pMax + rightW / 2, rightW, cy, 0.24, trimOff, 0.24, mats.arch, false);
      } else {
        placeSeg((o.minU + o.maxU) / 2, o.maxU - o.minU, cy, 0.24, trimOff, 0.24, mats.arch, false);
      }
    });

    var arch = createTudorArchSurround(o.portalW, o.portalH, o.archDepth || 0.68, mats.arch, o.doorMode, mats.door, o.circularR, mats);
    if (o.axis === 'x') { arch.rotation.y = o.inwardSign < 0 ? -Math.PI / 2 : Math.PI / 2; arch.position.set(o.pos, o.baseY, o.portalU); }
    else { arch.rotation.y = o.inwardSign < 0 ? Math.PI : 0; arch.position.set(o.portalU, o.baseY, o.pos); }
    parent.add(arch);

    if (o.doorMode === 'closed') placeSeg(o.portalU, o.portalW, o.baseY + o.portalH / 2, o.portalH, 0, 0.4, mats.door, true);
  }

  /* WARM GREAT HALL INTERIOR VISTA (x = 16.04..28) */
  function createGreatHallPreview(parent, mats) {
    var gh = new THREE.Group(); SharedAssets.mark(gh);
    addSolidBox(gh, 22.04, -0.25, 1.0, 12.0, 0.5, 14.0, mats.floor, true, 'stone', false);
    var ghBackTex = SharedAssets.getTex('gh_amber_glow_1h', 256, 256, function (ctx, s) {
      var g = ctx.createRadialGradient(s / 2, s * 0.58, 12, s / 2, s * 0.5, s * 0.68);
      g.addColorStop(0.0, '#ffd98a'); g.addColorStop(0.35, '#c97b28'); g.addColorStop(0.75, '#4a260e'); g.addColorStop(1.0, '#140a04');
      ctx.fillStyle = g; ctx.fillRect(0, 0, s, s);
    }, false);
    var backWall = SharedAssets.mark(new THREE.Mesh(
      SharedAssets.getGeo('ghBackPlane', function () { return new THREE.PlaneGeometry(14.0, 10.5); }),
      SharedAssets.getMat('m_ghBackGlow', function () { return new THREE.MeshBasicMaterial({ map: ghBackTex }); })
    ));
    backWall.rotation.y = -Math.PI / 2; backWall.position.set(27.9, 5.2, 1.0); gh.add(backWall);

    var darkSide = SharedAssets.getMat('m_ghDark', function () { return new THREE.MeshStandardMaterial({ color: 0x1c1108, roughness: 0.95 }); });
    addSolidBox(gh, 22.0, 5.2, -5.8, 12.0, 10.5, 0.4, darkSide, false, 'stone', true);
    addSolidBox(gh, 22.0, 5.2,  7.8, 12.0, 10.5, 0.4, darkSide, false, 'stone', true);

    var starCeilTex = SharedAssets.getTex('gh_star_ceil_1h', 256, 256, function (ctx, s) {
      ctx.fillStyle = '#090710'; ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#fef08a'; for (var i = 0; i < 45; i++) ctx.fillRect((i * 67) % s, (i * 43) % s, 2, 2);
    }, false);
    var ghCeil = SharedAssets.mark(new THREE.Mesh(
      SharedAssets.getGeo('ghCeilPlane', function () { var cg = new THREE.PlaneGeometry(12.0, 14.0); cg.rotateX(Math.PI / 2); return cg; }),
      SharedAssets.getMat('m_ghCeil', function () { return new THREE.MeshBasicMaterial({ map: starCeilTex }); })
    ));
    ghCeil.position.set(22.0, 10.0, 1.0); gh.add(ghCeil);

    var instTbl = SharedAssets.mark(new THREE.InstancedMesh(SharedAssets.getGeo('ghTable', function () { return new THREE.BoxGeometry(8.8, 0.82, 0.95); }), mats.oakDark, 4));
    var td = new THREE.Object3D();
    [-3.1, -0.4, 2.4, 5.1].forEach(function (tz, i) {
      td.position.set(22.2, 0.41, tz); td.updateMatrix(); instTbl.setMatrixAt(i, td.matrix);
      createBlobShadow(gh, 22.2, 0.0, tz, 9.4, 1.55);
    });
    instTbl.instanceMatrix.needsUpdate = true; gh.add(instTbl);

    var cCount = 24;
    var instWax = SharedAssets.mark(new THREE.InstancedMesh(
      SharedAssets.getGeo('ghCandleWax', function () { return new THREE.CylinderGeometry(0.04, 0.04, 0.36, 6); }),
      SharedAssets.getMat('m_ghWax', function () { return new THREE.MeshBasicMaterial({ color: 0xfff3d4 }); }), cCount
    ));
    var instFlame = SharedAssets.mark(new THREE.InstancedMesh(
      SharedAssets.getGeo('ghCandleFlame', function () { return new THREE.SphereGeometry(0.075, 6, 6); }),
      SharedAssets.getMat('m_ghFlame', function () { return new THREE.MeshBasicMaterial({ color: 0xffd166 }); }), cCount
    ));
    var candleMeta = [], cd = new THREE.Object3D();
    for (var c = 0; c < cCount; c++) {
      var cx = 18.0 + (c % 6) * 1.65 + ((c * 13) % 10) * 0.04;
      var cy = 3.8 + (c % 3) * 0.65 + ((c * 7) % 5) * 0.12;
      var cz = -3.0 + Math.floor(c / 6) * 2.6 + ((c % 2) ? 0.35 : -0.35);
      candleMeta.push({ x: cx, y: cy, z: cz, ph: c * 1.37 });
      cd.position.set(cx, cy, cz); cd.updateMatrix(); instWax.setMatrixAt(c, cd.matrix);
      cd.position.set(cx, cy + 0.24, cz); cd.updateMatrix(); instFlame.setMatrixAt(c, cd.matrix);
    }
    instWax.instanceMatrix.needsUpdate = true; instFlame.instanceMatrix.needsUpdate = true;
    gh.add(instWax); gh.add(instFlame);

    var ambHalo = makeGlowSprite('rgba(255,172,68,0.40)', 8.0);
    ambHalo.position.set(24.5, 4.2, 1.0); gh.add(ambHalo);
    HP1.state.ghCandles = { instWax: instWax, instFlame: instFlame, meta: candleMeta };
    parent.add(gh);
  }

  /* BARREL VAULT TUNNELS (x = ±16.04 FLOOR, x = ±16.45 WALLS -> ZERO Z-FIGHTING!) */
  function createBarrelVault(parent, side, length, mats) {
    var xFloorStart = side * 16.04, xFloorMid = xFloorStart + side * (length / 2);
    var xWallStart = side * 16.45, wallLen = length - 0.41, xWallMid = xWallStart + side * (wallLen / 2);
    var xEnd = xFloorStart + side * length;
    var zC = -11.0, yFl = 4.0, R = 2.2, springH = 2.2;

    addSolidBox(parent, xFloorMid, yFl - 0.2, zC, length, 0.4, 4.56, mats.floor, true, 'stone', false);
    addSolidBox(parent, xWallMid, yFl + springH / 2, zC - 2.28 - 0.15, wallLen, springH, 0.30, mats.cool, false, 'stone', true, 0.54, 0.72);
    addSolidBox(parent, xWallMid, yFl + springH / 2, zC + 2.28 + 0.15, wallLen, springH, 0.30, mats.cool, false, 'stone', true, 0.54, 0.72);
    addSolidBox(parent, xEnd, yFl + 2.4, zC, 0.4, 5.0, 5.1, mats.cool, false, 'stone', true, 0.54, 0.68);

    var vaultGeo = SharedAssets.getGeo('vault_' + wallLen.toFixed(2) + '_' + R, function () {
      var cyl = new THREE.CylinderGeometry(R, R, wallLen, 20, 1, true, 0, Math.PI); cyl.rotateZ(Math.PI / 2); return cyl;
    });
    var vault = SharedAssets.mark(new THREE.Mesh(vaultGeo, mats.coolVault));
    vault.position.set(xWallMid, yFl + springH, zC); parent.add(vault);

    var ribPositions = [];
    for (var d = 2.4; d < length - 0.8; d += 3.2) ribPositions.push(xFloorStart + side * d);
    if (ribPositions.length > 0) {
      var ribGeo = SharedAssets.getGeo('vaultRib_' + R, function () {
        var rg = new THREE.TorusGeometry(R - 0.05, 0.11, 8, 20, Math.PI); rg.rotateY(Math.PI / 2); return rg;
      });
      var instRibs = SharedAssets.mark(new THREE.InstancedMesh(ribGeo, mats.arch, ribPositions.length));
      var dummy = new THREE.Object3D();
      for (var r = 0; r < ribPositions.length; r++) {
        dummy.position.set(ribPositions[r], yFl + springH, zC); dummy.updateMatrix(); instRibs.setMatrixAt(r, dummy.matrix);
      }
      instRibs.instanceMatrix.needsUpdate = true; parent.add(instRibs);
    }

    if (side > 0) {
      addSolidBox(parent, xFloorStart + 3.8, yFl + 0.26, zC + 1.55, 2.4, 0.52, 0.6, mats.oak, false, 'wood', false);
      createBlobShadow(parent, xFloorStart + 3.8, yFl, zC + 1.55, 2.8, 0.95);
    }
  }

  /* GOTHIC STAINED-GLASS ROSE WINDOW (0, 10.2, -13.8) */
  function createGothicRoseWindow(parent, mats) {
    var grp = new THREE.Group(); SharedAssets.mark(grp);
    grp.position.set(0, 10.2, -13.8);
    var roseTex = SharedAssets.getTex('gothic_rose_1h', 512, 512, function (ctx, s) {
      var cx = s / 2, cy = s / 2, R = s * 0.47;
      ctx.fillStyle = '#1b1410'; ctx.fillRect(0, 0, s, s);
      ctx.fillStyle = '#382a1e'; ctx.beginPath(); ctx.arc(cx, cy, R, 0, Math.PI * 2); ctx.fill();
      var palette = ['#8e1b24', '#1d4a8a', '#1d6840', '#d69e2e'];
      for (var i = 0; i < 12; i++) {
        var a0 = (i / 12) * Math.PI * 2, a1 = ((i + 1) / 12) * Math.PI * 2, am = (a0 + a1) / 2;
        ctx.fillStyle = palette[i % 4];
        ctx.beginPath(); ctx.moveTo(cx, cy);
        ctx.lineTo(cx + Math.cos(a0) * R * 0.84, cy + Math.sin(a0) * R * 0.84);
        ctx.quadraticCurveTo(cx + Math.cos(am) * R * 0.96, cy + Math.sin(am) * R * 0.96, cx + Math.cos(a1) * R * 0.84, cy + Math.sin(a1) * R * 0.84);
        ctx.closePath(); ctx.fill(); ctx.strokeStyle = '#14100d'; ctx.lineWidth = 6; ctx.stroke();
        ctx.fillStyle = palette[(i + 2) % 4];
        ctx.beginPath(); ctx.arc(cx + Math.cos(am) * R * 0.86, cy + Math.sin(am) * R * 0.86, R * 0.075, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = palette[(i + 1) % 4];
        ctx.beginPath(); ctx.moveTo(cx, cy); ctx.arc(cx, cy, R * 0.46, a0 + 0.05, a1 - 0.05); ctx.closePath(); ctx.fill(); ctx.stroke();
      }
      [0.94, 0.76, 0.46, 0.24].forEach(function (rr) {
        ctx.strokeStyle = '#c8a268'; ctx.lineWidth = rr > 0.8 ? 10 : 6;
        ctx.beginPath(); ctx.arc(cx, cy, R * rr, 0, Math.PI * 2); ctx.stroke();
      });
      var cg = ctx.createRadialGradient(cx, cy, 4, cx, cy, R * 0.22);
      cg.addColorStop(0, '#fff7c2'); cg.addColorStop(0.55, '#e8b948'); cg.addColorStop(1, '#9c6818');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.arc(cx, cy, R * 0.22, 0, Math.PI * 2); ctx.fill();
    }, false);
    var discMat = SharedAssets.getMat('m_roseDisc', function () { return new THREE.MeshBasicMaterial({ map: roseTex }); });
    grp.add(SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('roseDisc', function () { return new THREE.CircleGeometry(2.05, 32); }), discMat)));
    var oR = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('roseOuter', function () { return new THREE.TorusGeometry(2.12, 0.22, 10, 32); }), mats.arch)); oR.position.z = 0.08; grp.add(oR);
    var iR = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('roseInner', function () { return new THREE.TorusGeometry(1.05, 0.08, 8, 24); }), mats.arch)); iR.position.z = 0.07; grp.add(iR);

    var instMul = SharedAssets.mark(new THREE.InstancedMesh(SharedAssets.getGeo('roseMullion', function () { return new THREE.BoxGeometry(0.06, 2.05, 0.08); }), mats.arch, 12));
    var d = new THREE.Object3D();
    for (var m = 0; m < 12; m++) {
      var ang = (m / 12) * Math.PI * 2;
      d.position.set(Math.sin(-ang) * 1.0, Math.cos(ang) * 1.0, 0.06); d.rotation.set(0, 0, ang);
      d.updateMatrix(); instMul.setMatrixAt(m, d.matrix);
    }
    instMul.instanceMatrix.needsUpdate = true; grp.add(instMul); parent.add(grp);
  }

  /* RICH 2001 PERSIAN CARPET (10m x 8m at x=0, z=+4, y=0.025) */
  function createPersianCarpet(parent) {
    var rugTex = SharedAssets.getTex('persian_carpet_1h', 512, 512, function (ctx, s) {
      ctx.fillStyle = '#7a1c1c'; ctx.fillRect(0, 0, s, s);
      for (var y = 0; y < s; y += 3) { ctx.fillStyle = (y % 6 === 0) ? 'rgba(0,0,0,0.09)' : 'rgba(255,215,150,0.04)'; ctx.fillRect(0, y, s, 1.5); }
      ctx.strokeStyle = '#d4a644'; ctx.lineWidth = s * 0.022; ctx.strokeRect(s * 0.015, s * 0.015, s * 0.97, s * 0.97);
      ctx.strokeStyle = '#14223d'; ctx.lineWidth = s * 0.055; ctx.strokeRect(s * 0.055, s * 0.055, s * 0.89, s * 0.89);
      ctx.strokeStyle = '#e5be5c'; ctx.lineWidth = 4;
      ctx.strokeRect(s * 0.092, s * 0.092, s * 0.816, s * 0.816); ctx.strokeRect(s * 0.145, s * 0.145, s * 0.710, s * 0.710);
      var steps = 20, b0 = s * 0.118, b1 = s * 0.882;
      for (var i = 0; i < steps; i++) {
        var t = b0 + (i + 0.5) * ((b1 - b0) / steps);
        [[t, b0], [t, b1], [b0, t], [b1, t]].forEach(function (pt) {
          ctx.fillStyle = (i % 2 === 0) ? '#e5be5c' : '#1b4958';
          ctx.beginPath(); ctx.arc(pt[0], pt[1], s * 0.013, 0, Math.PI * 2); ctx.fill();
        });
      }
      ctx.strokeStyle = '#18424d'; ctx.lineWidth = s * 0.024; ctx.strokeRect(s * 0.17, s * 0.17, s * 0.66, s * 0.66);
      ctx.strokeStyle = '#f0cf78'; ctx.lineWidth = 3; ctx.strokeRect(s * 0.186, s * 0.186, s * 0.628, s * 0.628);
      [[0.25, 0.25], [0.75, 0.25], [0.25, 0.75], [0.75, 0.75]].forEach(function (c) {
        var rx = c[0] * s, ry = c[1] * s, rr = s * 0.058;
        ctx.fillStyle = '#14223d'; ctx.beginPath(); ctx.arc(rx, ry, rr, 0, Math.PI * 2); ctx.fill();
        ctx.strokeStyle = '#e5be5c'; ctx.lineWidth = 3; ctx.stroke();
        for (var p = 0; p < 8; p++) {
          var a = (p / 8) * Math.PI * 2; ctx.fillStyle = (p % 2 === 0) ? '#f4dca0' : '#d49a38';
          ctx.beginPath(); ctx.arc(rx + Math.cos(a) * rr * 0.55, ry + Math.sin(a) * rr * 0.55, rr * 0.24, 0, Math.PI * 2); ctx.fill();
        }
        ctx.fillStyle = '#8c1b1b'; ctx.beginPath(); ctx.arc(rx, ry, rr * 0.25, 0, Math.PI * 2); ctx.fill();
      });
      var cx = s / 2, cy = s / 2;
      function drawStar(radO, radI, fillC, strokeC) {
        ctx.fillStyle = fillC; ctx.beginPath();
        for (var k = 0; k < 16; k++) {
          var a = (k / 16) * Math.PI * 2, r = (k % 2 === 0) ? radO : radI;
          if (k === 0) ctx.moveTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
          else ctx.lineTo(cx + Math.cos(a) * r, cy + Math.sin(a) * r);
        }
        ctx.closePath(); ctx.fill();
        if (strokeC) { ctx.strokeStyle = strokeC; ctx.lineWidth = 3.5; ctx.stroke(); }
      }
      drawStar(s * 0.23, s * 0.145, '#14223d', '#e5be5c'); drawStar(s * 0.16, s * 0.10, '#f4e2b8', '#c99432');
      drawStar(s * 0.10, s * 0.055, '#7a1c1c', '#f0cf78');
      ctx.fillStyle = '#18424d'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.036, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f6df96'; ctx.beginPath(); ctx.arc(cx, cy, s * 0.016, 0, Math.PI * 2); ctx.fill();
    }, false);
    var rugGeo = SharedAssets.getGeo('persianRugPlane', function () { var pg = new THREE.PlaneGeometry(10.0, 8.0); pg.rotateX(-Math.PI / 2); return pg; });
    var rugMat = SharedAssets.getMat('m_persianRug', function () { return new THREE.MeshStandardMaterial({ map: rugTex, roughness: 0.90, polygonOffset: true, polygonOffsetFactor: -1 }); });
    var rug = SharedAssets.mark(new THREE.Mesh(rugGeo, rugMat)); rug.position.set(0, 0.025, 4.0); parent.add(rug);
  }

  /* 4 LatheGeometry HALL LANTERNS */
  function createHallLantern(parent, x, y, z, mats, withLight) {
    var g = new THREE.Group(); g.position.set(x, y, z); SharedAssets.mark(g);
    var ped = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('lanPed', function () { return new THREE.BoxGeometry(1.15, 1.05, 1.15); }), mats.oak)); ped.position.y = 0.525; g.add(ped);
    var cap = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('lanCap', function () { return new THREE.BoxGeometry(1.26, 0.12, 1.26); }), mats.oak)); cap.position.y = 1.02; g.add(cap);
    var panGeo = SharedAssets.getGeo('lanPan', function () { return new THREE.BoxGeometry(0.78, 0.72, 0.06); });
    [[0, 0.57, 0], [0, -0.57, Math.PI], [0.57, 0, Math.PI / 2], [-0.57, 0, -Math.PI / 2]].forEach(function (p) {
      var pan = SharedAssets.mark(new THREE.Mesh(panGeo, mats.oakDark)); pan.position.set(p[0], 0.52, p[1]); pan.rotation.y = p[2]; g.add(pan);
    });
    var poleGeo = SharedAssets.getGeo('lanPole', function () {
      var polePts = [[0.46,0],[0.46,0.14],[0.36,0.22],[0.36,0.34],[0.22,0.44],[0.14,0.56],[0.10,0.68],[0.11,1.05],[0.17,1.12],[0.11,1.20],[0.09,1.52]].map(function (pt) { return new THREE.Vector2(pt[0], pt[1]); });
      return new THREE.LatheGeometry(polePts, 12);
    });
    var shadeGeo = SharedAssets.getGeo('lanShade', function () {
      var shadePts = [[0.14,0],[0.26,0.10],[0.34,0.52],[0.38,0.56],[0.20,0.70],[0.04,0.82],[0.0,0.86]].map(function (pt) { return new THREE.Vector2(pt[0], pt[1]); });
      return new THREE.LatheGeometry(shadePts, 8);
    });
    var pole = SharedAssets.mark(new THREE.Mesh(poleGeo, mats.iron)); pole.position.y = 1.05; g.add(pole);
    var shade = SharedAssets.mark(new THREE.Mesh(shadeGeo, mats.lanternGlass)); shade.position.y = 2.57; g.add(shade);

    var instRib = SharedAssets.mark(new THREE.InstancedMesh(SharedAssets.getGeo('lanRib', function () { return new THREE.BoxGeometry(0.028, 0.52, 0.028); }), mats.iron, 8));
    var d = new THREE.Object3D();
    for (var r = 0; r < 8; r++) {
      var a = (r / 8) * Math.PI * 2;
      d.position.set(Math.cos(a) * 0.31, 2.86, Math.sin(a) * 0.31); d.rotation.set(0, -a, -0.15);
      d.updateMatrix(); instRib.setMatrixAt(r, d.matrix);
    }
    instRib.instanceMatrix.needsUpdate = true; g.add(instRib);
    var roof = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('lanRoof', function () { return new THREE.ConeGeometry(0.41, 0.28, 8); }), mats.iron)); roof.position.y = 3.24; g.add(roof);
    var halo = makeGlowSprite('rgba(255,186,86,0.42)', 2.2); halo.position.y = 2.86; g.add(halo);
    if (withLight) { var pt = new THREE.PointLight(0xffb454, 1.15, 14, 2); pt.position.y = 2.95; g.add(pt); }

    parent.add(g); HP1.state.camObstacles.push(ped); createBlobShadow(parent, x, y, z, 1.85, 1.85); addPropCol(x, y, z, 0.62, 3.25, 0.62);
  }

  /* 6 SILVER KNIGHT ARMORS */
  function createArmorStand(parent, x, y, z, rotY, mats) {
    var g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY; SharedAssets.mark(g);
    var ped = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('armPed', function () { return new THREE.BoxGeometry(0.70, 0.22, 0.70); }), mats.oak)); ped.position.y = 0.11; g.add(ped);
    [-0.13, 0.13].forEach(function (lx) {
      var low = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('armLowLeg', function () { return new THREE.CylinderGeometry(0.078, 0.068, 0.42, 8); }), mats.silver)); low.position.set(lx, 0.43, 0); g.add(low);
      var knee = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('armKnee', function () { return new THREE.SphereGeometry(0.088, 8, 8); }), mats.silver)); knee.position.set(lx, 0.66, 0.01); g.add(knee);
      var up = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('armUpLeg', function () { return new THREE.CylinderGeometry(0.095, 0.082, 0.36, 8); }), mats.silver)); up.position.set(lx, 0.86, 0); g.add(up);
    });
    var bpGeo = SharedAssets.getGeo('armBreast', function () {
      var bpPts = [[0.18,0],[0.24,0.18],[0.27,0.42],[0.22,0.58],[0.14,0.66]].map(function (p) { return new THREE.Vector2(p[0], p[1]); });
      return new THREE.LatheGeometry(bpPts, 10);
    });
    var bp = SharedAssets.mark(new THREE.Mesh(bpGeo, mats.silver)); bp.position.y = 1.02; g.add(bp);
    [-0.29, 0.29].forEach(function (ax) {
      var paul = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('armPaul', function () { var pg = new THREE.SphereGeometry(0.14, 8, 8); pg.scale(1.15, 0.75, 1.0); return pg; }), mats.silver)); paul.position.set(ax, 1.62, 0); g.add(paul);
      var arm = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('armSleeve', function () { return new THREE.CylinderGeometry(0.075, 0.062, 0.50, 8); }), mats.silver)); arm.position.set(ax * 1.05, 1.32, 0); g.add(arm);
      var gaunt = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('armGaunt', function () { return new THREE.BoxGeometry(0.09, 0.14, 0.10); }), mats.silver)); gaunt.position.set(ax * 1.05, 1.02, 0.02); g.add(gaunt);
    });
    var helmGeo = SharedAssets.getGeo('armHelm', function () {
      var hPts = [[0.12,0],[0.145,0.14],[0.135,0.28],[0.07,0.36],[0.0,0.38]].map(function (p) { return new THREE.Vector2(p[0], p[1]); });
      return new THREE.LatheGeometry(hPts, 10);
    });
    var helm = SharedAssets.mark(new THREE.Mesh(helmGeo, mats.silver)); helm.position.y = 1.67; g.add(helm);
    var slit = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('armSlit', function () { return new THREE.BoxGeometry(0.16, 0.032, 0.04); }), mats.iron)); slit.position.set(0, 1.86, 0.13); g.add(slit);
    parent.add(g); createBlobShadow(parent, x, y, z, 1.25, 1.25); addPropCol(x, y, z, 0.44, 2.05, 0.44);
  }

  /* 3 SANDSTONE H-BRAZIER PILLARS */
  function createHBrazierPillar(parent, x, z, mats, withLight) {
    var g = new THREE.Group(); g.position.set(x, 0, z); SharedAssets.mark(g);
    var plinth = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('bzPlinth', function () { return new THREE.BoxGeometry(1.05, 0.22, 1.05); }), mats.arch)); plinth.position.y = 0.11; g.add(plinth);
    var col = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('bzCol', function () { return new THREE.CylinderGeometry(0.42, 0.34, 1.30, 8); }), mats.arch)); col.position.y = 0.87; g.add(col);
    var pqGeo = SharedAssets.getGeo('bzPlaque', function () { return new THREE.BoxGeometry(0.36, 0.36, 0.05); });
    [[0, 0.43, 0], [0, -0.43, Math.PI], [0.43, 0, Math.PI / 2], [-0.43, 0, -Math.PI / 2]].forEach(function (pl) {
      var pq = SharedAssets.mark(new THREE.Mesh(pqGeo, mats.hPlaque)); pq.position.set(pl[0], 1.24, pl[1]); pq.rotation.y = pl[2]; g.add(pq);
    });
    var cap = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('bzCap', function () { return new THREE.BoxGeometry(1.06, 0.18, 1.06); }), mats.arch)); cap.position.y = 1.61; g.add(cap);
    var bowl = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('bzBowl', function () { return new THREE.CylinderGeometry(0.42, 0.28, 0.16, 8); }), mats.iron)); bowl.position.y = 1.77; g.add(bowl);

    var tongues = [];
    [{ key: 'fl0', r: 0.20, h: 0.58, c: 0xd93800 }, { key: 'fl1', r: 0.13, h: 0.44, c: 0xff8400 }, { key: 'fl2', r: 0.09, h: 0.32, c: 0xfff080 }].forEach(function (tc) {
      var cg = SharedAssets.getGeo(tc.key, function () { var g0 = new THREE.ConeGeometry(tc.r, tc.h, 7); g0.translate(0, tc.h / 2, 0); return g0; });
      var fm = SharedAssets.getMat('m_' + tc.key, function () { return new THREE.MeshBasicMaterial({ color: tc.c, transparent: true, opacity: 0.92 }); });
      var tm = SharedAssets.mark(new THREE.Mesh(cg, fm)); tm.position.y = 1.85; g.add(tm); tongues.push(tm);
    });
    var halo = makeGlowSprite('rgba(255,132,38,0.45)', 2.1); halo.position.y = 2.15; g.add(halo);
    var lt = null; if (withLight) { lt = new THREE.PointLight(0xff8c2b, 1.15, 13, 2); lt.position.y = 2.35; g.add(lt); }
    HP1.state.flames.push({ tongues: tongues, light: lt });
    parent.add(g); HP1.state.camObstacles.push(col); createBlobShadow(parent, x, 0, z, 1.75, 1.75); addPropCol(x, 0, z, 0.56, 2.0, 0.56);
  }

  /* 2 CROSSED BROOMS + 4 HERALDIC SHIELDS CLUSTERS */
  function createBroomShieldCluster(parent, x, y, z, mats) {
    var g = new THREE.Group(); g.position.set(x, y, z); SharedAssets.mark(g);
    var twigMat = SharedAssets.getMat('m_twig', function () { return new THREE.MeshStandardMaterial({ color: 0x7c5a28, roughness: 0.92 }); });
    var stickGeo = SharedAssets.getGeo('brStick', function () { return new THREE.CylinderGeometry(0.036, 0.048, 3.0, 8); });
    var bandGeo = SharedAssets.getGeo('brBand', function () { return new THREE.CylinderGeometry(0.09, 0.09, 0.10, 8); });
    var brushGeo = SharedAssets.getGeo('brBrush', function () { return new THREE.ConeGeometry(0.18, 0.82, 8); });
    [-0.66, 0.66].forEach(function (rz) {
      var br = SharedAssets.mark(new THREE.Group()); br.rotation.z = rz;
      br.add(SharedAssets.mark(new THREE.Mesh(stickGeo, mats.oak)));
      var band = SharedAssets.mark(new THREE.Mesh(bandGeo, mats.iron)); band.position.y = -1.05; br.add(band);
      var brush = SharedAssets.mark(new THREE.Mesh(brushGeo, twigMat)); brush.position.y = -1.45; br.add(brush);
      g.add(br);
    });
    var shGeo = SharedAssets.getGeo('smallShield', function () {
      var sh = new THREE.Shape();
      sh.moveTo(-0.38, 0.44); sh.lineTo(0.38, 0.44); sh.lineTo(0.38, -0.05);
      sh.quadraticCurveTo(0.36, -0.34, 0, -0.50); sh.quadraticCurveTo(-0.36, -0.34, -0.38, -0.05); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: 0.07, bevelEnabled: false });
    });
    function makeSmallShield(k) {
      var t = SharedAssets.getTex('sm_sh_' + k, 128, 128, function (ctx, s) {
        if (k === 'gryff') { ctx.fillStyle = '#8b1818'; ctx.fillRect(0, 0, s, s); ctx.fillStyle = '#e5be52'; ctx.fillRect(0, 26, s, 18); ctx.fillRect(0, 74, s, 18); }
        else if (k === 'slyth') { ctx.fillStyle = '#144d2d'; ctx.fillRect(0, 0, s, s); ctx.strokeStyle = '#d4dce6'; ctx.lineWidth = 22; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(s, s); ctx.stroke(); }
        else if (k === 'huff') { ctx.fillStyle = '#d9a41a'; ctx.fillRect(0, 0, s, s); ctx.fillStyle = '#181512'; ctx.fillRect(0, 0, s / 2, s / 2); ctx.fillRect(s / 2, s / 2, s / 2, s / 2); }
        else { ctx.fillStyle = '#163570'; ctx.fillRect(0, 0, s, s); ctx.fillStyle = '#c89a54'; ctx.beginPath(); ctx.moveTo(s / 2, 16); ctx.lineTo(106, s / 2); ctx.lineTo(s / 2, 112); ctx.lineTo(22, s / 2); ctx.closePath(); ctx.fill(); }
        ctx.strokeStyle = '#e5be52'; ctx.lineWidth = 10; ctx.strokeRect(5, 5, s - 10, s - 10);
      }, false);
      return SharedAssets.getMat('m_sm_sh_' + k, function () { return new THREE.MeshStandardMaterial({ map: t, roughness: 0.45 }); });
    }
    [{ k: 'gryff', px: 0, py: 0.92 }, { k: 'slyth', px: -0.98, py: 0.08 }, { k: 'huff', px: 0.98, py: 0.08 }, { k: 'raven', px: 0, py: -0.86 }].forEach(function (pl) {
      var m = SharedAssets.mark(new THREE.Mesh(shGeo, makeSmallShield(pl.k))); m.position.set(pl.px, pl.py, 0.08); g.add(m);
    });
    parent.add(g);
  }

  /* =========================================================================
     REPLACEABLE 3D ART SLOTS (6 PAINTINGS + 4 HOUSE CRESTS + 5 ARCHITECTURE)
     ========================================================================= */
  function traceShieldClip(ctx, w, h) {
    ctx.beginPath();
    ctx.moveTo(w * 0.055, h * 0.044); ctx.lineTo(w * 0.945, h * 0.044);
    ctx.lineTo(w * 0.945, h * 0.56);
    ctx.quadraticCurveTo(w * 0.92, h * 0.86, w * 0.5, h * 0.956);
    ctx.quadraticCurveTo(w * 0.08, h * 0.86, w * 0.055, h * 0.56);
    ctx.closePath();
  }

  function createHouseCrest(parent, slotId, title, locLabel, house, x, y, z, rotY, viewPos, mats) {
    var g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY; SharedAssets.mark(g);
    var rimGeo = SharedAssets.getGeo('bigCrestRim', function () {
      var sh = new THREE.Shape();
      sh.moveTo(-1.05, 1.25); sh.lineTo(1.05, 1.25); sh.lineTo(1.05, -0.15);
      sh.quadraticCurveTo(0.95, -0.95, 0, -1.35); sh.quadraticCurveTo(-0.95, -0.95, -1.05, -0.15); sh.closePath();
      return new THREE.ExtrudeGeometry(sh, { depth: 0.14, bevelEnabled: true, bevelThickness: 0.04, bevelSize: 0.04, bevelSegments: 2 });
    });
    g.add(SharedAssets.mark(new THREE.Mesh(rimGeo, mats.gold)));

    var cfg = {
      gryffindor: { bg: '#7f1616', bg2: '#4d0a0a', acc: '#f3c950', label: 'Gryffindor' },
      ravenclaw:  { bg: '#163570', bg2: '#0c1d42', acc: '#c89a54', label: 'Ravenclaw' },
      hufflepuff: { bg: '#d4a017', bg2: '#9c720c', acc: '#181512', label: 'Hufflepuff' },
      slytherin:  { bg: '#144d2d', bg2: '#0a2b18', acc: '#dbe4ee', label: 'Slytherin' }
    }[house];

    var defCanvas = document.createElement('canvas'); defCanvas.width = 256; defCanvas.height = 320;
    var ctx = defCanvas.getContext('2d');
    var w = 256, h = 320;
    var gr = ctx.createLinearGradient(0, 0, 0, h); gr.addColorStop(0, cfg.bg); gr.addColorStop(1, cfg.bg2);
    ctx.fillStyle = gr; traceShieldClip(ctx, w, h); ctx.fill();
    ctx.strokeStyle = '#e5be52'; ctx.lineWidth = 8; ctx.stroke();
    ctx.fillStyle = cfg.acc; ctx.strokeStyle = cfg.acc; ctx.lineCap = 'round';
    if (house === 'gryffindor') {
      ctx.beginPath(); ctx.arc(138, 76, 26, 0, Math.PI * 2); ctx.fill();
      ctx.beginPath(); ctx.ellipse(122, 132, 22, 36, 0.2, 0, Math.PI * 2); ctx.fill();
      ctx.lineWidth = 10; ctx.beginPath(); ctx.moveTo(96, 142); ctx.quadraticCurveTo(64, 114, 78, 76); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(138, 106); ctx.lineTo(182, 86); ctx.moveTo(136, 128); ctx.lineTo(180, 120); ctx.stroke();
    } else if (house === 'ravenclaw') {
      ctx.beginPath(); ctx.moveTo(128, 46); ctx.lineTo(212, 86); ctx.lineTo(164, 128); ctx.lineTo(174, 174);
      ctx.lineTo(128, 148); ctx.lineTo(82, 174); ctx.lineTo(92, 128); ctx.lineTo(44, 86); ctx.closePath(); ctx.fill();
    } else if (house === 'hufflepuff') {
      ctx.beginPath(); ctx.ellipse(112, 132, 52, 28, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillRect(76, 144, 16, 30); ctx.fillRect(134, 144, 16, 30);
      ctx.beginPath(); ctx.ellipse(170, 112, 28, 18, 0.15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#f8f5ec'; ctx.beginPath(); ctx.ellipse(174, 112, 22, 9, 0.15, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#181512'; ctx.fillRect(156, 109, 26, 5);
    } else {
      ctx.lineWidth = 16; ctx.beginPath(); ctx.moveTo(174, 62); ctx.bezierCurveTo(64, 68, 198, 124, 78, 168); ctx.stroke();
      ctx.beginPath(); ctx.ellipse(176, 62, 20, 12, -0.2, 0, Math.PI * 2); ctx.fill();
    }
    ctx.fillStyle = '#20140a'; ctx.fillRect(14, 196, w - 28, 48);
    ctx.strokeStyle = '#e5be52'; ctx.lineWidth = 4; ctx.strokeRect(14, 196, w - 28, 48);
    ctx.fillStyle = '#fff2c2'; ctx.font = 'bold 28px Georgia'; ctx.textAlign = 'center'; ctx.fillText(cfg.label, w / 2, 229);

    var defaultTex = new THREE.CanvasTexture(defCanvas); defaultTex.encoding = THREE.sRGBEncoding; SharedAssets.mark(defaultTex);
    var faceMat = new THREE.MeshStandardMaterial({ map: defaultTex, transparent: true, alphaTest: 0.35, roughness: 0.48 });
    var face = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('bigCrestFace', function () { return new THREE.PlaneGeometry(2.02, 2.52); }), faceMat));
    face.position.set(0, -0.04, 0.19); g.add(face); parent.add(g);

    HP1.state.artSlots[slotId] = {
      id: slotId, title: title, loc: locLabel, isCrest: true,
      mat: faceMat, defaultTex: defaultTex, defaultThumb: defCanvas.toDataURL('image/png'),
      view: viewPos
    };
  }

  function createRichPortrait(parent, slotId, title, locLabel, type, x, y, z, rotY, viewPos, mats) {
    var g = new THREE.Group(); g.position.set(x, y, z); g.rotation.y = rotY; SharedAssets.mark(g);
    var fw = 2.28, fh = 2.78, fd = 0.16, bar = 0.16;
    var hBarGeo = SharedAssets.getGeo('pfHBar', function () { return new THREE.BoxGeometry(fw, bar, fd); });
    var vBarGeo = SharedAssets.getGeo('pfVBar', function () { return new THREE.BoxGeometry(bar, fh, fd); });
    var b1 = SharedAssets.mark(new THREE.Mesh(hBarGeo, mats.gold)); b1.position.y = fh / 2 - bar / 2; g.add(b1);
    var b2 = SharedAssets.mark(new THREE.Mesh(hBarGeo, mats.gold)); b2.position.y = -fh / 2 + bar / 2; g.add(b2);
    var b3 = SharedAssets.mark(new THREE.Mesh(vBarGeo, mats.gold)); b3.position.x = -fw / 2 + bar / 2; g.add(b3);
    var b4 = SharedAssets.mark(new THREE.Mesh(vBarGeo, mats.gold)); b4.position.x = fw / 2 - bar / 2; g.add(b4);
    var back = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('pfBack', function () { return new THREE.BoxGeometry(fw - bar * 1.4, fh - bar * 1.4, 0.06); }), mats.oakDark)); back.position.z = -0.02; g.add(back);

    var defCanvas = document.createElement('canvas'); defCanvas.width = 256; defCanvas.height = 320;
    var ctx = defCanvas.getContext('2d'), w = 256, h = 320;
    var bg = ctx.createRadialGradient(w * 0.45, h * 0.36, 18, w * 0.5, h * 0.5, h * 0.65);
    if (type === 'nobleman') { bg.addColorStop(0, '#4a2b3d'); bg.addColorStop(1, '#120a14'); }
    else if (type === 'witchhat') { bg.addColorStop(0, '#1e3a78'); bg.addColorStop(1, '#081028'); }
    else if (type === 'elder') { bg.addColorStop(0, '#1f4232'); bg.addColorStop(1, '#091410'); }
    else if (type === 'nis_w') { bg.addColorStop(0, '#3a2248'); bg.addColorStop(1, '#0f0816'); }
    else if (type === 'nis_o') { bg.addColorStop(0, '#4a2e1a'); bg.addColorStop(1, '#120a05'); }
    else { bg.addColorStop(0, '#5c3c1e'); bg.addColorStop(1, '#140c06'); }
    ctx.fillStyle = bg; ctx.fillRect(0, 0, w, h);

    function drawShadedFace(cx, cy, rx, ry, sL, sD) {
      var fg = ctx.createRadialGradient(cx - rx * 0.25, cy - ry * 0.2, 4, cx, cy, rx * 1.15);
      fg.addColorStop(0, sL); fg.addColorStop(1, sD);
      ctx.fillStyle = fg; ctx.beginPath(); ctx.ellipse(cx, cy, rx, ry, 0, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#2b1b12'; ctx.fillRect(cx - 22, cy - 12, 14, 3); ctx.fillRect(cx + 8, cy - 12, 14, 3);
      ctx.beginPath(); ctx.arc(cx - 14, cy - 2, 3.5, 0, Math.PI * 2); ctx.arc(cx + 14, cy - 2, 3.5, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = 'rgba(60,30,15,0.55)'; ctx.lineWidth = 2.5;
      ctx.beginPath(); ctx.moveTo(cx, cy - 4); ctx.lineTo(cx - 3, cy + 12); ctx.lineTo(cx + 4, cy + 13); ctx.stroke();
      ctx.beginPath(); ctx.moveTo(cx - 10, cy + 22); ctx.quadraticCurveTo(cx, cy + 26, cx + 10, cy + 22); ctx.stroke();
    }

    if (type === 'nobleman') {
      var cg = ctx.createLinearGradient(40, 180, 216, 320); cg.addColorStop(0, '#8f1822'); cg.addColorStop(1, '#3b080e');
      ctx.fillStyle = cg; ctx.beginPath(); ctx.ellipse(128, 295, 102, 110, 0, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#e8dcc8'; ctx.beginPath(); ctx.ellipse(128, 198, 56, 16, 0, 0, Math.PI * 2); ctx.fill();
      ctx.strokeStyle = '#e5be52'; ctx.lineWidth = 9; ctx.beginPath(); ctx.moveTo(64, 315); ctx.lineTo(186, 185); ctx.stroke();
      drawShadedFace(128, 134, 38, 46, '#f2cca4', '#b8865c');
      ctx.fillStyle = '#9e1924'; ctx.beginPath(); ctx.ellipse(128, 86, 64, 24, -0.08, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e5be52'; ctx.beginPath(); ctx.arc(82, 82, 7, 0, Math.PI * 2); ctx.fill();
    } else if (type === 'witchhat') {
      ctx.fillStyle = '#fef08a'; for (var s = 0; s < 26; s++) ctx.fillRect((s * 73) % 230 + 12, (s * 41) % 240 + 12, 3, 3);
      ctx.beginPath(); ctx.arc(196, 62, 26, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#112250'; ctx.beginPath(); ctx.arc(206, 56, 22, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#4e1244'; ctx.beginPath(); ctx.ellipse(124, 248, 92, 24, 0, 0, Math.PI * 2); ctx.fill();
      var hg = ctx.createLinearGradient(70, 90, 175, 245); hg.addColorStop(0, '#9e2b84'); hg.addColorStop(1, '#3b0c34');
      ctx.fillStyle = hg; ctx.beginPath(); ctx.moveTo(68, 244); ctx.quadraticCurveTo(96, 140, 146, 74); ctx.quadraticCurveTo(136, 160, 180, 244); ctx.closePath(); ctx.fill();
      ctx.strokeStyle = '#e5be52'; ctx.lineWidth = 7; ctx.beginPath(); ctx.moveTo(74, 232); ctx.lineTo(174, 232); ctx.stroke();
    } else if (type === 'elder' || type === 'nis_o') {
      ctx.fillStyle = type === 'elder' ? '#124228' : '#4a1d1d'; ctx.beginPath(); ctx.ellipse(128, 295, 98, 108, 0, Math.PI, 0); ctx.fill();
      drawShadedFace(128, 128, 36, 44, '#ebd0b0', '#a87d56');
      ctx.fillStyle = '#e2e8f0'; ctx.beginPath(); ctx.moveTo(92, 146); ctx.lineTo(164, 146); ctx.lineTo(128, 268); ctx.closePath(); ctx.fill();
      var og = ctx.createRadialGradient(178, 238, 4, 178, 238, 30); og.addColorStop(0, '#ffffff'); og.addColorStop(0.5, '#7dd3fc'); og.addColorStop(1, 'rgba(56,189,248,0)');
      ctx.fillStyle = og; ctx.beginPath(); ctx.arc(178, 238, 30, 0, Math.PI * 2); ctx.fill();
    } else {
      ctx.fillStyle = type === 'nis_w' ? '#2c1e42' : '#3b2214'; ctx.beginPath(); ctx.ellipse(128, 295, 96, 106, 0, Math.PI, 0); ctx.fill();
      drawShadedFace(128, 124, 35, 42, '#f4cba0', '#b57e4e');
      ctx.fillStyle = '#24140a'; ctx.beginPath(); ctx.arc(128, 106, 38, Math.PI, 0); ctx.fill();
      ctx.fillStyle = '#f8ecd0'; ctx.fillRect(68, 224, 120, 68);
      ctx.strokeStyle = '#7c1d1d'; ctx.lineWidth = 6; ctx.strokeRect(68, 224, 120, 68);
      ctx.strokeStyle = '#5c4228'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(128, 224); ctx.lineTo(128, 292); ctx.stroke();
    }
    var vg = ctx.createRadialGradient(w / 2, h / 2, w * 0.25, w / 2, h / 2, h * 0.65);
    vg.addColorStop(0, 'rgba(0,0,0,0)'); vg.addColorStop(1, 'rgba(10,6,3,0.45)');
    ctx.fillStyle = vg; ctx.fillRect(0, 0, w, h);

    var defaultTex = new THREE.CanvasTexture(defCanvas); defaultTex.encoding = THREE.sRGBEncoding; SharedAssets.mark(defaultTex);
    var artMat = new THREE.MeshStandardMaterial({ map: defaultTex, roughness: 0.55 });
    var art = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('pfArt', function () { return new THREE.PlaneGeometry(fw - bar * 1.9, fh - bar * 1.9); }), artMat));
    art.position.z = 0.04; g.add(art); parent.add(g);

    HP1.state.artSlots[slotId] = {
      id: slotId, title: title, loc: locLabel, isCrest: false,
      mat: artMat, defaultTex: defaultTex, defaultThumb: defCanvas.toDataURL('image/jpeg', 0.8),
      view: viewPos
    };
  }

  /* =========================================================================
     SEAMLESS MATTE 2001 CHARACTERS (buildCharacter2001)
     ========================================================================= */
  function buildCharacter2001(opts) {
    var root = new THREE.Group(); SharedAssets.mark(root);
    var sc = (opts.height || 1.45) / 1.45;

    var robeTex = createMatteRobeTexture(opts.baseHex || '#22242c', opts.shadeHex || '#16181f', opts.trimHex || '#8b1818');
    var sleeveTex = createMatteRobeTexture(opts.baseHex || '#22242c', opts.shadeHex || '#16181f', null);
    var robeM = SharedAssets.getMat('m_matteRobe_' + opts.baseHex + '_' + opts.trimHex, function () { return new THREE.MeshStandardMaterial({ map: robeTex, roughness: 0.92, metalness: 0.0 }); });
    var sleeveM = SharedAssets.getMat('m_matteSlv_' + opts.baseHex, function () { return new THREE.MeshStandardMaterial({ map: sleeveTex, roughness: 0.92, metalness: 0.0 }); });
    var trimM = SharedAssets.getMat('m_trim_' + opts.trimHex, function () { return new THREE.MeshStandardMaterial({ color: opts.trimHex || '#8b1818', roughness: 0.84, metalness: 0.0 }); });
    var skinM = SharedAssets.getMat('m_skin', function () { return new THREE.MeshStandardMaterial({ color: 0xf2c8a4, roughness: 0.65 }); });
    var hairM = SharedAssets.getMat('m_hair_' + opts.hair, function () { return new THREE.MeshStandardMaterial({ color: opts.hair || 0x1a120c, roughness: 0.88 }); });
    var shoeM = SharedAssets.getMat('m_shoe', function () { return new THREE.MeshStandardMaterial({ color: 0x181310, roughness: 0.60 }); });

    var bodyPivot = SharedAssets.mark(new THREE.Group()); root.add(bodyPivot);
    var legL = SharedAssets.mark(new THREE.Group()); legL.position.set(-0.075 * sc, 0.34 * sc, 0);
    var sL = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('chShoe_' + sc.toFixed(2), function () { return new THREE.BoxGeometry(0.082 * sc, 0.06 * sc, 0.16 * sc); }), shoeM));
    sL.position.set(0, -0.31 * sc, -0.02 * sc); legL.add(sL); bodyPivot.add(legL);
    var legR = SharedAssets.mark(legL.clone()); legR.position.x = 0.075 * sc; bodyPivot.add(legR);

    var robePivot = SharedAssets.mark(new THREE.Group()); robePivot.position.y = 1.08 * sc;
    var seamlessRobeGeo = SharedAssets.getGeo('chSeamlessRobe_' + sc.toFixed(2), function () {
      var pts = [[0.285, -1.02], [0.268, -0.82], [0.238, -0.58], [0.202, -0.36], [0.172, -0.16], [0.155, 0.00]].map(function (p) { return new THREE.Vector2(p[0] * sc, p[1] * sc); });
      return new THREE.LatheGeometry(pts, 18);
    });
    robePivot.add(SharedAssets.mark(new THREE.Mesh(seamlessRobeGeo, robeM)));
    bodyPivot.add(robePivot);

    var torsoGroup = SharedAssets.mark(new THREE.Group()); bodyPivot.add(torsoGroup);
    var yoke = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('chYoke_' + sc.toFixed(2), function () { return new THREE.SphereGeometry(0.172 * sc, 14, 10); }), sleeveM));
    yoke.scale.set(1.18, 0.46, 0.94); yoke.position.y = 1.07 * sc; torsoGroup.add(yoke);
    var collar = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('chCollar_' + sc.toFixed(2), function () { return new THREE.TorusGeometry(0.104 * sc, 0.017 * sc, 6, 14); }), trimM));
    collar.rotation.x = Math.PI / 2; collar.position.y = 1.12 * sc; torsoGroup.add(collar);

    if (opts.tie) {
      var tieTex = SharedAssets.getTex('gryff_tie_1h', 128, 128, function (ctx, s) {
        ctx.fillStyle = '#2d313a'; ctx.fillRect(0, 0, s, s);
        ctx.fillStyle = '#f4f0e6'; ctx.beginPath(); ctx.moveTo(22, 0); ctx.lineTo(106, 0); ctx.lineTo(64, 48); ctx.closePath(); ctx.fill();
        ctx.fillStyle = '#9e1c1c'; ctx.beginPath(); ctx.moveTo(56, 14); ctx.lineTo(72, 14); ctx.lineTo(76, 114); ctx.lineTo(64, 126); ctx.lineTo(52, 114); ctx.closePath(); ctx.fill();
        ctx.strokeStyle = '#e8c454'; ctx.lineWidth = 4; for (var y = 26; y < 114; y += 18) { ctx.beginPath(); ctx.moveTo(52, y + 6); ctx.lineTo(76, y - 4); ctx.stroke(); }
      }, false);
      var tieMat = SharedAssets.getMat('m_tie_1h', function () { return new THREE.MeshStandardMaterial({ map: tieTex, roughness: 0.88, metalness: 0.0 }); });
      var tieMesh = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('chTieArc_' + sc.toFixed(2), function () { return new THREE.CylinderGeometry(0.165 * sc, 0.190 * sc, 0.28 * sc, 10, 1, true, Math.PI - 0.42, 0.84); }), tieMat));
      tieMesh.position.y = 0.93 * sc; torsoGroup.add(tieMesh);
    } else if (opts.dumbledore) {
      var emb = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('chEmbArc_' + sc.toFixed(2), function () { return new THREE.CylinderGeometry(0.165 * sc, 0.194 * sc, 0.34 * sc, 8, 1, true, Math.PI - 0.14, 0.28); }), trimM));
      emb.position.y = 0.90 * sc; torsoGroup.add(emb);
    }

    var slGeo = SharedAssets.getGeo('chSl_' + sc.toFixed(2), function () { return new THREE.CylinderGeometry(0.050 * sc, 0.064 * sc, 0.34 * sc, 10); });
    var hndGeo = SharedAssets.getGeo('chHnd_' + sc.toFixed(2), function () { return new THREE.SphereGeometry(0.038 * sc, 8, 8); });
    var armL = SharedAssets.mark(new THREE.Group()); armL.position.set(-0.156 * sc, 1.05 * sc, 0);
    var slL = SharedAssets.mark(new THREE.Mesh(slGeo, sleeveM)); slL.position.set(-0.022 * sc, -0.17 * sc, 0); slL.rotation.z = 0.12; armL.add(slL);
    var hndL = SharedAssets.mark(new THREE.Mesh(hndGeo, skinM)); hndL.position.set(-0.044 * sc, -0.34 * sc, 0); armL.add(hndL); torsoGroup.add(armL);

    var armR = SharedAssets.mark(new THREE.Group()); armR.position.set(0.156 * sc, 1.05 * sc, 0);
    var slR = SharedAssets.mark(new THREE.Mesh(slGeo, sleeveM)); slR.position.set(0.022 * sc, -0.17 * sc, 0); slR.rotation.z = -0.12; armR.add(slR);
    var hndR = SharedAssets.mark(new THREE.Mesh(hndGeo, skinM)); hndR.position.set(0.044 * sc, -0.34 * sc, 0); armR.add(hndR);
    if (opts.wand) {
      var wand = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('chWand_' + sc.toFixed(2), function () { return new THREE.CylinderGeometry(0.007 * sc, 0.012 * sc, 0.28 * sc, 6); }), SharedAssets.getMat('m_wand', function () { return new THREE.MeshStandardMaterial({ color: 0x4a2e14, roughness: 0.75 }); })));
      wand.rotation.x = -0.45; wand.rotation.z = -0.18; wand.position.set(0.112 * sc, -0.44 * sc, -0.07 * sc); armR.add(wand);
    }
    torsoGroup.add(armR);

    var headPivot = SharedAssets.mark(new THREE.Group()); headPivot.position.y = 1.24 * sc; torsoGroup.add(headPivot);
    headPivot.add(SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('chHead_' + sc.toFixed(2), function () { return new THREE.SphereGeometry(0.144 * sc, 14, 14); }), skinM)));
    var hair = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('chHair_' + sc.toFixed(2), function () { return new THREE.SphereGeometry(0.156 * sc, 14, 10, 0, Math.PI * 2, 0, Math.PI * 0.56); }), hairM));
    hair.position.set(0, 0.02 * sc, 0.018 * sc); headPivot.add(hair);
    var tuftGeo = SharedAssets.getGeo('chTuft_' + sc.toFixed(2), function () { return new THREE.ConeGeometry(0.042 * sc, 0.08 * sc, 6); });
    [[-0.03, 0.11, -0.12, -0.6], [0.04, 0.12, -0.11, -0.5]].forEach(function (tf) {
      var tuft = SharedAssets.mark(new THREE.Mesh(tuftGeo, hairM)); tuft.position.set(tf[0] * sc, tf[1] * sc, tf[2] * sc); tuft.rotation.x = tf[3]; headPivot.add(tuft);
    });

    var eyeW = SharedAssets.getMat('m_eyeW', function () { return new THREE.MeshBasicMaterial({ color: 0xffffff }); });
    var eyeP = SharedAssets.getMat('m_eyeP_' + (opts.eyeColor || 0x166534), function () { return new THREE.MeshBasicMaterial({ color: opts.eyeColor || 0x166534 }); });
    var darkM = SharedAssets.getMat('m_dark', function () { return new THREE.MeshBasicMaterial({ color: 0x181412 }); });
    [-0.044, 0.044].forEach(function (ex) {
      var ew = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('chEw_' + sc.toFixed(2), function () { return new THREE.SphereGeometry(0.018 * sc, 8, 8); }), eyeW)); ew.position.set(ex * sc, 0.005 * sc, -0.129 * sc); headPivot.add(ew);
      var ep = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('chEp_' + sc.toFixed(2), function () { return new THREE.SphereGeometry(0.010 * sc, 6, 6); }), eyeP)); ep.position.set(ex * sc, 0.005 * sc, -0.143 * sc); headPivot.add(ep);
      var brow = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('chBrow_' + sc.toFixed(2), function () { return new THREE.BoxGeometry(0.038 * sc, 0.008 * sc, 0.008 * sc); }), hairM)); brow.position.set(ex * sc, 0.036 * sc, -0.135 * sc); headPivot.add(brow);
      if (opts.glasses) {
        var rim = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('chRim_' + sc.toFixed(2), function () { return new THREE.TorusGeometry(0.028 * sc, 0.0045 * sc, 6, 12); }), darkM));
        rim.position.set(ex * sc, opts.halfMoon ? -0.004 * sc : 0.005 * sc, -0.147 * sc);
        if (opts.halfMoon) rim.scale.set(1.0, 0.65, 1.0); headPivot.add(rim);
      }
    });
    if (opts.glasses) {
      var br = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('chBridge_' + sc.toFixed(2), function () { return new THREE.BoxGeometry(0.028 * sc, 0.0045 * sc, 0.0045 * sc); }), darkM));
      br.position.set(0, opts.halfMoon ? -0.004 * sc : 0.005 * sc, -0.147 * sc); headPivot.add(br);
    }
    var nose = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('chNose_' + sc.toFixed(2), function () { return new THREE.ConeGeometry(0.013 * sc, 0.032 * sc, 6); }), skinM));
    nose.rotation.x = -Math.PI / 2; nose.position.set(0, -0.018 * sc, -0.147 * sc); headPivot.add(nose);

    if (opts.scar) {
      var scar = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('chScar_' + sc.toFixed(2), function () { return new THREE.BoxGeometry(0.007 * sc, 0.024 * sc, 0.005 * sc); }), SharedAssets.getMat('m_scar', function () { return new THREE.MeshBasicMaterial({ color: 0xa61c1c }); })));
      scar.position.set(0.028 * sc, 0.052 * sc, -0.137 * sc); scar.rotation.z = 0.28; headPivot.add(scar);
    }
    if (opts.freckles) {
      var frM = SharedAssets.getMat('m_freckle', function () { return new THREE.MeshBasicMaterial({ color: 0xb46238 }); });
      var dotGeo = SharedAssets.getGeo('chFreck_' + sc.toFixed(2), function () { return new THREE.SphereGeometry(0.004 * sc, 4, 4); });
      [[-0.04, -0.02], [-0.055, -0.028], [0.04, -0.02], [0.055, -0.028]].forEach(function (fp) {
        var dot = SharedAssets.mark(new THREE.Mesh(dotGeo, frM)); dot.position.set(fp[0] * sc, fp[1] * sc, -0.141 * sc); headPivot.add(dot);
      });
    }
    if (opts.dumbledore) {
      var backHair = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('chBackHair_' + sc.toFixed(2), function () { return new THREE.CylinderGeometry(0.118 * sc, 0.142 * sc, 0.42 * sc, 10); }), hairM));
      backHair.position.set(0, -0.16 * sc, 0.075 * sc); headPivot.add(backHair);
      var beard = SharedAssets.mark(new THREE.Mesh(SharedAssets.getGeo('chBeard_' + sc.toFixed(2), function () { return new THREE.ConeGeometry(0.092 * sc, 0.38 * sc, 10); }), hairM));
      beard.rotation.x = Math.PI; beard.position.set(0, -0.25 * sc, -0.148 * sc); headPivot.add(beard);
    }

    var capeSpd = 0, capeTurn = 0, curHeadYaw = 0;
    root.userData.animate = function (phase, spd, angVel, dt, idleT, headYawTarget, landSquash) {
      if (idleT !== undefined && spd < 0.01) {
        bodyPivot.position.y = Math.sin(idleT * 2.1) * 0.010 * sc;
        armL.rotation.x = Math.sin(idleT * 1.4) * 0.04; armR.rotation.x = -armL.rotation.x;
        legL.rotation.x *= 0.85; legR.rotation.x *= 0.85;
      } else {
        legL.rotation.x = Math.sin(phase) * 0.32 * spd; legR.rotation.x = -legL.rotation.x;
        armL.rotation.x = -Math.sin(phase) * 0.42 * spd; armR.rotation.x = -armL.rotation.x;
        bodyPivot.position.y = Math.abs(Math.sin(phase)) * 0.042 * spd;
      }
      var sq = landSquash || 0;
      bodyPivot.scale.set(1.0 + sq * 0.48, 1.0 - sq, 1.0 + sq * 0.48);
      curHeadYaw += ((headYawTarget || 0) - curHeadYaw) * Math.min(1, dt * 6);
      headPivot.rotation.y = curHeadYaw;
      capeSpd += (spd - capeSpd) * Math.min(1, dt * 8);
      capeTurn += (HP1.clamp(angVel || 0, -4, 4) - capeTurn) * Math.min(1, dt * 6);
      robePivot.rotation.x = -capeSpd * 0.07; robePivot.rotation.z = -capeTurn * 0.035;
    };
    return root;
  }

  /* =========================================================================
     12 CURVED GLOSSY 2001 SMEKKIES (CatmullRomCurve3 + 8-STAR BURST)
     ========================================================================= */
  function createSmekkieMesh(flavorIdx) {
    var flavors = [
      { key: 'blue', col: 0x2563eb, spec: null }, { key: 'emerald', col: 0x10b981, spec: '#064e3b' },
      { key: 'magenta', col: 0xd946ef, spec: null }, { key: 'cinn', col: 0x9a4b24, spec: '#4a1f0b' },
      { key: 'orange', col: 0xf59e0b, spec: null }
    ];
    var fl = flavors[flavorIdx % flavors.length];
    var tubeGeo = SharedAssets.getGeo('beanTube', function () {
      var curve = new THREE.CatmullRomCurve3([new THREE.Vector3(-0.11, -0.02, 0), new THREE.Vector3(-0.04, 0.035, 0), new THREE.Vector3(0.04, 0.035, 0), new THREE.Vector3(0.11, -0.02, 0)]);
      return new THREE.TubeGeometry(curve, 12, 0.068, 10, false);
    });
    var capGeo = SharedAssets.getGeo('beanCap', function () { return new THREE.SphereGeometry(0.068, 10, 10); });
    var mat = SharedAssets.getMat('m_bean_' + fl.key, function () {
      var tex = null;
      if (fl.spec) {
        tex = SharedAssets.getTex('beanTex_' + fl.key, 64, 64, function (ctx, s) {
          ctx.fillStyle = '#' + fl.col.toString(16).padStart(6, '0'); ctx.fillRect(0, 0, s, s);
          ctx.fillStyle = fl.spec; for (var i = 0; i < 18; i++) { ctx.beginPath(); ctx.arc((i * 23) % s, (i * 37) % s, 2.5 + (i % 3), 0, Math.PI * 2); ctx.fill(); }
        }, true);
      }
      return new THREE.MeshStandardMaterial({ color: tex ? 0xffffff : fl.col, map: tex || null, emissive: fl.col, emissiveIntensity: 0.22, roughness: 0.16, metalness: 0.08 });
    });
    var grp = SharedAssets.mark(new THREE.Group()), tilt = SharedAssets.mark(new THREE.Group());
    tilt.rotation.z = 28 * Math.PI / 180;
    tilt.add(SharedAssets.mark(new THREE.Mesh(tubeGeo, mat)));
    var c1 = SharedAssets.mark(new THREE.Mesh(capGeo, mat)); c1.position.set(-0.11, -0.02, 0); tilt.add(c1);
    var c2 = SharedAssets.mark(new THREE.Mesh(capGeo, mat)); c2.position.set( 0.11, -0.02, 0); tilt.add(c2);
    grp.add(tilt); return { mesh: grp, color: fl.col };
  }

  function spawnSmekkies(parent) {
    var locs = [
      [-7.5, 0.0, -10.2], [7.5, 0.0, -10.2], [-11.8, 0.0, -9.8], [11.8, 0.0, -9.8],
      [-5.2, 0.0, 1.5], [5.2, 0.0, 1.5], [0.0, 0.0, 9.2],
      [-8.0, 4.0, -11.0], [8.0, 4.0, -11.0], [0.0, 4.0, -11.6],
      [19.0, 4.0, -11.0], [23.2, 4.0, -11.0]
    ];
    locs.forEach(function (pt, idx) {
      var b = createSmekkieMesh(idx); b.mesh.position.set(pt[0], pt[1] + 0.62, pt[2]); parent.add(b.mesh);
      var sh = createBlobShadow(parent, pt[0], pt[1], pt[2], 0.42, 0.42);
      HP1.state.beans.push({ mesh: b.mesh, shadow: sh, color: b.color, x: pt[0], baseY: pt[1] + 0.62, z: pt[2], phase: idx * 0.85, collected: false });
    });
  }

  function spawnStarBurst(x, y, z, colorHex) {
    var starGeo = SharedAssets.getGeo('burstStar', function () { return new THREE.OctahedronGeometry(0.085, 0); });
    var mat = new THREE.MeshBasicMaterial({ color: colorHex, transparent: true, opacity: 1.0 });
    var parts = [];
    for (var i = 0; i < 8; i++) {
      var a = (i / 8) * Math.PI * 2, m = new THREE.Mesh(starGeo, mat); m.position.set(x, y, z); HP1.scene.add(m);
      parts.push({ mesh: m, vx: Math.cos(a) * (1.8 + Math.random() * 0.8), vy: 1.4 + Math.random() * 1.2, vz: Math.sin(a) * (1.8 + Math.random() * 0.8) });
    }
    HP1.state.bursts.push({ parts: parts, mat: mat, life: 0.55, maxLife: 0.55 });
  }

  HP1.SharedAssets = SharedAssets;
  HP1.Assets = {
    applyTexelLock: applyTexelLock,
    applyVerticalAO: applyVerticalAO,
    getBlobShadowMat: getBlobShadowMat,
    createBlobShadow: createBlobShadow,
    makeGlowSprite: makeGlowSprite,
    createMatteRobeTexture: createMatteRobeTexture,
    getMaterials: getMaterials,
    addSolidBox: addSolidBox,
    addPropCol: addPropCol,
    createTudorArchSurround: createTudorArchSurround,
    buildWallWithPortal: buildWallWithPortal,
    createGreatHallPreview: createGreatHallPreview,
    createBarrelVault: createBarrelVault,
    createGothicRoseWindow: createGothicRoseWindow,
    createPersianCarpet: createPersianCarpet,
    createHallLantern: createHallLantern,
    createArmorStand: createArmorStand,
    createHBrazierPillar: createHBrazierPillar,
    createBroomShieldCluster: createBroomShieldCluster,
    traceShieldClip: traceShieldClip,
    createHouseCrest: createHouseCrest,
    createRichPortrait: createRichPortrait,
    buildCharacter2001: buildCharacter2001,
    createSmekkieMesh: createSmekkieMesh,
    spawnSmekkies: spawnSmekkies,
    spawnStarBurst: spawnStarBurst
  };
})();
