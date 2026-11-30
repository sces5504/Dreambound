// WebGL 後製：把三張低解析度畫布合成到螢幕。
//   scene    — 一般像素畫面（地面、角色、特效顏色）
//   light    — 光照圖（0.5 = 原色，1 = 兩倍亮；暗處接近 0）
//   emissive — 自發光（法術、火光、刀光），另外拿去做 bloom
// 效果：光照相乘、bloom、色調分級、暗角、色差（受擊時）、衝擊波扭曲、白閃、膠片顆粒。
// 純顯示層：不影響模擬。

const VERT = `
attribute vec2 p;
varying vec2 uv;
void main() { uv = p * 0.5 + 0.5; gl_Position = vec4(p, 0.0, 1.0); }`;

const COMPOSITE = `
precision mediump float;
varying vec2 uv;
uniform sampler2D scene, light, emissive;
void main() {
  vec3 s = texture2D(scene, uv).rgb;
  vec3 raw = texture2D(light, uv).rgb;
  // 柔性上限：0.5 → 1 倍（原色），疊很多光也不會爆白
  vec3 l = raw * 2.0 * 1.6 / (1.0 + 1.2 * raw);
  vec3 e = texture2D(emissive, uv).rgb;
  gl_FragColor = vec4(s * l + e, 1.0);
}`;

// 取亮部（給 bloom）
const BRIGHT = `
precision mediump float;
varying vec2 uv;
uniform sampler2D src, emissive;
uniform float threshold;
void main() {
  vec3 c = texture2D(src, uv).rgb;
  vec3 e = texture2D(emissive, uv).rgb;
  float lum = dot(c, vec3(0.299, 0.587, 0.114));
  gl_FragColor = vec4(c * smoothstep(threshold, threshold + 0.35, lum) * 0.45 + e * 0.75, 1.0);
}`;

const BLUR = `
precision mediump float;
varying vec2 uv;
uniform sampler2D src;
uniform vec2 dir;
void main() {
  vec3 c = texture2D(src, uv).rgb * 0.2270270270;
  c += texture2D(src, uv + dir * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(src, uv - dir * 1.3846153846).rgb * 0.3162162162;
  c += texture2D(src, uv + dir * 3.2307692308).rgb * 0.0702702703;
  c += texture2D(src, uv - dir * 3.2307692308).rgb * 0.0702702703;
  gl_FragColor = vec4(c, 1.0);
}`;

const FINAL = `
precision mediump float;
varying vec2 uv;
uniform sampler2D image, bloomA, bloomB, overlay;
uniform vec2 lowRes;
uniform float time, aberration, flash, bloomStrength, zoom, desat;
uniform vec3 flashColor;
uniform vec4 wave; // xy 中心(uv)，z 半徑，w 強度
float hash(vec2 p) { return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
void main() {
  vec2 c = uv - 0.5;
  vec2 q = 0.5 + c / zoom;
  // 衝擊波扭曲
  if (wave.w > 0.0) {
    vec2 d = q - wave.xy;
    d.x *= lowRes.x / lowRes.y;
    float r = length(d);
    float ring = smoothstep(0.06, 0.0, abs(r - wave.z));
    q -= normalize(d + 1e-5) * ring * wave.w * 0.02 * vec2(lowRes.y / lowRes.x, 1.0);
  }
  // 像素對齊取樣（保持像素銳利）
  vec2 px = (floor(q * lowRes) + 0.5) / lowRes;
  vec3 col;
  if (aberration > 0.001) {
    vec2 off = c * aberration * 0.012;
    col.r = texture2D(image, (floor((q + off) * lowRes) + 0.5) / lowRes).r;
    col.g = texture2D(image, px).g;
    col.b = texture2D(image, (floor((q - off) * lowRes) + 0.5) / lowRes).b;
  } else {
    col = texture2D(image, px).rgb;
  }
  vec3 bloom = texture2D(bloomA, q).rgb * 0.65 + texture2D(bloomB, q).rgb * 0.8;
  col += bloom * bloomStrength;
  // 色調：暗部偏青藍、亮部偏暖金（暮色森林）
  float lum = dot(col, vec3(0.299, 0.587, 0.114));
  vec3 shadowTint = vec3(0.86, 0.98, 1.08);
  vec3 highTint = vec3(1.08, 1.0, 0.86);
  col *= mix(shadowTint, highTint, smoothstep(0.15, 0.8, lum));
  col = mix(col, vec3(lum), desat);
  // 柔和色調映射（避免爆白）
  col = col / (1.0 + col * 0.18) * 1.12;
  // 暗角
  float v = smoothstep(0.95, 0.25, length(c * vec2(1.0, 0.85)));
  col *= mix(0.55, 1.0, v);
  // 白閃
  col = mix(col, flashColor, flash);
  // 顆粒
  col += (hash(uv * lowRes + time) - 0.5) * 0.025;
  // 不受光照的覆蓋層（傷害數字、標記）
  vec4 o = texture2D(overlay, (floor(uv * lowRes) + 0.5) / lowRes);
  col = mix(col, o.rgb, o.a);
  gl_FragColor = vec4(col, 1.0);
}`;

function compile(gl, type, src) {
  const s = gl.createShader(type);
  gl.shaderSource(s, src);
  gl.compileShader(s);
  if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
  return s;
}

