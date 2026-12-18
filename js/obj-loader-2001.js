(function () {
  var HP1 = window.HP1 = window.HP1 || {};

  function parseObjByMaterial(text) {
    var positions = [], uvs = [], normals = [];
    var buckets = {};
    var curMtl = 'default';

    function getBucket(name) {
      if (!buckets[name]) {
        buckets[name] = { pos: [], uv: [], norm: [], hasUv: false, hasNorm: false };
      }
      return buckets[name];
    }

    function resolveIndex(tok, len) {
      var idx = parseInt(tok, 10);
      if (isNaN(idx)) return -1;
      return idx < 0 ? (len + idx) : (idx - 1);
    }

    var lines = text.split(/\r?\n/);
    for (var i = 0; i < lines.length; i++) {
      var line = lines[i].trim();
      if (!line || line.charAt(0) === '#') continue;
      var sp = line.split(/\s+/);
      var cmd = sp[0];

      if (cmd === 'v' && sp.length >= 4) {
        positions.push(parseFloat(sp[1]), parseFloat(sp[2]), parseFloat(sp[3]));
      } else if (cmd === 'vt' && sp.length >= 3) {
        uvs.push(parseFloat(sp[1]), parseFloat(sp[2]));
      } else if (cmd === 'vn' && sp.length >= 4) {
        normals.push(parseFloat(sp[1]), parseFloat(sp[2]), parseFloat(sp[3]));
      } else if (cmd === 'usemtl' && sp.length >= 2) {
        curMtl = sp.slice(1).join(' ');
      } else if (cmd === 'f' && sp.length >= 4) {
        var b = getBucket(curMtl);
        var verts = [];
        for (var k = 1; k < sp.length; k++) {
          var parts = sp[k].split('/');
          verts.push({
            v: resolveIndex(parts[0], positions.length / 3),
            vt: (parts.length > 1 && parts[1] !== '') ? resolveIndex(parts[1], uvs.length / 2) : -1,
            vn: (parts.length > 2 && parts[2] !== '') ? resolveIndex(parts[2], normals.length / 3) : -1
          });
        }
        for (var t = 1; t < verts.length - 1; t++) {
          var tri = [verts[0], verts[t], verts[t + 1]];
          for (var c = 0; c < 3; c++) {
            var vtObj = tri[c];
            var vi = vtObj.v * 3;
            b.pos.push(positions[vi] || 0, positions[vi + 1] || 0, positions[vi + 2] || 0);
            if (vtObj.vt >= 0) {
              var ti = vtObj.vt * 2;
              b.uv.push(uvs[ti] || 0, uvs[ti + 1] || 0);
              b.hasUv = true;
            } else {
              b.uv.push(0, 0);
            }
            if (vtObj.vn >= 0) {
              var ni = vtObj.vn * 3;
              b.norm.push(normals[ni] || 0, normals[ni + 1] || 1, normals[ni + 2] || 0);
              b.hasNorm = true;
            }
          }
        }
      }
    }
    return buckets;
  }

  function loadObj2001(opts, onLoad, onError) {
    if (!opts || !opts.objUrl || typeof THREE === 'undefined') {
      if (onError) onError('Ongeldige loadObj2001-aanroep.');
      return;
    }

    var matDefs = opts.materials || {};
    var mtlKeys = Object.keys(matDefs);
    var loadedTex = {};
    var texDone = 0;
    var objText = null;
    var failed = false;

    function fail(msg) {
      if (failed) return;
      failed = true;
      if (onError) onError(msg);
    }

    function tryFinalize() {
      if (failed || objText === null || texDone < mtlKeys.length) return;

      var buckets = parseObjByMaterial(objText);
      var inner = new THREE.Group();
      var minY = Infinity, maxY = -Infinity;
      var triTotal = 0;

      Object.keys(buckets).forEach(function (mtlName) {
        var b = buckets[mtlName];
        if (!b.pos.length) return;

        var geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.Float32BufferAttribute(b.pos, 3));
        if (b.hasUv) {
          geo.setAttribute('uv', new THREE.Float32BufferAttribute(b.uv, 2));
        }
        if (b.hasNorm && b.norm.length === b.pos.length) {
          geo.setAttribute('normal', new THREE.Float32BufferAttribute(b.norm, 3));
        } else {
          geo.computeVertexNormals();
        }
        geo.computeBoundingBox();
        if (geo.boundingBox) {
          if (geo.boundingBox.min.y < minY) minY = geo.boundingBox.min.y;
          if (geo.boundingBox.max.y > maxY) maxY = geo.boundingBox.max.y;
        }
        triTotal += b.pos.length / 9;

        var def = matDefs[mtlName] || {};
        var tex = loadedTex[mtlName] || null;
        var mat = new THREE.MeshStandardMaterial({
          map: tex,
          color: tex ? 0xffffff : (def.color !== undefined ? def.color : 0x8a6d56),
          roughness: def.roughness !== undefined ? def.roughness : 0.90,
          metalness: def.metalness !== undefined ? def.metalness : 0.0,
          side: def.doubleSide ? THREE.DoubleSide : THREE.FrontSide
        });
        if (def.alphaTest !== undefined) {
          mat.alphaTest = def.alphaTest;
          mat.transparent = false;
        }
        var mesh = new THREE.Mesh(geo, mat);
        mesh.name = mtlName;
        inner.add(mesh);
      });

      if (!triTotal || !isFinite(minY) || !isFinite(maxY) || maxY <= minY) {
        fail('Lege of ongeldige OBJ-geometrie: ' + opts.objUrl);
        return;
      }

      var targetH = opts.targetHeight || 1.95;
      var sc = targetH / (maxY - minY);
      inner.scale.setScalar(sc);
      inner.position.y = -minY * sc;
      if (opts.faceYawOffset) inner.rotation.y = opts.faceYawOffset;

      var lookPivot = new THREE.Group();
      lookPivot.rotation.order = 'YXZ';
      lookPivot.add(inner);

      var root = new THREE.Group();
      root.add(lookPivot);
      root.userData.isObj2001 = true;
      root.userData.triangles = triTotal;

      var curLook = 0, curLean = 0, curBank = 0;
      var isPlayer = !!opts.isPlayer;
      root.userData.animate = function (phase, spd, angVel, dt, idleT, headYawTarget, landSquash) {
        var t = idleT || 0;
        var dti = Math.min(1, (dt || 0.016) * 10);
        if (isPlayer) {
          var s = spd || 0;
          var sq = landSquash || 0;
          if (s < 0.01) {
            var brP = 1.0 + Math.sin(t * 2.1) * 0.006;
            lookPivot.position.y = 0;
            lookPivot.scale.set(1.0 + sq * 0.42, brP - sq, 1.0 + sq * 0.42);
            curLean += (0 - curLean) * dti;
            curBank += (0 - curBank) * dti;
            curLook += (0 - curLook) * dti;
          } else {
            // Ritmische 2001-loopcadans, lichte voorover-leuning (-Z) & landingsveer
            lookPivot.position.y = Math.abs(Math.sin(phase || 0)) * 0.044 * s;
            lookPivot.scale.set(1.0 + sq * 0.42, 1.0 - sq, 1.0 + sq * 0.42);
            var targetLean = -0.105 * s;
            var avClamped = Math.max(-4, Math.min(4, angVel || 0));
            var targetBank = Math.sin(phase || 0) * 0.038 * s - avClamped * 0.028;
            var targetTwist = Math.sin(phase || 0) * 0.055 * s;
            curLean += (targetLean - curLean) * dti;
            curBank += (targetBank - curBank) * dti;
            curLook += (targetTwist - curLook) * dti;
          }
          lookPivot.rotation.x = curLean;
          lookPivot.rotation.z = curBank;
          lookPivot.rotation.y = curLook;
          return;
        }
        // Subtiele 2001-ademhaling vanaf de vloer (laarzen blijven vast op y = 0)
        var breath = 1.0 + Math.sin(t * 1.9) * 0.0055;
        inner.scale.set(sc, sc * breath, sc);
        inner.position.y = -minY * sc * breath;

        // Dignified subtle turn toward Harry without twisting boots wildly
        var desired = Math.max(-0.24, Math.min(0.24, (headYawTarget || 0) * 0.44));
        curLook += (desired - curLook) * Math.min(1, (dt || 0.016) * 3.5);
        lookPivot.rotation.y = curLook;
      };

      if (onLoad) onLoad(root);
    }

    // 1. Laad de 2001 .obj-tekst
    if (typeof fetch !== 'function') {
      fail('fetch() niet beschikbaar.');
      return;
    }
    fetch(opts.objUrl)
      .then(function (res) {
        if (!res.ok) throw new Error('HTTP ' + res.status + ' bij ' + opts.objUrl);
        return res.text();
      })
      .then(function (txt) {
        objText = txt;
        tryFinalize();
      })
      .catch(function (err) { fail(err && err.message ? err.message : String(err)); });

    // 2. Laad alle gekoppelde texturesheets (sRGB + flipY = true)
    if (mtlKeys.length === 0) {
      tryFinalize();
      return;
    }
    var texLoader = new THREE.TextureLoader();
    mtlKeys.forEach(function (mtlName) {
      var def = matDefs[mtlName];
      if (!def || !def.map) {
        texDone++;
        tryFinalize();
        return;
      }
      texLoader.load(
        def.map,
        function (tex) {
          tex.encoding = THREE.sRGBEncoding;
          tex.flipY = true;
          tex.needsUpdate = true;
          loadedTex[mtlName] = tex;
          texDone++;
          tryFinalize();
        },
        undefined,
        function () { fail('Texture kon niet laden: ' + def.map); }
      );
    });
  }

  HP1.parseObjByMaterial = parseObjByMaterial;
  HP1.loadObj2001 = loadObj2001;
})();
