(function () {
  var HP1 = window.HP1 = window.HP1 || {};
  function $(id) { return document.getElementById(id); }

  /* =========================================================================
     ORCHESTRAL WEB AUDIO (JEREMY SOULE 2001-INSPIRED)
     - Procedural 1.8s Castle Hall ConvolverNode Reverb
     - 4-layer E-major / C#-minor composition (Emaj7 – C#m7 – Amaj7 – Badd9)
     - Warm detuned string pad, celesta/harp arpeggios, flute w/ 4.5Hz vibrato
     - Surface-aware footsteps (stone, wood, carpet), jump/land & Smekkie chime
     ========================================================================= */
  var Audio2001 = {
    ctx: null, reverb: null, master: null, enabled: false, ambTimer: null, stepIdx: 0,
    ensure: function () {
      try {
        if (!this.ctx) {
          var AC = window.AudioContext || window.webkitAudioContext;
          if (!AC) return;
          this.ctx = new AC();
          this.master = this.ctx.createGain();
          this.master.gain.value = 0.85;
          this.master.connect(this.ctx.destination);

          // Procedural 1.8s warm stone castle hall impulse response
          var sr = this.ctx.sampleRate, len = Math.floor(sr * 1.8);
          var ir = this.ctx.createBuffer(2, len, sr);
          for (var ch = 0; ch < 2; ch++) {
            var d = ir.getChannelData(ch);
            for (var i = 0; i < len; i++) {
              var decay = Math.pow(1 - i / len, 2.6);
              d[i] = (Math.random() * 2 - 1) * decay * 0.32;
            }
          }
          this.reverb = this.ctx.createConvolver();
          this.reverb.buffer = ir;
          var wet = this.ctx.createGain();
          wet.gain.value = 0.42;
          this.reverb.connect(wet);
          wet.connect(this.master);
        }
        if (this.ctx && this.ctx.state === 'suspended') this.ctx.resume().catch(function () {});
      } catch (e) {}
    },
    setEnabled: function (on) {
      this.enabled = !!on;
      var btn = $('btn-audio');
      if (btn) {
        btn.textContent = this.enabled ? 'Geluid: Aan' : 'Geluid: Uit';
        btn.classList.toggle('on', this.enabled);
      }
      if (this.enabled) { this.ensure(); this.startAmbient(); }
      else { this.stopAmbient(); }
    },
    unlockOnGesture: function () { if (this.enabled) this.ensure(); },
    playNoise: function (dur, filterType, freq, q, gainVal) {
      if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
      try {
        var sr = this.ctx.sampleRate, len = Math.max(1, Math.floor(sr * dur));
        var buf = this.ctx.createBuffer(1, len, sr), d = buf.getChannelData(0);
        for (var i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
        var src = this.ctx.createBufferSource(); src.buffer = buf;
        var flt = this.ctx.createBiquadFilter(); flt.type = filterType; flt.frequency.value = freq; flt.Q.value = q;
        var g = this.ctx.createGain(), t0 = this.ctx.currentTime;
        g.gain.setValueAtTime(gainVal, t0); g.gain.exponentialRampToValueAtTime(0.001, t0 + dur);
        src.connect(flt); flt.connect(g); g.connect(this.master); src.start(t0);
      } catch (e) {}
    },
    playTone: function (type, f1, f2, dur, gainVal, delay, toReverb) {
      if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
      try {
        var t0 = this.ctx.currentTime + (delay || 0);
        var osc = this.ctx.createOscillator(), g = this.ctx.createGain();
        osc.type = type; osc.frequency.setValueAtTime(f1, t0);
        if (f2 && f2 !== f1) osc.frequency.exponentialRampToValueAtTime(f2, t0 + dur);
        g.gain.setValueAtTime(0.0005, t0);
        g.gain.linearRampToValueAtTime(gainVal, t0 + Math.min(0.03, dur * 0.2));
        g.gain.exponentialRampToValueAtTime(0.0006, t0 + dur);
        osc.connect(g); g.connect(this.master);
        if (toReverb && this.reverb) g.connect(this.reverb);
        osc.start(t0); osc.stop(t0 + dur + 0.04);
      } catch (e) {}
    },
    playStringPad: function (freqs, dur, gainVal) {
      if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
      try {
        var t0 = this.ctx.currentTime;
        var flt = this.ctx.createBiquadFilter(); flt.type = 'lowpass'; flt.frequency.value = 950;
        var g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0005, t0);
        g.gain.linearRampToValueAtTime(gainVal, t0 + 0.65);
        g.gain.setValueAtTime(gainVal * 0.9, t0 + dur - 0.65);
        g.gain.exponentialRampToValueAtTime(0.0005, t0 + dur);
        flt.connect(g); g.connect(this.master);
        if (this.reverb) g.connect(this.reverb);
        freqs.forEach(function (f) {
          [-4, 4].forEach(function (det) {
            var o = Audio2001.ctx.createOscillator();
            o.type = 'sawtooth'; o.frequency.value = f; o.detune.value = det;
            o.connect(flt); o.start(t0); o.stop(t0 + dur + 0.05);
          });
        });
      } catch (e) {}
    },
    playFlute: function (freq, dur, gainVal) {
      if (!this.enabled || !this.ctx || this.ctx.state !== 'running') return;
      try {
        var t0 = this.ctx.currentTime;
        var osc = this.ctx.createOscillator(); osc.type = 'sine'; osc.frequency.setValueAtTime(freq, t0);
        var vib = this.ctx.createOscillator(), vibG = this.ctx.createGain();
        vib.frequency.value = 4.5; vibG.gain.value = freq * 0.009;
        vib.connect(vibG); vibG.connect(osc.frequency);
        var g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0005, t0);
        g.gain.linearRampToValueAtTime(gainVal, t0 + 0.14);
        g.gain.exponentialRampToValueAtTime(0.0006, t0 + dur);
        osc.connect(g); g.connect(this.master);
        if (this.reverb) g.connect(this.reverb);
        osc.start(t0); vib.start(t0);
        osc.stop(t0 + dur + 0.04); vib.stop(t0 + dur + 0.04);
      } catch (e) {}
    },
    playFootstep: function (surface) {
      if (!this.enabled) return;
      var j = 0.92 + Math.random() * 0.16;
      if (surface === 'wood') { this.playNoise(0.055, 'bandpass', 580 * j, 2.8, 0.11); this.playTone('triangle', 155 * j, 72, 0.055, 0.075, 0, false); }
      else if (surface === 'carpet') { this.playNoise(0.068, 'lowpass', 320 * j, 0.9, 0.065); this.playTone('sine', 95 * j, 52, 0.045, 0.038, 0, false); }
      else { this.playNoise(0.042, 'bandpass', 1420 * j, 2.4, 0.095); this.playTone('sine', 190 * j, 92, 0.032, 0.042, 0, false); }
    },
    playJump: function () { this.playTone('sine', 210, 355, 0.09, 0.06, 0, false); },
    playLand: function (surface) {
      if (surface === 'carpet') this.playNoise(0.08, 'lowpass', 260, 0.9, 0.08);
      else if (surface === 'wood') { this.playNoise(0.07, 'bandpass', 480, 2.2, 0.12); this.playTone('triangle', 130, 58, 0.08, 0.08, 0, false); }
      else { this.playNoise(0.06, 'bandpass', 1100, 1.8, 0.11); this.playTone('sine', 145, 65, 0.06, 0.065, 0, false); }
    },
    playBeanChime: function () {
      this.playTone('triangle', 987.77, 987.77, 0.14, 0.10, 0.00, true);
      this.playTone('triangle', 1318.5, 1318.5, 0.18, 0.10, 0.055, true);
      this.playTone('sine', 1975.5, 1975.5, 0.28, 0.08, 0.11, true);
    },
    startAmbient: function () {
      if (this.ambTimer) return;
      // 4 chords in E-major / C#-minor: Emaj7, C#m7, Amaj7, Badd9 (6 eighth-note steps per bar)
      var chords = [
        { pad: [164.81, 207.65, 246.94, 311.13], arp: [329.63, 415.30, 493.88, 622.25, 493.88, 415.30], flute: [659.25, 0, 739.99, 622.25, 0, 493.88] },
        { pad: [138.59, 164.81, 207.65, 246.94], arp: [277.18, 329.63, 415.30, 493.88, 415.30, 329.63], flute: [554.37, 0, 622.25, 493.88, 0, 415.30] },
        { pad: [110.00, 164.81, 207.65, 277.18], arp: [220.00, 277.18, 329.63, 415.30, 329.63, 277.18], flute: [440.00, 0, 493.88, 554.37, 0, 415.30] },
        { pad: [123.47, 185.00, 246.94, 277.18], arp: [246.94, 311.13, 369.99, 493.88, 369.99, 311.13], flute: [493.88, 0, 622.25, 554.37, 493.88, 0] }
      ];
      var self = this;
      this.ambTimer = setInterval(function () {
        if (!self.enabled || !self.ctx || self.ctx.state !== 'running') return;
        var bar = Math.floor(self.stepIdx / 6) % chords.length;
        var beat = self.stepIdx % 6;
        var ch = chords[bar];
        if (beat === 0) self.playStringPad(ch.pad, 2.65, 0.014);
        // Sparkling celesta / harp arpeggio
        self.playTone('triangle', ch.arp[beat], ch.arp[beat], 0.72, 0.022, 0, true);
        // Singing flute melody with 4.5 Hz vibrato
        if (ch.flute[beat] > 0) self.playFlute(ch.flute[beat], 0.95, 0.024);
        self.stepIdx++;
      }, 420);
    },
    stopAmbient: function () { if (this.ambTimer) { clearInterval(this.ambTimer); this.ambTimer = null; } }
  };

  HP1.Audio2001 = Audio2001;
})();