function program(gl, frag) {
  const p = gl.createProgram();
  gl.attachShader(p, compile(gl, gl.VERTEX_SHADER, VERT));
  gl.attachShader(p, compile(gl, gl.FRAGMENT_SHADER, frag));
  gl.bindAttribLocation(p, 0, "p");
  gl.linkProgram(p);
  if (!gl.getProgramParameter(p, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(p));
  const uniforms = {};
  const n = gl.getProgramParameter(p, gl.ACTIVE_UNIFORMS);
  for (let i = 0; i < n; i++) {
    const info = gl.getActiveUniform(p, i);
    uniforms[info.name] = gl.getUniformLocation(p, info.name);
  }
  return { p, u: uniforms };
}

function texture(gl, filter) {
  const t = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, t);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
  return t;
}

function target(gl, w, h, filter) {
  const tex = texture(gl, filter);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, w, h, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
  const fb = gl.createFramebuffer();
  gl.bindFramebuffer(gl.FRAMEBUFFER, fb);
  gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, tex, 0);
  return { tex, fb, w, h };
}

export function createPost(canvas) {
  const gl = canvas.getContext("webgl", { antialias: false, premultipliedAlpha: false, preserveDrawingBuffer: true });
  if (!gl) throw new Error("需要 WebGL");
  const buf = gl.createBuffer();
  gl.bindBuffer(gl.ARRAY_BUFFER, buf);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 1, -1, -1, 1, 1, 1]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
  gl.pixelStorei(gl.UNPACK_FLIP_Y_WEBGL, true);

  const progs = { composite: program(gl, COMPOSITE), bright: program(gl, BRIGHT), blur: program(gl, BLUR), final: program(gl, FINAL) };
  const tex = { scene: texture(gl, gl.NEAREST), light: texture(gl, gl.LINEAR), emissive: texture(gl, gl.LINEAR), overlay: texture(gl, gl.NEAREST) };
  let rt = null, size = { w: 0, h: 0 };

  function ensureTargets(w, h) {
    if (size.w === w && size.h === h) return;
    size = { w, h };
    const hw = Math.max(1, w >> 1), hh = Math.max(1, h >> 1), qw = Math.max(1, w >> 2), qh = Math.max(1, h >> 2);
    rt = {
      comp: target(gl, w, h, gl.NEAREST),
      halfA: target(gl, hw, hh, gl.LINEAR), halfB: target(gl, hw, hh, gl.LINEAR),
      quarterA: target(gl, qw, qh, gl.LINEAR), quarterB: target(gl, qw, qh, gl.LINEAR),
    };
  }

  function upload(t, source) {
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, source);
  }

  function draw(prog, outTarget, bind, uniforms = {}) {
    gl.useProgram(prog.p);
    gl.bindFramebuffer(gl.FRAMEBUFFER, outTarget ? outTarget.fb : null);
    gl.viewport(0, 0, outTarget ? outTarget.w : canvas.width, outTarget ? outTarget.h : canvas.height);
    let unit = 0;
    for (const [name, t] of Object.entries(bind)) {
      gl.activeTexture(gl.TEXTURE0 + unit);
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.uniform1i(prog.u[name], unit++);
    }
    for (const [name, v] of Object.entries(uniforms)) {
      const loc = prog.u[name];
      if (loc == null) continue;
      if (typeof v === "number") gl.uniform1f(loc, v);
      else if (v.length === 2) gl.uniform2f(loc, v[0], v[1]);
      else if (v.length === 3) gl.uniform3f(loc, v[0], v[1], v[2]);
      else gl.uniform4f(loc, v[0], v[1], v[2], v[3]);
    }
    gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
  }

  return {
    gl,
    /** fx: { time, aberration, flash, flashColor, bloom, zoom, wave:[x,y,r,s], desat } */
    render(sceneCanvas, lightCanvas, emissiveCanvas, overlayCanvas, fx) {
      const w = sceneCanvas.width, h = sceneCanvas.height;
      ensureTargets(w, h);
      upload(tex.scene, sceneCanvas);
      upload(tex.light, lightCanvas);
      upload(tex.emissive, emissiveCanvas);
      upload(tex.overlay, overlayCanvas);
      draw(progs.composite, rt.comp, { scene: tex.scene, light: tex.light, emissive: tex.emissive });
      draw(progs.bright, rt.halfA, { src: rt.comp.tex, emissive: tex.emissive }, { threshold: 0.72 });
      draw(progs.blur, rt.halfB, { src: rt.halfA.tex }, { dir: [1 / rt.halfA.w, 0] });
      draw(progs.blur, rt.halfA, { src: rt.halfB.tex }, { dir: [0, 1 / rt.halfA.h] });
      draw(progs.blur, rt.quarterA, { src: rt.halfA.tex }, { dir: [1.5 / rt.halfA.w, 0] });
      draw(progs.blur, rt.quarterB, { src: rt.quarterA.tex }, { dir: [0, 2 / rt.quarterA.h] });
      draw(progs.blur, rt.quarterA, { src: rt.quarterB.tex }, { dir: [2 / rt.quarterB.w, 0] });
      draw(progs.final, null, { image: rt.comp.tex, bloomA: rt.halfA.tex, bloomB: rt.quarterA.tex, overlay: tex.overlay }, {
        lowRes: [w, h], time: fx.time % 100, aberration: fx.aberration ?? 0, flash: fx.flash ?? 0,
        flashColor: fx.flashColor ?? [1, 1, 1], bloomStrength: fx.bloom ?? 1, zoom: fx.zoom ?? 1,
        wave: fx.wave ?? [0, 0, 0, 0], desat: fx.desat ?? 0,
      });
    },
  };
}
