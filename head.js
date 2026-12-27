// Synthetic head scan: 128 x 128 x 128 points, made from simple shapes.
export const N = 128;
export const S = { slice: 90, yaw: 0.5, zoom: 1 };
const base = new Uint8Array(N * N * N);

const blob = (x, y, z, cx, cy, cz, rx, ry, rz) =>
  ((x - cx) / rx) ** 2 + ((y - cy) / ry) ** 2 + ((z - cz) / rz) ** 2;

for (let k = 0, i = 0; k < N; k++)
  for (let j = 0; j < N; j++)
    for (let h = 0; h < N; h++, i++) {
      const x = h / (N - 1) - 0.5, y = j / (N - 1) - 0.5, z = k / (N - 1) - 0.5;
      const skin = blob(x, y, z, 0, 0.02, 0.06, 0.33, 0.41, 0.40);
      const face = Math.min(blob(x, y, z, 0, -0.12, -0.20, 0.22, 0.25, 0.24),
                            blob(x, y, z, 0, -0.39, -0.08, 0.045, 0.07, 0.09));
      const neck = z < -0.15 ? (x / 0.17) ** 2 + ((y - 0.08) / 0.19) ** 2 : 9;
      const ears = blob(Math.abs(x), y, z, 0.33, 0.05, -0.03, 0.035, 0.06, 0.09);
      let v = 0;
      if (Math.min(skin, face, neck, ears) < 1) v = 78;                       // skin
      if (blob(x, y, z, 0, 0.02, 0.06, 0.30, 0.38, 0.37) < 1) v = 225;        // skull
      const brain = blob(x, y, z, 0, 0.02, 0.07, 0.27, 0.35, 0.335);
      if (brain < 1) {
        const fold = Math.sin(38 * x + 5 * Math.sin(17 * y + 9 * z))
                   * Math.sin(34 * y + 4 * Math.sin(21 * z))
                   * Math.sin(30 * z + 3 * Math.sin(19 * x));
        v = brain > 0.74 ? 112 + 60 * fold : 150 + 14 * fold;
        if (Math.abs(x) < 0.006 && z > 0.02) v = 60;                          // middle line
        if (blob(Math.abs(x), y, z, 0.055, 0, 0.09, 0.035, 0.15, 0.06) < 1) v = 38;
      }
      base[i] = v;
    }

for (const d of [1, N, N * N]) {                                              // soften edges
  const src = new Uint8Array(base);
  for (let i = d; i < base.length - d; i++)
    base[i] = (src[i - d] + 2 * src[i] + src[i + d]) >> 2;
}
const volume = new Uint8Array(base);

let gl, U, ctx2, small, sctx, img, dirty = true;

export function setSlice(v) {
  S.slice = Math.min(N - 1, Math.max(0, v));
  dirty = true;
}
export const redraw = () => { dirty = true; };

// Put a bright spot in the brain (null removes it)
export function setSpot(p) {
  volume.set(base);
  if (p)
    for (let k = p.z - 10; k <= p.z + 10; k++)
      for (let j = p.y - 10; j <= p.y + 10; j++)
        for (let h = p.x - 10; h <= p.x + 10; h++) {
          const d = Math.hypot(h - p.x, j - p.y, k - p.z);
          if (d < 9.5) volume[(k * N + j) * N + h] = d > 8 ? 215 : 248;
        }
  upload();
  dirty = true;
}

function upload() {
  gl.texSubImage3D(gl.TEXTURE_3D, 0, 0, 0, 0, N, N, N, gl.RED, gl.UNSIGNED_BYTE, volume);
}

const VERTEX = `#version 300 es
out vec2 uv;
void main() {
  vec2 p = vec2((gl_VertexID << 1) & 2, gl_VertexID & 2);
  uv = p * 2. - 1.;
  gl_Position = vec4(uv, 0, 1);
}`;

