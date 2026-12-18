(function () {
  var HP1 = window.HP1 = window.HP1 || {};

  var isMobile = /iPhone|iPad|iPod|Android/i.test(navigator.userAgent);
  var TEX_SIZE = isMobile ? 256 : 512;
  var STORAGE_KEY = 'hp1_2001_bitmaps_v1';
  function $(id) { return document.getElementById(id); }
  function clamp(v, lo, hi) { return v < lo ? lo : (v > hi ? hi : v); }
  function angleLerp(a, b, t) { return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * Math.min(1, t); }

  /* SAFE STORAGE WRAPPER */
  var memStore = {};
  var SafeStorage = {
    get: function (k, def) {
      try { var v = localStorage.getItem(k); return v !== null ? JSON.parse(v) : def; }
      catch (e) { return (k in memStore) ? memStore[k] : def; }
    },
    set: function (k, v) {
      memStore[k] = v;
      try { localStorage.setItem(k, JSON.stringify(v)); return true; }
      catch (e) { return false; }
    }
  };

  /* =========================================================================
     GAME STATE & BITMAP REGISTRY
     ========================================================================= */
  var state = {
    freeFly: false, flyDir: 0, modalOpen: false,
    beansCollected: 0, totalBeans: 12,
    player: {
      x: 0.0, y: 0.0, z: 5.5, vx: 0, vy: 0, vz: 0, yaw: 0.0,
      onGround: true, wasOnGround: true, coyote: 0, jumpBuf: 0,
      walkPhase: 0, lastStepPhase: 0, spdNorm: 0, angVel: 0,
      landSpring: 0, landVel: 0
    },
    camYaw: 0.0, targetCamYaw: 0.0, camPitch: 0.14, targetCamPitch: 0.14, curCamDist: 4.2,
    keys: {}, joy: { x: 0, y: 0 },
    colliders: [], camObstacles: [], flames: [], npcs: [],
    beans: [], bursts: [],
    ghCandles: null, harryShadow: null,
    artSlots: {}, customBitmaps: {}
  };

  var renderer, scene, camera, harryRig, raycaster, camOrig, camDir;

  HP1.isMobile = isMobile;
  HP1.TEX_SIZE = TEX_SIZE;
  HP1.STORAGE_KEY = STORAGE_KEY;
  HP1.$ = $;
  HP1.clamp = clamp;
  HP1.angleLerp = angleLerp;
  HP1.SafeStorage = SafeStorage;
  HP1.state = state;
  HP1.loadedObjNames = [];
  HP1.reportObjLoaded = function (label) {
    if (HP1.loadedObjNames.indexOf(label) < 0) HP1.loadedObjNames.push(label);
    if (window.showToast) window.showToast('2001 ' + HP1.loadedObjNames.join(' + ') + ' (.obj) geladen');
  };

  /* =========================================================================
     BITMAP CONVERSION, SEAMLESS GENERATOR & LIVE 3D APPLICATION
     ========================================================================= */
  function makeSeamlessDataUrl(img, size) {
    var cOrig = document.createElement('canvas'); cOrig.width = size; cOrig.height = size;
    var ctxOrig = cOrig.getContext('2d');
    var side = Math.min(img.width, img.height);
    var sx = (img.width - side) / 2, sy = (img.height - side) / 2;
    ctxOrig.imageSmoothingEnabled = true;
    ctxOrig.drawImage(img, sx, sy, side, side, 0, 0, size, size);

    var cShift = document.createElement('canvas'); cShift.width = size; cShift.height = size;
    var ctxShift = cShift.getContext('2d');
    var half = Math.floor(size / 2);
    ctxShift.drawImage(cOrig, 0, 0, half, half, size - half, size - half, half, half);
    ctxShift.drawImage(cOrig, half, 0, size - half, half, 0, size - half, size - half, half);
    ctxShift.drawImage(cOrig, 0, half, half, size - half, size - half, 0, half, size - half);
    ctxShift.drawImage(cOrig, half, half, size - half, size - half, 0, 0, size - half, size - half);

    var origData = ctxOrig.getImageData(0, 0, size, size).data;
    var shiftImg = ctxShift.getImageData(0, 0, size, size);
    var sd = shiftImg.data;

    for (var y = 0; y < size; y++) {
      var ny = 1 - Math.abs((2 * y) / size - 1);
      for (var x = 0; x < size; x++) {
        var nx = 1 - Math.abs((2 * x) / size - 1);
        var a = nx * ny;
        // Smoothstep sharpening for clean, seamless cross-fade over center seams
        a = a * a * (3 - 2 * a);
        var idx = (y * size + x) * 4;
        sd[idx]     = (sd[idx]     * (1 - a) + origData[idx]     * a) | 0;
        sd[idx + 1] = (sd[idx + 1] * (1 - a) + origData[idx + 1] * a) | 0;
        sd[idx + 2] = (sd[idx + 2] * (1 - a) + origData[idx + 2] * a) | 0;
        sd[idx + 3] = 255;
      }
    }
    ctxShift.putImageData(shiftImg, 0, 0);
    return cShift.toDataURL('image/jpeg', 0.84);
  }

  function applyDataUrlToSlot(slotId, dataUrl, saveToStorage) {
    var slot = state.artSlots[slotId]; if (!slot) return;
    var img = new Image();
    img.onload = function () {
      var tex;
      if (slot.isCrest) {
        // Clip uploaded bitmap cleanly inside the 3D shield silhouette!
        var c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
        var ctx = c.getContext('2d');
        ctx.clearRect(0, 0, c.width, c.height);
        ctx.save();
        HP1.Assets.traceShieldClip(ctx, c.width, c.height);
        ctx.clip();
        ctx.drawImage(img, 0, 0, c.width, c.height);
        ctx.restore();
        HP1.Assets.traceShieldClip(ctx, c.width, c.height);
        ctx.strokeStyle = '#e5be52'; ctx.lineWidth = Math.max(4, c.width * 0.03); ctx.stroke();
        tex = new THREE.CanvasTexture(c);
      } else {
        tex = new THREE.Texture(img);
      }
      tex.encoding = THREE.sRGBEncoding;
      tex.flipY = true;
      if (slot.isTile) {
        tex.wrapS = THREE.RepeatWrapping;
        tex.wrapT = THREE.RepeatWrapping;
      }
      tex.needsUpdate = true;

      var prev = slot.mat.map;
      slot.mat.map = tex;
      slot.mat.needsUpdate = true;
      if (slot.extraMats && slot.extraMats.length) {
        slot.extraMats.forEach(function (em) { em.map = tex; em.needsUpdate = true; });
      }
      if (prev && prev !== slot.defaultTex && !(prev.userData && prev.userData.shared)) prev.dispose();

      state.customBitmaps[slotId] = dataUrl;
      if (saveToStorage) SafeStorage.set(STORAGE_KEY, state.customBitmaps);
      var thumb = document.getElementById('thumb_' + slotId);
      if (thumb) thumb.src = dataUrl;
    };
    img.src = dataUrl;
  }

  function resetSlotToDefault(slotId, saveToStorage) {
    var slot = state.artSlots[slotId]; if (!slot) return;
    var prev = slot.mat.map;
    slot.mat.map = slot.defaultTex;
    slot.mat.needsUpdate = true;
    if (slot.extraMats && slot.extraMats.length) {
      slot.extraMats.forEach(function (em) { em.map = slot.defaultTex; em.needsUpdate = true; });
    }
    if (prev && prev !== slot.defaultTex && !(prev.userData && prev.userData.shared)) prev.dispose();
    delete state.customBitmaps[slotId];
    if (saveToStorage) SafeStorage.set(STORAGE_KEY, state.customBitmaps);
    var thumb = document.getElementById('thumb_' + slotId);
    if (thumb) thumb.src = slot.defaultThumb;
  }

  function convertImageTo2001Bitmap(img, size, applyOilFilter) {
    var c = document.createElement('canvas');
    c.width = size; c.height = size;
    var ctx = c.getContext('2d');
    // Center-crop cover fit
    var side = Math.min(img.width, img.height);
    var sx = (img.width - side) / 2, sy = (img.height - side) / 2;
    ctx.imageSmoothingEnabled = true;
    ctx.drawImage(img, sx, sy, side, side, 0, 0, size, size);

    if (applyOilFilter) {
      // Warm 2001 Hogwarts amber/sepia varnish wash
      ctx.fillStyle = 'rgba(138, 86, 28, 0.22)';
      ctx.fillRect(0, 0, size, size);
      // Soft dark oil-painting edge vignette
      var vg = ctx.createRadialGradient(size / 2, size / 2, size * 0.26, size / 2, size / 2, size * 0.68);
      vg.addColorStop(0, 'rgba(0,0,0,0)');
      vg.addColorStop(1, 'rgba(14, 8, 4, 0.52)');
      ctx.fillStyle = vg;
      ctx.fillRect(0, 0, size, size);
    }
    return c.toDataURL('image/jpeg', 0.78);
  }

  HP1.applyDataUrlToSlot = applyDataUrlToSlot;

  /* =========================================================================
     BITMAP STUDIO UI LOGIC (PRO: 15 SLOTS + SEAMLESS + .JPG DOWNLOAD)
     ========================================================================= */
  var activeUploadSlotId = null;

  function setView(x, y, z, yaw, pitch, label) {
    state.player.x = x; state.player.y = y; state.player.z = z; state.player.vy = 0;
    state.player.yaw = yaw; state.camYaw = yaw; state.targetCamYaw = yaw;
    state.camPitch = pitch; state.targetCamPitch = pitch;
    if (label) window.showToast(label);
  }

  function closeBitmapModal() {
    state.modalOpen = false;
    $('bitmap-modal').style.display = 'none';
    $('import-panel').style.display = 'none';
  }

  function downloadSlotAsJpg(slotId) {
    var slot = state.artSlots[slotId]; if (!slot) return;
    var res = parseInt($('bm-res').value, 10) || 128;
    var src = state.customBitmaps[slotId] || slot.defaultThumb;
    var img = new Image();
    img.onload = function () {
      var c = document.createElement('canvas'); c.width = res; c.height = res;
      var ctx = c.getContext('2d');
      var side = Math.min(img.width, img.height);
      var sx = (img.width - side) / 2, sy = (img.height - side) / 2;
      ctx.imageSmoothingEnabled = true;
      ctx.drawImage(img, sx, sy, side, side, 0, 0, res, res);
      var jpgUrl = c.toDataURL('image/jpeg', 0.85);
      var a = document.createElement('a');
      a.href = jpgUrl;
      a.download = slotId + '_' + res + 'px.jpg';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      window.showToast('Gedownload: ' + slotId + '_' + res + 'px.jpg');
    };
    img.src = src;
  }

  function renderBitmapStudioList() {
    var list = $('studio-list'); if (!list) return;
    list.innerHTML = '';
    var sections = [
      { label: '🏛️ Architectuur & Omgeving (5)', ids: ['wall_sandstone', 'wall_purple_stone', 'floor_tiles', 'wood_door', 'rose_window'] },
      { label: '🛡️ Afdelingswapens (4)', ids: ['crest_gryffindor', 'crest_ravenclaw', 'crest_hufflepuff', 'crest_slytherin'] },
      { label: '🖼️ Schilderijen (6)', ids: ['p_edelman', 'p_geleerde', 'p_sterren', 'p_tovenaar', 'p_nis_w', 'p_nis_o'] }
    ];
    sections.forEach(function (sec) {
      var hdr = document.createElement('div');
      hdr.className = 'studio-sec-head';
      hdr.textContent = sec.label;
      list.appendChild(hdr);

      sec.ids.forEach(function (sid) {
        var slot = state.artSlots[sid]; if (!slot) return;
        var card = document.createElement('div'); card.className = 'slot-card';
        var curSrc = state.customBitmaps[sid] || slot.defaultThumb;
        var seamlessBtnHtml = slot.isTile ? '<button class="mini-btn" data-act="seamless" type="button">🧩 Seamless</button>' : '';
        card.innerHTML =
          '<img class="slot-thumb" id="thumb_' + sid + '" src="' + curSrc + '" alt="' + slot.title + '">' +
          '<div class="slot-info">' +
            '<div class="slot-title">' + slot.title + '</div>' +
            '<div class="slot-loc">' + slot.loc + '</div>' +
            '<div class="slot-btns">' +
              '<button class="mini-btn" data-act="pick" type="button">📁 Kies Foto</button>' +
              seamlessBtnHtml +
              '<button class="mini-btn" data-act="dl" type="button">💾 Download .jpg</button>' +
              '<button class="mini-btn" data-act="view" type="button">👁️ Bekijk</button>' +
              '<button class="mini-btn danger" data-act="reset" type="button">↺</button>' +
            '</div>' +
          '</div>';

        card.querySelector('[data-act="pick"]').onclick = function () {
          activeUploadSlotId = sid;
          var inp = $('bm-file-input'); inp.value = ''; inp.click();
        };
        if (slot.isTile) {
          card.querySelector('[data-act="seamless"]').onclick = function () {
            var res = parseInt($('bm-res').value, 10) || 128;
            var src = state.customBitmaps[sid] || slot.defaultThumb;
            var img = new Image();
            img.onload = function () {
              var seamUrl = makeSeamlessDataUrl(img, res);
              applyDataUrlToSlot(sid, seamUrl, true);
              window.showToast('🧩 Seamless (' + res + '×' + res + ') toegepast op ' + slot.title + '!');
            };
            img.src = src;
          };
        }
        card.querySelector('[data-act="dl"]').onclick = function () {
          downloadSlotAsJpg(sid);
        };
        card.querySelector('[data-act="view"]').onclick = function () {
          closeBitmapModal();
          var v = slot.view;
          setView(v.x, v.y, v.z, v.yaw, v.pitch, '👁️ ' + slot.title);
        };
        card.querySelector('[data-act="reset"]').onclick = function () {
          resetSlotToDefault(sid, true);
          window.showToast(slot.title + ' hersteld naar standaard.');
        };
        list.appendChild(card);
      });
    });
  }

  function setupBitmapStudio() {
    $('btn-bitmaps').onclick = function () {
      state.modalOpen = true;
      state.joy.x = 0; state.joy.y = 0;
      renderBitmapStudioList();
      $('bitmap-modal').style.display = 'flex';
    };
    $('btn-studio-close').onclick = closeBitmapModal;

    $('bm-file-input').onchange = function (e) {
      var file = e.target.files && e.target.files[0];
      if (!file || !activeUploadSlotId) return;
      var targetSlot = activeUploadSlotId;
      var slot = state.artSlots[targetSlot];
      var res = parseInt($('bm-res').value, 10) || 128;
      var useFilter = !!$('bm-filter').checked;
      var useSeamless = !!($('bm-seamless') && $('bm-seamless').checked);

      var reader = new FileReader();
      reader.onload = function (ev) {
        var img = new Image();
        img.onload = function () {
          var dataUrl = convertImageTo2001Bitmap(img, res, useFilter);
          if (slot && slot.isTile && useSeamless) {
            var img2 = new Image();
            img2.onload = function () {
              var seamUrl = makeSeamlessDataUrl(img2, res);
              applyDataUrlToSlot(targetSlot, seamUrl, true);
              window.showToast('🧩 Seamless Bitmap (' + res + '×' + res + ') toegepast op ' + slot.title + '!');
            };
            img2.src = dataUrl;
          } else {
            applyDataUrlToSlot(targetSlot, dataUrl, true);
            window.showToast('Bitmap (' + res + '×' + res + ') toegepast op ' + slot.title + '!');
          }
        };
        img.src = ev.target.result;
      };
      reader.readAsDataURL(file);
    };

    $('btn-export-pack').onclick = function () {
      var json = JSON.stringify(state.customBitmaps);
      try {
        var ta = document.createElement('textarea');
        ta.value = json; ta.style.position = 'fixed'; ta.style.left = '-9999px';
        document.body.appendChild(ta); ta.focus(); ta.select();
        var ok = document.execCommand('copy');
        document.body.removeChild(ta);
        if (ok) { window.showToast('Bitmap-Pack (' + Object.keys(state.customBitmaps).length + ' slots) gekopieerd!'); return; }
      } catch (err) {}
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(json).then(function () { window.showToast('Bitmap-Pack gekopieerd!'); }).catch(function () { window.showToast('Kopiëren mislukt.'); });
      } else { window.showToast('Kopiëren niet ondersteund.'); }
    };

    $('btn-import-toggle').onclick = function () {
      var p = $('import-panel');
      p.style.display = (p.style.display === 'flex') ? 'none' : 'flex';
      if (p.style.display === 'flex') $('import-ta').value = '';
    };
    $('btn-import-cancel').onclick = function () { $('import-panel').style.display = 'none'; };
    $('btn-import-apply').onclick = function () {
      try {
        var parsed = JSON.parse($('import-ta').value.trim());
        var count = 0;
        Object.keys(parsed).forEach(function (sid) {
          if (state.artSlots[sid] && typeof parsed[sid] === 'string' && parsed[sid].indexOf('data:image/') === 0) {
            applyDataUrlToSlot(sid, parsed[sid], true);
            count++;
          }
        });
        $('import-panel').style.display = 'none';
        window.showToast(count + ' bitmap(s) geïmporteerd!');
      } catch (err) {
        window.showToast('Ongeldige JSON-pack.');
      }
    };

    $('btn-reset-all').onclick = function () {
      Object.keys(state.artSlots).forEach(function (sid) { resetSlotToDefault(sid, false); });
      SafeStorage.set(STORAGE_KEY, {});
      window.showToast('Alle 15 slots hersteld naar standaard.');
    };
  }

  /* =========================================================================
     PHYSICS & SURFACE DETECTION
     ========================================================================= */
  function isInStairFootprint(x, z) { return x >= -2.95 && x <= 2.95 && z >= -8.25 && z <= -1.75; }
  function getStairRampY(z) { var t = clamp((-1.95 - z) / 6.05, 0, 1); return Math.min(4.0, t * 4.0 + 0.12); }
  function getSurfaceAt(x, y, z) {
    if (y < 0.4 && Math.abs(x) <= 5.0 && z >= 0.0 && z <= 8.0) return 'carpet';
    if (Math.abs(x) <= 3.2 && z >= -8.2 && z <= -1.8) return 'wood';
    return 'stone';
  }
  function checkHoriz(nx, ny, nz, r) {
    for (var i = 0; i < state.colliders.length; i++) {
      var c = state.colliders[i];
      if (nx + r > c.minX && nx - r < c.maxX && nz + r > c.minZ && nz - r < c.maxZ) {
        if (c.isFloor && ny > c.maxY - 0.65) continue;
        if (ny < c.maxY - 0.55 && ny + 1.55 > c.minY) return true;
      }
    }
    return false;
  }
  function getGroundY(x, y, z, r) {
    var best = -999;
    if (isInStairFootprint(x, z)) { var ry = getStairRampY(z); if (ry <= y + 0.72 && ry > best) best = ry; }
    for (var j = 0; j < state.colliders.length; j++) {
      var c = state.colliders[j];
      if (!c.isFloor) continue;
      if (x + r > c.minX && x - r < c.maxX && z + r > c.minZ && z - r < c.maxZ) {
        if (c.maxY <= y + 0.62 && c.maxY > best) best = c.maxY;
      }
    }
    return best;
  }

  /* =========================================================================
     3-FINGER ISOLATED iOS MULTI-TOUCH & HUD CONTROLS
     ========================================================================= */
  function setupControls() {
    var joyBase = $('joy-base'), joyKnob = $('joy-knob'), camZone = $('touch-cam-zone'), jumpBtn = $('btn-jump');
    var joyTouchId = null, camTouchId = null, jumpTouchId = null, camLX = 0, camLY = 0;

    function updateJoy(cx, cy) {
      var r = joyBase.getBoundingClientRect(), dx = cx - (r.left + r.width / 2), dy = cy - (r.top + r.height / 2);
      var maxR = r.width * 0.42, d = Math.hypot(dx, dy);
      if (d > maxR) { dx = dx / d * maxR; dy = dy / d * maxR; }
      joyKnob.style.transform = 'translate(' + dx + 'px,' + dy + 'px)';
      state.joy.x = dx / maxR; state.joy.y = -dy / maxR;
    }

    joyBase.addEventListener('touchstart', function (e) {
      if (state.modalOpen) return;
      e.preventDefault(); HP1.Audio2001.unlockOnGesture();
      for (var i = 0; i < e.changedTouches.length; i++) if (joyTouchId === null) { joyTouchId = e.changedTouches[i].identifier; updateJoy(e.changedTouches[i].clientX, e.changedTouches[i].clientY); }
    }, { passive: false });
    joyBase.addEventListener('touchmove', function (e) {
      if (state.modalOpen) return;
      e.preventDefault();
      for (var i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === joyTouchId) updateJoy(e.changedTouches[i].clientX, e.changedTouches[i].clientY);
    }, { passive: false });
    var endJoy = function (e) { for (var i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === joyTouchId) { joyTouchId = null; state.joy.x = 0; state.joy.y = 0; joyKnob.style.transform = 'translate(0,0)'; } };
    joyBase.addEventListener('touchend', endJoy); joyBase.addEventListener('touchcancel', endJoy);

    jumpBtn.addEventListener('touchstart', function (e) {
      if (state.modalOpen) return;
      e.preventDefault(); e.stopPropagation(); HP1.Audio2001.unlockOnGesture();
      if (e.changedTouches[0]) jumpTouchId = e.changedTouches[0].identifier;
      jumpBtn.classList.add('pressed'); state.player.jumpBuf = 0.14;
    }, { passive: false });
    var endJump = function () { jumpTouchId = null; jumpBtn.classList.remove('pressed'); };
    jumpBtn.addEventListener('touchend', endJump); jumpBtn.addEventListener('touchcancel', endJump);
    jumpBtn.addEventListener('mousedown', function (e) { if (state.modalOpen) return; e.stopPropagation(); HP1.Audio2001.unlockOnGesture(); state.player.jumpBuf = 0.14; });

    camZone.addEventListener('touchstart', function (e) {
      if (state.modalOpen) return;
      if (e.target && e.target.closest && e.target.closest('.hud-btn')) return;
      e.preventDefault(); HP1.Audio2001.unlockOnGesture();
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        if (t.identifier !== joyTouchId && t.identifier !== jumpTouchId && camTouchId === null) { camTouchId = t.identifier; camLX = t.clientX; camLY = t.clientY; }
      }
    }, { passive: false });
    camZone.addEventListener('touchmove', function (e) {
      if (state.modalOpen) return;
      e.preventDefault();
      for (var i = 0; i < e.changedTouches.length; i++) {
        var t = e.changedTouches[i];
        if (t.identifier === camTouchId) {
          state.targetCamYaw -= (t.clientX - camLX) * 0.0034;
          state.targetCamPitch = clamp(state.targetCamPitch + (t.clientY - camLY) * 0.0024, -0.32, 0.68);
          camLX = t.clientX; camLY = t.clientY;
        }
      }
    }, { passive: false });
    var endCam = function (e) { for (var i = 0; i < e.changedTouches.length; i++) if (e.changedTouches[i].identifier === camTouchId) camTouchId = null; };
    camZone.addEventListener('touchend', endCam); camZone.addEventListener('touchcancel', endCam);

    var md = false, mx0 = 0, my0 = 0;
    $('game-canvas').addEventListener('mousedown', function (e) { if (state.modalOpen) return; md = true; mx0 = e.clientX; my0 = e.clientY; HP1.Audio2001.unlockOnGesture(); });
    window.addEventListener('mousemove', function (e) {
      if (!md || state.modalOpen) return;
      state.targetCamYaw -= (e.clientX - mx0) * 0.0034;
      state.targetCamPitch = clamp(state.targetCamPitch + (e.clientY - my0) * 0.0024, -0.32, 0.68);
      mx0 = e.clientX; my0 = e.clientY;
    });
    window.addEventListener('mouseup', function () { md = false; });

    window.addEventListener('keydown', function (e) {
      if (state.modalOpen) return;
      HP1.Audio2001.unlockOnGesture(); state.keys[e.code] = true;
      if (e.code === 'Space') state.player.jumpBuf = 0.14;
    });
    window.addEventListener('keyup', function (e) { state.keys[e.code] = false; });

    $('btn-v1').onclick = function () { setView(11.0, 0.0, -4.5, -Math.PI / 2, -0.05, '1: Schilderijen Oostwand'); };
    $('btn-v2').onclick = function () { setView(-9.5, 0.0,  1.0,  Math.PI / 2, -0.22, '2: Afdelingswapens Westwand'); };
    $('btn-v3').onclick = function () { setView(11.5, 0.0,  1.0, -Math.PI / 2,  0.02, '3: Grote Zaal-Doorkijk'); };
    $('btn-v4').onclick = function () { setView(13.8, 4.0,-11.0, -Math.PI / 2,  0.10, '4: Oosttunnel (0% Z-fighting)'); };

    $('btn-audio').onclick = function () { HP1.Audio2001.setEnabled(!HP1.Audio2001.enabled); };
    $('btn-fly').onclick = function (e) {
      state.freeFly = !state.freeFly; e.target.classList.toggle('on', state.freeFly);
      $('fly-btns').style.display = state.freeFly ? 'flex' : 'none';
    };
    var bUp = $('btn-fly-up'), bDn = $('btn-fly-dn');
    bUp.onmousedown = bUp.ontouchstart = function (e) { if (e && e.preventDefault) e.preventDefault(); state.flyDir = 1; };
    bUp.onmouseup = bUp.ontouchend = function () { state.flyDir = 0; };
    bDn.onmousedown = bDn.ontouchstart = function (e) { if (e && e.preventDefault) e.preventDefault(); state.flyDir = -1; };
    bDn.onmouseup = bDn.ontouchend = function () { state.flyDir = 0; };
  }

  /* =========================================================================
     INIT & MAIN LOOP
     ========================================================================= */
  var lastT = performance.now(), fpsF = 0, fpsT = performance.now(), curFps = 60;
  var tmpObj = new THREE.Object3D();

  function init() {
    renderer = new THREE.WebGLRenderer({ canvas: $('game-canvas'), antialias: !isMobile, powerPreference: 'high-performance' });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.outputEncoding = THREE.sRGBEncoding;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;

    scene = new THREE.Scene();
    scene.background = new THREE.Color(0x160f0a);
    scene.fog = new THREE.FogExp2(0x1c140e, 0.010);
    camera = new THREE.PerspectiveCamera(58, window.innerWidth / window.innerHeight, 0.15, 100);
    raycaster = new THREE.Raycaster(); camOrig = new THREE.Vector3(); camDir = new THREE.Vector3();

    HP1.renderer = renderer; HP1.scene = scene; HP1.camera = camera;

    HP1.buildScene();
    var fallbackHarry = HP1.Assets.buildCharacter2001({ height: 1.45, hair: 0x1e140c, baseHex: '#23262e', shadeHex: '#16181f', trimHex: '#8b1818', eyeColor: 0x166534, glasses: true, wand: true, scar: true, tie: true });
    harryRig = fallbackHarry;
    scene.add(harryRig);

    // Originele 2001 PC Harry (.obj ontspannen A-pose uit skharryMesh.fbx + 4 texturesheets uit skharryMesh.mtl) — kijkt in OBJ naar -X
    if (HP1.loadObj2001) {
      HP1.loadObj2001({
        objUrl: 'assets/models/skharryMesh_posed.obj',
        targetHeight: 1.45,
        faceYawOffset: -Math.PI / 2,
        isPlayer: true,
        materials: {
          'skharryTex0': { map: 'assets/textures/skharryTex0.png', roughness: 0.88, metalness: 0.0, doubleSide: true },
          'skharryTex1': { map: 'assets/textures/skharryTex1.png', roughness: 0.90, metalness: 0.0, doubleSide: true },
          'skharryTex2': { map: 'assets/textures/skharryTex2.png', roughness: 0.35, metalness: 0.25, doubleSide: true, alphaTest: 0.42 },
          'skharryTex3': { map: 'assets/textures/skharryTex3.png', roughness: 0.78, metalness: 0.0, doubleSide: true }
        }
      }, function (realHarry) {
        realHarry.position.copy(harryRig.position);
        realHarry.rotation.copy(harryRig.rotation);
        scene.add(realHarry);
        scene.remove(fallbackHarry);
        harryRig = realHarry;
        if (HP1.reportObjLoaded) HP1.reportObjLoaded('Harry');
      }, function (err) {
        if (window.console && console.warn) console.warn('Harry OBJ fallback actief:', err);
      });
    }
    state.harryShadow = HP1.Assets.createBlobShadow(scene, state.player.x, state.player.y, state.player.z, 0.92, 0.92);

    setupControls();
    setupBitmapStudio();

    window.addEventListener('resize', function () {
      camera.aspect = window.innerWidth / window.innerHeight; camera.updateProjectionMatrix();
      renderer.setSize(window.innerWidth, window.innerHeight);
    });
    requestAnimationFrame(animate);
  }

  function animate(now) {
    requestAnimationFrame(animate);
    var dt = Math.min(Math.max((now - lastT) / 1000, 0.001), 0.05); lastT = now;
    fpsF++;
    if (now - fpsT >= 1000) { curFps = fpsF; fpsF = 0; fpsT = now; }

    var p = state.player, px0 = p.x, pz0 = p.z, pyaw0 = p.yaw;
    p.wasOnGround = p.onGround;
    state.camYaw += (state.targetCamYaw - state.camYaw) * Math.min(1, dt * 9);
    state.camPitch += (state.targetCamPitch - state.camPitch) * Math.min(1, dt * 9);

    if (!state.modalOpen) {
      var inX = state.joy.x + (state.keys['KeyD'] || state.keys['ArrowRight'] ? 1 : 0) - (state.keys['KeyA'] || state.keys['ArrowLeft'] ? 1 : 0);
      var inY = state.joy.y + (state.keys['KeyW'] || state.keys['ArrowUp'] ? 1 : 0) - (state.keys['KeyS'] || state.keys['ArrowDown'] ? 1 : 0);
      var mag = Math.hypot(inX, inY); if (mag > 1) { inX /= mag; inY /= mag; }

      var fwdX = -Math.sin(state.camYaw), fwdZ = -Math.cos(state.camYaw);
      var rightX = -fwdZ, rightZ = fwdX;
      var moveX = fwdX * inY + rightX * inX, moveZ = fwdZ * inY + rightZ * inX;

      if (state.freeFly) {
        p.x += moveX * 9.5 * dt; p.z += moveZ * 9.5 * dt;
        p.y += (state.flyDir + (state.keys['Space'] ? 1 : 0) - (state.keys['ShiftLeft'] ? 1 : 0)) * 9.5 * dt;
      } else {
        var ctrl = p.onGround ? 1.0 : 0.65;
        p.vx += (moveX * 5.2 - p.vx) * Math.min(1, dt * 14 * ctrl);
        p.vz += (moveZ * 5.2 - p.vz) * Math.min(1, dt * 14 * ctrl);
        if (!checkHoriz(p.x + p.vx * dt, p.y, p.z, 0.42)) p.x += p.vx * dt; else p.vx = 0;
        if (!checkHoriz(p.x, p.y, p.z + p.vz * dt, 0.42)) p.z += p.vz * dt; else p.vz = 0;

        if (p.jumpBuf > 0) p.jumpBuf = Math.max(0, p.jumpBuf - dt);
        if (p.jumpBuf > 0 && (p.onGround || p.coyote > 0)) { p.vy = 8.4; p.onGround = false; p.coyote = 0; p.jumpBuf = 0; HP1.Audio2001.playJump(); }

        p.vy -= 22.0 * dt; p.y += p.vy * dt;
        var gy = getGroundY(p.x, p.y, p.z, 0.42);
        if (gy > -900 && p.y <= gy + 0.05 && p.vy <= 0) { p.y = gy; p.vy = 0; p.onGround = true; p.coyote = 0.12; }
        else if (gy > p.y && gy - p.y <= 0.62 && p.vy <= 0) { p.y = gy; p.vy = 0; p.onGround = true; p.coyote = 0.12; }
        else { p.onGround = false; p.coyote = Math.max(0, p.coyote - dt); if (p.y < -5) { p.x = 0; p.y = 0; p.z = 5.5; p.vy = 0; } }

        if (isInStairFootprint(p.x, p.z)) {
          var rY = getStairRampY(p.z);
          if (p.y < rY) { p.y = rY; p.vy = Math.max(0, p.vy); p.onGround = true; p.coyote = 0.12; }
        }
      }
      if (mag > 0.08) p.yaw = angleLerp(p.yaw, Math.atan2(-moveX, -moveZ), dt * 11);
    }

    if (!p.wasOnGround && p.onGround) { p.landSpring = 0.13; p.landVel = 0; HP1.Audio2001.playLand(getSurfaceAt(p.x, p.y, p.z)); }
    var springForce = -140 * p.landSpring - 16 * p.landVel;
    p.landVel += springForce * dt;
    p.landSpring = clamp(p.landSpring + p.landVel * dt, -0.04, 0.15);

    var distM = Math.hypot(p.x - px0, p.z - pz0);
    p.walkPhase += distM * 2.6;
    if (p.onGround && !state.freeFly && distM > 0.002 && (p.walkPhase - p.lastStepPhase) >= Math.PI) {
      p.lastStepPhase = p.walkPhase; HP1.Audio2001.playFootstep(getSurfaceAt(p.x, p.y, p.z));
    }
    p.spdNorm += (Math.min(1, (distM / dt) / 4.5) - p.spdNorm) * Math.min(1, dt * 12);
    p.angVel = (p.yaw - pyaw0) / dt;
    harryRig.position.set(p.x, p.y, p.z); harryRig.rotation.y = p.yaw;
    harryRig.userData.animate(p.walkPhase, distM > 0.0005 ? p.spdNorm : 0, p.angVel, dt, now * 0.001, 0, p.landSpring);

    if (state.harryShadow) {
      var groundY = getGroundY(p.x, p.y + 0.5, p.z, 0.35); if (groundY < -900) groundY = 0.0;
      var hAbove = Math.max(0, p.y - groundY), sScale = Math.max(0.42, 0.92 - hAbove * 0.12);
      state.harryShadow.position.set(p.x, groundY + 0.032, p.z); state.harryShadow.scale.set(sScale, 1, sScale);
    }

    for (var bi = 0; bi < state.beans.length; bi++) {
      var bn = state.beans[bi]; if (bn.collected) continue;
      bn.mesh.rotation.y += dt * 2.4;
      bn.mesh.position.y = bn.baseY + Math.sin(now * 0.004 + bn.phase) * 0.085;
      if (Math.hypot(p.x - bn.x, p.z - bn.z) < 0.95 && Math.abs((p.y + 0.7) - bn.baseY) < 1.35) {
        bn.collected = true; scene.remove(bn.mesh); if (bn.shadow) scene.remove(bn.shadow);
        state.beansCollected++; $('bean-pill').textContent = '🍬 ' + state.beansCollected + '/' + state.totalBeans;
        HP1.Assets.spawnStarBurst(bn.x, bn.mesh.position.y, bn.z, bn.color); HP1.Audio2001.playBeanChime();
      }
    }

    for (var si = state.bursts.length - 1; si >= 0; si--) {
      var br = state.bursts[si]; br.life -= dt;
      var ratio = Math.max(0, br.life / br.maxLife); br.mat.opacity = ratio;
      for (var pi = 0; pi < br.parts.length; pi++) {
        var pt = br.parts[pi];
        pt.mesh.position.x += pt.vx * dt; pt.mesh.position.y += pt.vy * dt; pt.mesh.position.z += pt.vz * dt;
        pt.vy -= 4.2 * dt; pt.mesh.rotation.y += dt * 7; pt.mesh.scale.setScalar(Math.max(0.01, ratio));
      }
      if (br.life <= 0) { for (var pk = 0; pk < br.parts.length; pk++) scene.remove(br.parts[pk].mesh); br.mat.dispose(); state.bursts.splice(si, 1); }
    }

    if (state.ghCandles) {
      var tSecC = now * 0.0022;
      for (var ci = 0; ci < state.ghCandles.meta.length; ci++) {
        var cm = state.ghCandles.meta[ci], bob = Math.sin(tSecC + cm.ph) * 0.14;
        tmpObj.position.set(cm.x, cm.y + bob, cm.z); tmpObj.scale.set(1, 1, 1); tmpObj.updateMatrix(); state.ghCandles.instWax.setMatrixAt(ci, tmpObj.matrix);
        var flick = 0.85 + Math.sin(tSecC * 6.5 + cm.ph * 2.1) * 0.25;
        tmpObj.position.set(cm.x, cm.y + bob + 0.24, cm.z); tmpObj.scale.set(flick, flick * 1.15, flick); tmpObj.updateMatrix(); state.ghCandles.instFlame.setMatrixAt(ci, tmpObj.matrix);
      }
      state.ghCandles.instWax.instanceMatrix.needsUpdate = true; state.ghCandles.instFlame.instanceMatrix.needsUpdate = true;
    }

    var tSec = now * 0.001;
    state.npcs.forEach(function (npc) {
      var a = Math.atan2(-(p.x - npc.position.x), -(p.z - npc.position.z));
      var rel = clamp(Math.atan2(Math.sin(a - npc.rotation.y), Math.cos(a - npc.rotation.y)), -0.55, 0.55);
      npc.userData.animate(0, 0, 0, dt, tSec, rel, 0);
    });

    var idealDist = 4.2;
    camOrig.set(p.x, p.y + 1.35, p.z);
    camDir.set(Math.sin(state.camYaw) * Math.cos(state.camPitch), Math.sin(state.camPitch) + 0.12, Math.cos(state.camYaw) * Math.cos(state.camPitch)).normalize();
    var targetDist = idealDist;
    if (!state.freeFly && state.camObstacles.length) {
      raycaster.set(camOrig, camDir); raycaster.far = idealDist + 0.25;
      var hits = raycaster.intersectObjects(state.camObstacles, false);
      if (hits.length > 0) targetDist = Math.max(1.25, hits[0].distance - 0.35);
    }
    state.curCamDist += (targetDist - state.curCamDist) * Math.min(1, dt * 14);
    camera.position.copy(camOrig).addScaledVector(camDir, state.curCamDist);
    camera.lookAt(p.x, p.y + 1.25, p.z);

    for (var f = 0; f < state.flames.length; f++) {
      var fm = state.flames[f], tf = now * 0.012 + f * 2.1;
      fm.tongues.forEach(function (tg, ti) { tg.scale.y = 0.85 + Math.sin(tf + ti * 1.4) * 0.24; });
      if (fm.light) fm.light.intensity = 1.15 + Math.sin(tf * 1.2) * 0.12;
    }

    renderer.render(scene, camera);
    var dc = (renderer.info && renderer.info.render) ? renderer.info.render.calls : 0;
    $('perf-pill').textContent = curFps + ' FPS • DC: ' + dc + ' • Stap 1I';
  }

  window.onload = init;
})();
