'use strict';
// HD-2D renderer: a perspective camera over a textured ground, pixel sprites standing
// on it as billboards, point lights, distance haze and additive glows. Units: 1 = one tile.
const R = (() => {
  const cv = document.getElementById('gl');
  const gl = cv.getContext('webgl', { antialias: false, alpha: true });
  if (!gl) { document.body.innerHTML = '<p style="padding:20px">เบราว์เซอร์นี้ไม่รองรับ WebGL</p>'; throw new Error('no webgl'); }
  const vs = `attribute vec3 p; attribute vec2 t; attribute vec4 c;
    uniform mat4 m; varying vec2 vt; varying vec4 vc; varying vec3 vp;
    void main(){ vt=t; vc=c; vp=p; gl_Position=m*vec4(p,1.); }`;
  const fs = `precision mediump float; varying vec2 vt; varying vec4 vc; varying vec3 vp;
    uniform sampler2D s; uniform vec3 amb; uniform vec3 haze; uniform vec2 eyeZ;
    uniform vec4 lp[12]; uniform vec3 lc[12]; uniform float mode;
    void main(){
      vec4 x=texture2D(s,vt)*vc;
      if(mode>0.5){ gl_FragColor=vec4(x.rgb*x.a,x.a); return; }
      if(x.a<0.35) discard;
      vec3 l=amb;
      for(int i=0;i<12;i++){ float d=distance(vp,lp[i].xyz); float a=max(0.,1.-d/max(lp[i].w,.001)); l+=lc[i]*a*a; }
      vec3 col=x.rgb*l;
      float f=clamp((eyeZ.x-vp.z-eyeZ.y)*.05,0.,.6);
      gl_FragColor=vec4(mix(col,haze,f),x.a);
    }`;
  const sh = (type, src) => { const s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s)); return s; };
  const pr = gl.createProgram();
  gl.attachShader(pr, sh(gl.VERTEX_SHADER, vs)); gl.attachShader(pr, sh(gl.FRAGMENT_SHADER, fs));
  gl.linkProgram(pr); gl.useProgram(pr);
  const U = n => gl.getUniformLocation(pr, n);
  const um = U('m'), uamb = U('amb'), uhaze = U('haze'), ueye = U('eyeZ'), ulp = U('lp'), ulc = U('lc'), umode = U('mode');
  const buf = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  [['p', 3, 0], ['t', 2, 12], ['c', 4, 20]].forEach(([n, size, off]) => {
    const a = gl.getAttribLocation(pr, n); gl.enableVertexAttribArray(a);
    gl.vertexAttribPointer(a, size, gl.FLOAT, false, 36, off);
  });

  function texture(src, smooth) {
    const tex = { id: gl.createTexture(), w: src.width, h: src.height };
    update(tex, src);
    for (const [k, v] of [[gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
      [gl.TEXTURE_MIN_FILTER, smooth ? gl.LINEAR : gl.NEAREST], [gl.TEXTURE_MAG_FILTER, smooth ? gl.LINEAR : gl.NEAREST]]) gl.texParameteri(gl.TEXTURE_2D, k, v);
    return tex;
  }
  function update(tex, src) { gl.bindTexture(gl.TEXTURE_2D, tex.id); gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src); }

  const dot = document.createElement('canvas'); dot.width = dot.height = 32;
  { const g = dot.getContext('2d'); const gr = g.createRadialGradient(16, 16, 0, 16, 16, 16);
    gr.addColorStop(0, '#fff'); gr.addColorStop(1, 'rgba(255,255,255,0)'); g.fillStyle = gr; g.fillRect(0, 0, 32, 32); }
  const glowTex = texture(dot, true);
  const white = document.createElement('canvas'); white.width = white.height = 2;
  { const g = white.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, 2, 2); }
  const whiteTex = texture(white);

  let mat = null, ghosts = [], batches = [], cur = null, glows = [];
  const eye = [0, 0, 0];
  let fovY = 0.62, W = 1, H = 1;

  function resize() {
    const d = Math.min(2, window.devicePixelRatio || 1);
    cv.width = innerWidth * d; cv.height = innerHeight * d; W = cv.width; H = cv.height;
  }
  addEventListener('resize', resize); resize();

  // camera looks at (x, 0, z) from above and behind
  function camera(x, z, k = 1) {
    const aspect = W / H;
    const dist = (aspect < 1 ? 23 : 22) * k, pitch = 0.82;
    eye[0] = x; eye[1] = Math.sin(pitch) * dist; eye[2] = z + Math.cos(pitch) * dist;
    const f = 1 / Math.tan(fovY / 2 * (aspect < 1 ? 1.25 : 1)), n = 0.5, fr = 200;
    const c = Math.cos(pitch), s = Math.sin(pitch);
    // view = rotateX(pitch) * translate(-eye), column-major
    const v = [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0,
      -eye[0], -(c * eye[1] - s * eye[2]), -(s * eye[1] + c * eye[2]), 1];
    const pj = [f / aspect, 0, 0, 0, 0, f, 0, 0, 0, 0, (fr + n) / (n - fr), -1, 0, 0, 2 * fr * n / (n - fr), 0];
    mat = new Float32Array(16);
    for (let col = 0; col < 4; col++) for (let row = 0; row < 4; row++) {
      let t = 0; for (let k = 0; k < 4; k++) t += pj[k * 4 + row] * v[col * 4 + k];
      mat[col * 4 + row] = t;
    }
  }
  function project(x, y, z) {
    const m = mat, w = m[3] * x + m[7] * y + m[11] * z + m[15];
    return [((m[0] * x + m[4] * y + m[8] * z + m[12]) / w * 0.5 + 0.5) * innerWidth,
      (0.5 - (m[1] * x + m[5] * y + m[9] * z + m[13]) / w * 0.5) * innerHeight];
  }

  function push(list, tex, verts) {
    let b = list[list.length - 1];
    if (!b || b.tex !== tex) { b = { tex, v: [] }; list.push(b); }
    for (const x of verts) b.v.push(x);
  }
  function quad(list, tex, p, uv, col) {
    const [a, b, c, d] = p, [u0, v0, u1, v1] = uv, [r, g, bl, al] = col;
    push(list, tex, [...a, u0, v0, r, g, bl, al, ...b, u1, v0, r, g, bl, al, ...c, u1, v1, r, g, bl, al,
      ...a, u0, v0, r, g, bl, al, ...c, u1, v1, r, g, bl, al, ...d, u0, v1, r, g, bl, al]);
  }
  const WHITE = [1, 1, 1, 1];
  // flat on the ground
  function floor(tex, x, z, w, d, uv = [0, 0, 1, 1], col = WHITE, y = 0) {
    quad(batches, tex, [[x, y, z], [x + w, y, z], [x + w, y, z + d], [x, y, z + d]], uv, col);
  }
  // upright sprite; (x, z) is where its anchor touches the ground, sizes in tiles
  function sprite(tex, x, z, w, h, o = {}) {
    const ax = o.ax ?? 0.5, ay = o.ay ?? 1;
    const uv = o.uv || [0, 0, 1, 1];
    const L = x - w * ax, T = h * ay, B = -h * (1 - ay), lift = o.lift || 0;
    // lean back a little so the art is not squashed by the camera pitch
    const zt = z - T * 0.3, zb = z - B * 0.3;
    const sw = o.sway || 0;   // only the top edge moves, so the foot stays planted
    quad(o.ghost ? ghosts : o.list || batches, tex, [[L + sw, T + lift, zt], [L + w + sw, T + lift, zt], [L + w, B + lift, zb], [L, B + lift, zb]], uv, o.col || WHITE);
  }
  function glow(x, y, z, size, rgb, a = 1) {
    quad(glows, glowTex, [[x - size / 2, y + size / 2, z], [x + size / 2, y + size / 2, z],
      [x + size / 2, y - size / 2, z], [x - size / 2, y - size / 2, z]], [0, 0, 1, 1], [rgb[0], rgb[1], rgb[2], a]);
  }

  function begin() { batches = []; glows = []; ghosts = []; }
  function end(env) {
    gl.viewport(0, 0, W, H);
    gl.clearColor(0, 0, 0, 0);   // the sky behind the canvas shows through
    gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    gl.uniformMatrix4fv(um, false, mat);
    gl.uniform3fv(uamb, env.amb); gl.uniform3fv(uhaze, env.sky); gl.uniform2f(ueye, eye[2], 19);
    const lp = new Float32Array(48), lc = new Float32Array(36);
    env.lights.slice(0, 12).forEach((l, i) => { lp.set([l.x, l.y, l.z, l.r], i * 4); lc.set(l.c, i * 3); });
    gl.uniform4fv(ulp, lp); gl.uniform3fv(ulc, lc);
    gl.enable(gl.DEPTH_TEST); gl.depthFunc(gl.LEQUAL);
    const draw = list => { for (const b of list) {
      gl.bindTexture(gl.TEXTURE_2D, b.tex.id);
      gl.bufferData(gl.ARRAY_BUFFER, new Float32Array(b.v), gl.STREAM_DRAW);
      gl.drawArrays(gl.TRIANGLES, 0, b.v.length / 9);
    } };
    gl.disable(gl.BLEND); gl.depthMask(true); gl.uniform1f(umode, 0); draw(batches);
    // ghosts show only where something stands in front of them
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA); gl.depthMask(false); gl.depthFunc(gl.GREATER); gl.uniform1f(umode, 1); draw(ghosts); gl.depthFunc(gl.LEQUAL);
    gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE); gl.depthMask(false); gl.uniform1f(umode, 1); draw(glows);
    gl.depthMask(true);
  }
  // any four corners, clockwise from the top left
  const wall = (tex, p, uv, col = WHITE) => quad(batches, tex, p, uv, col);
  // a square turned by `a` around a point cy above the ground, in the same leaning plane as a sprite
  // standing at z. sx < 1 narrows it, for a wheel seen from the side
  function spin(tex, x, z, cy, size, a, sx = 1, o = {}) {
    const c = Math.cos(a), s = Math.sin(a), h = size / 2;
    const p = [[-h, h], [h, h], [h, -h], [-h, -h]].map(([u, v]) => {
      const y = cy + u * s + v * c;
      return [x + sx * (u * c - v * s), y, z - y * 0.3];
    });
    quad(o.ghost ? ghosts : o.list || batches, tex, p, [0, 0, 1, 1], o.col || WHITE);
  }
  return { texture, update, camera, project, begin, end, floor, wall, sprite, spin, glow, white: whiteTex,
    eye, resize };
})();