// Sends one ray per pixel through the scan. Everything above "cut" is removed.
const FRAGMENT = `#version 300 es
precision highp float;
precision highp sampler3D;
in vec2 uv;
out vec4 o;
uniform sampler3D vol;
uniform float cut, yaw, zoom, aspect;
float V(vec3 p) { return texture(vol, p + .5).r; }
void main() {
  float sy = sin(yaw), cy = cos(yaw), sp = sin(.62), cp = cos(.62);
  vec3 f = vec3(cp*sy, cp*cy, -sp), r = vec3(cy, -sy, 0.), u = vec3(sy*sp, cy*sp, cp);
  vec2 q = uv * .62 / zoom;
  q.x *= aspect;
  vec3 ro = r*q.x + u*q.y - f*2.;
  vec3 a = (vec3(-.5) - ro) / f, b = (vec3(.5, .5, cut) - ro) / f;
  vec3 lo = min(a, b), hi = max(a, b);
  float t = max(lo.x, max(lo.y, lo.z)), e = min(hi.x, min(hi.y, hi.z));
  o = vec4(.027, .043, .047, 1.);
  if (t >= e) return;
  vec3 p = ro + f*(t + .002);
  if (abs(p.z - cut) < .005) {
    float v = V(vec3(p.xy, cut - .004));
    if (v > .1) { o = vec4(vec3(v), 1.); return; }
  }
  float dt = .007;
  for (int i = 0; i < 230; i++) {
    t += dt;
    if (t > e) return;
    p = ro + f*t;
    if (V(p) > .15) {
      float h = .018;
      vec3 g = vec3(V(p+vec3(h,0,0)) - V(p-vec3(h,0,0)),
                    V(p+vec3(0,h,0)) - V(p-vec3(0,h,0)),
                    V(p+vec3(0,0,h)) - V(p-vec3(0,0,h)));
      vec3 n = -normalize(g + 1e-5);
      float l = .28 + .72 * max(0., dot(n, normalize(-f + .5*u - .35*r)));
      o = vec4(vec3(.50, .62, .63) * l, 1.);
      return;
    }
  }
}`;

export function start(canvas3D, canvas2D) {
  gl = canvas3D.getContext("webgl2");
  if (!gl) throw Error("This browser has no WebGL2");
  const prog = gl.createProgram();
  for (const [type, code] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const s = gl.createShader(type);
    gl.shaderSource(s, code);
    gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw Error(gl.getShaderInfoLog(s));
    gl.attachShader(prog, s);
  }
  gl.linkProgram(prog);
  gl.useProgram(prog);
  U = {};
  for (const name of ["cut", "yaw", "zoom", "aspect"]) U[name] = gl.getUniformLocation(prog, name);

  gl.bindTexture(gl.TEXTURE_3D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texStorage3D(gl.TEXTURE_3D, 1, gl.R8, N, N, N);
  gl.texParameteri(gl.TEXTURE_3D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  for (const wrap of [gl.TEXTURE_WRAP_S, gl.TEXTURE_WRAP_T, gl.TEXTURE_WRAP_R])
    gl.texParameteri(gl.TEXTURE_3D, wrap, gl.CLAMP_TO_EDGE);
  upload();

  ctx2 = canvas2D.getContext("2d");
  small = new OffscreenCanvas(N, N);
  sctx = small.getContext("2d");
  img = sctx.createImageData(N, N);
}

export function draw() {
  if (!dirty) return;
  dirty = false;

  // 3D view
  const c = gl.canvas, scale = Math.min(1, 900 / Math.max(c.clientWidth, c.clientHeight));
  const w = Math.round(c.clientWidth * scale), h = Math.round(c.clientHeight * scale);
  if (c.width !== w || c.height !== h) { c.width = w; c.height = h; }
  gl.viewport(0, 0, w, h);
  gl.uniform1f(U.cut, S.slice / (N - 1) - 0.5);
  gl.uniform1f(U.yaw, S.yaw);
  gl.uniform1f(U.zoom, S.zoom);
  gl.uniform1f(U.aspect, w / h);
  gl.drawArrays(gl.TRIANGLES, 0, 3);

  // 2D slice
  const first = Math.round(S.slice) * N * N;
  for (let i = 0; i < N * N; i++) {
    img.data[4 * i] = img.data[4 * i + 1] = img.data[4 * i + 2] = volume[first + i];
    img.data[4 * i + 3] = 255;
  }
  sctx.putImageData(img, 0, 0);
  const z = 512 * S.zoom;
  ctx2.fillStyle = "#000";
  ctx2.fillRect(0, 0, 512, 512);
  ctx2.drawImage(small, 256 - z / 2, 256 - z / 2, z, z);
}
