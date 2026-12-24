import * as THREE from "three";
import gsap from "gsap";
import type { PortalParams } from "./portalAnimations";

/* ───────────────────────────── GLSL ───────────────────────────── */

const NOISE = /* glsl */ `
  float hash(vec2 p){
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }
  float noise(vec2 p){
    vec2 i = floor(p);
    vec2 f = fract(p);
    f = f * f * (3.0 - 2.0 * f);
    return mix(
      mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
      mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x),
      f.y
    );
  }
  float fbm(vec2 p){
    float v = 0.0;
    float a = 0.5;
    for (int i = 0; i < OCTAVES; i++) {
      v += a * noise(p);
      p = p * 2.03 + vec2(1.7, 9.2);
      a *= 0.5;
    }
    return v;
  }
`;

const DISC_VERT = /* glsl */ `
  varying vec2 vUv;
  void main(){
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Swirling galaxy interior + electric rim + outer halo, drawn on one quad. */
const DISC_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uForm;
  uniform float uInterior;
  uniform float uBloom;
  varying vec2 vUv;
  ${NOISE}

  void main(){
    // Plane covers 1.6x the portal edge so there is room for the halo.
    vec2 p = (vUv * 2.0 - 1.0) * 1.6;
    float r = length(p);
    float a = atan(p.y, p.x);

    // Electric, slightly unstable rim
    float edge = 0.9
      + 0.028 * (noise(vec2(a * 5.0, uTime * 2.2)) - 0.5) * 2.0
      + 0.010 * sin(a * 11.0 + uTime * 3.7);

    // Swirl: twist grows toward the centre
    float twist = 2.8 / (r + 0.35);
    float ang = a + twist - uTime * 0.5;
    vec2 dir = vec2(cos(ang), sin(ang));
    float depth = 1.0 / (r + 0.12);

    float n1 = fbm(dir * pow(r + 0.001, 0.65) * 3.4 + vec2(uTime * 0.06, -uTime * 0.045));
    float n2 = fbm(dir * pow(r + 0.001, 0.5) * 6.0 - vec2(uTime * 0.09, uTime * 0.03) + 11.0);
    float arms = 0.5 + 0.5 * sin(2.0 * a + 6.0 * log(r + 0.04) - uTime * 1.1);
    float body = clamp(n1 * 1.25 + arms * 0.45 + n2 * 0.25 - 0.1, 0.0, 1.0);

    // Tunnel bands rushing inward give depth
    float bands = pow(0.5 + 0.5 * sin(depth * 5.0 - uTime * 1.5), 7.0);

    vec3 deep     = vec3(0.045, 0.0, 0.15);
    vec3 violet   = vec3(0.36, 0.09, 0.86);
    vec3 electric = vec3(0.66, 0.33, 0.97);
    vec3 lavender = vec3(0.79, 0.72, 1.0);

    vec3 col = mix(deep, violet, smoothstep(0.12, 0.6, body));
    col = mix(col, electric, smoothstep(0.55, 0.95, body) * 0.85);
    col += lavender * bands * (0.2 + 0.55 * (1.0 - r)) * 0.55;

    // Stars streaming toward the centre
    vec2 sp = dir * (depth * 2.2 - uTime * 0.28);
    vec2 cell = floor(sp * 3.0);
    float h = hash(cell);
    float star = smoothstep(0.965, 1.0, h) * (0.55 + 0.45 * sin(uTime * 3.0 + h * 40.0));
    col += vec3(0.9, 0.85, 1.0) * star * smoothstep(0.05, 0.4, r);

    // Hot core
    float core = exp(-r * r * 13.0);
    col += mix(electric, vec3(1.0, 0.95, 1.0), core) * core * 1.35;

    // Radial shading → depth, darker deep inside the rim
    col *= 0.55 + 0.6 * smoothstep(0.0, 0.8, r) * (1.0 - smoothstep(0.8, 0.92, r) * 0.2);

    float inside = smoothstep(edge, edge - 0.1, r) * uInterior;

    // Rim glow + outer halo (additive thanks to premultiplied blending)
    float rim  = exp(-pow((r - edge + 0.015) / 0.035, 2.0));
    float halo = exp(-max(r - edge, 0.0) * 7.0) * step(edge, r);
    float ringPower = uForm * (0.45 + 0.9 * uBloom);
    vec3 rimCol = mix(electric, lavender, 0.65);
    vec3 glow = rimCol * rim * ringPower * 1.6 + electric * halo * ringPower * 0.55;

    vec3 rgb = col * inside + glow;
    float alpha = clamp(inside * 0.97, 0.0, 1.0);

    // Hard fade at the quad border
    float border = 1.0 - smoothstep(1.35, 1.6, r);
    gl_FragColor = vec4(rgb * border, alpha * border);
  }
`;

const RING_VERT = /* glsl */ `
  varying vec2 vP;
  void main(){
    vP = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/** Rotating arcs of energy – lots of these, tilted, make the portal feel 3D. */
const RING_FRAG = /* glsl */ `
  precision highp float;
  uniform float uTime;
  uniform float uR;
  uniform float uW;
  uniform float uCount;
  uniform float uSpeed;
  uniform float uSharp;
  uniform float uOpacity;
  uniform float uSeed;
  uniform vec3 uColor;
  varying vec2 vP;
  void main(){
    float d = abs(length(vP) - uR) / uW;
    float prof = exp(-d * d * 3.0);
    float a = atan(vP.y, vP.x);
    float arc = pow(0.5 + 0.5 * cos(a * uCount - uTime * uSpeed), uSharp);
    float flick = 0.85 + 0.15 * sin(uTime * 17.0 + uSeed);
    float v = prof * (0.12 + 0.88 * arc) * flick;
    gl_FragColor = vec4(uColor, v * uOpacity);
  }
`;

const PARTICLE_VERT = /* glsl */ `
  attribute vec4 aSeed;
  attribute float aSize;
  uniform float uTime;
  uniform float uForm;
  uniform float uPortalR;
  uniform float uLinger;
  uniform float uFade;
  uniform float uWarp;
  uniform float uPixelRatio;
  varying float vAlpha;
  varying float vMix;
  void main(){
    float seedAngle = aSeed.x * 6.2831853;
    float r2 = fract(aSeed.x * 17.7 + aSeed.y * 3.1);

    float f = smoothstep(0.0, 1.0, uForm);
    float scatter = 0.35 + aSeed.y * 2.8;                       // loose cloud around the centre
    float orbit = uPortalR * (0.88 + aSeed.y * 0.6);            // hugging the portal
    float rad = mix(scatter, orbit, f);
    rad += uLinger * (0.5 + aSeed.y * 2.2);                     // drift outward while closing

    float speed = (0.25 + aSeed.z * 0.9) / (0.4 + rad * 0.5);
    float ang = seedAngle + uTime * speed;
    float z = (aSeed.w - 0.5) * 1.4;

    vec3 pos = vec3(cos(ang) * rad, sin(ang) * rad * 0.92, z);
    pos.xy += vec2(sin(uTime * 1.3 + seedAngle * 3.0), cos(uTime * 1.1 + seedAngle * 5.0)) * 0.04;

    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;
    gl_PointSize = min(aSize * uPixelRatio * 40.0 / max(-mv.z, 0.5), 48.0 * uPixelRatio);

    float appear = smoothstep(r2 * 0.75, r2 * 0.75 + 0.25, uForm);
    float keep = mix(1.0, step(0.88, r2), smoothstep(0.0, 0.5, uLinger));
    vAlpha = appear * keep * (1.0 - uFade) * (1.0 - 0.6 * uWarp)
           * (0.55 + 0.45 * sin(uTime * 2.0 + seedAngle * 7.0));
    vMix = aSeed.z;
  }
`;

const PARTICLE_FRAG = /* glsl */ `
  precision highp float;
  varying float vAlpha;
  varying float vMix;
  void main(){
    float d = length(gl_PointCoord - 0.5) * 2.0;
    if (d > 1.0) discard;
    float g = exp(-d * d * 4.5);
    float core = exp(-d * d * 18.0);
    vec3 c = mix(vec3(0.55, 0.25, 1.0), vec3(0.83, 0.76, 1.0), vMix) + core * 0.6;
    gl_FragColor = vec4(c, g * vAlpha);
  }
`;

const WARP_VERT = /* glsl */ `
  attribute float aEnd;
  attribute float aSeed;
  uniform float uWarp;
  uniform float uStreak;
  varying float vAlpha;
  varying float vMix;
  void main(){
    vec3 pos = position;
    pos.z += aEnd * uStreak * (0.4 + aSeed * 1.2);
    vec4 mv = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mv;
    float dist = max(-mv.z, 0.0);
    vAlpha = (1.0 - aEnd) * uWarp * (0.3 + 0.7 * aSeed) * exp(-dist * 0.012);
    vMix = aSeed;
  }
`;

const WARP_FRAG = /* glsl */ `
  precision highp float;
  varying float vAlpha;
  varying float vMix;
  void main(){
    vec3 c = mix(vec3(0.6, 0.3, 1.0), vec3(0.88, 0.82, 1.0), vMix);
    gl_FragColor = vec4(c, vAlpha);
  }
`;

/* ──────────────────────────── helpers ──────────────────────────── */

type RingSpec = {
  r: number;
  w: number;
  count: number;
  speed: number;
  sharp: number;
  color: number;
  z: number;
  tiltX: number;
  tiltY: number;
  tiltSpeed: number;
  phase: number;
  opacity: number;
};

const RING_SPECS: RingSpec[] = [
  { r: 1.0, w: 0.05, count: 3, speed: 1.4, sharp: 2.5, color: 0xc4b5fd, z: 0.0, tiltX: 0.0, tiltY: 0.0, tiltSpeed: 0, phase: 0, opacity: 1.0 },
  { r: 1.1, w: 0.04, count: 2, speed: -1.1, sharp: 3.0, color: 0xa855f7, z: 0.12, tiltX: 0.5, tiltY: 0.18, tiltSpeed: 0.7, phase: 0.0, opacity: 0.9 },
  { r: 1.22, w: 0.05, count: 4, speed: 0.8, sharp: 2.0, color: 0x8b5cf6, z: 0.24, tiltX: 0.22, tiltY: 0.55, tiltSpeed: 0.55, phase: 2.0, opacity: 0.75 },
  { r: 0.9, w: 0.03, count: 5, speed: -2.0, sharp: 3.5, color: 0xe9d5ff, z: -0.1, tiltX: 0.35, tiltY: 0.35, tiltSpeed: 0.9, phase: 4.0, opacity: 0.7 },
];

const smooth = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/* ──────────────────────────── scene ──────────────────────────── */

export class PortalScene {
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera: THREE.PerspectiveCamera;
  private container: HTMLElement;
  private params: PortalParams;

  private disc!: THREE.Mesh;
  private discMat!: THREE.ShaderMaterial;
  private ringPivots: { pivot: THREE.Group; spec: RingSpec; mat: THREE.ShaderMaterial }[] = [];
  private ringGroup = new THREE.Group();
  private particles!: THREE.Points;
  private particleMat!: THREE.ShaderMaterial;
  private warp!: THREE.LineSegments;
  private warpMat!: THREE.ShaderMaterial;

  private time = 0;
  private baseR = 2.5;
  private coverR = 7;
  private pixelRatio = 1;
  private disposed = false;
  private mobile: boolean;
  private lastFov = -1;
  private onContextLost = (e: Event) => e.preventDefault();

  constructor(container: HTMLElement, params: PortalParams) {
    this.container = container;
    this.params = params;
    this.mobile = window.innerWidth < 768;

    // Throws when WebGL is unavailable – caller falls back to the reduced path.
    this.renderer = new THREE.WebGLRenderer({
      alpha: true,
      antialias: !this.mobile,
      powerPreference: "high-performance",
      premultipliedAlpha: true,
    });
    this.renderer.setClearColor(0x000000, 0);
    this.pixelRatio = Math.min(window.devicePixelRatio || 1, this.mobile ? 1.5 : 2);
    this.renderer.setPixelRatio(this.pixelRatio);
    container.appendChild(this.renderer.domElement);
    this.renderer.domElement.addEventListener("webglcontextlost", this.onContextLost);

    this.camera = new THREE.PerspectiveCamera(50, 1, 0.1, 220);
    this.camera.position.set(0, 0, 7);

    this.buildDisc();
    this.buildRings();
    this.buildParticles();
    this.buildWarp();
    this.scene.add(this.ringGroup);

    this.resize();
    window.addEventListener("resize", this.resize);
    window.addEventListener("orientationchange", this.resize);
    gsap.ticker.add(this.tick);
  }

  /* ───── construction ───── */

  private buildDisc() {
    this.discMat = new THREE.ShaderMaterial({
      vertexShader: DISC_VERT,
      fragmentShader: DISC_FRAG,
      defines: { OCTAVES: this.mobile ? 3 : 5 },
      uniforms: {
        uTime: { value: 0 },
        uForm: { value: 0 },
        uInterior: { value: 0 },
        uBloom: { value: 0 },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    this.disc = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), this.discMat);
    this.disc.renderOrder = 0;
    this.scene.add(this.disc);
  }

  private buildRings() {
    RING_SPECS.forEach((spec, i) => {
      const geo = new THREE.RingGeometry(spec.r - spec.w * 3.2, spec.r + spec.w * 3.2, 192, 1);
      const mat = new THREE.ShaderMaterial({
        vertexShader: RING_VERT,
        fragmentShader: RING_FRAG,
        uniforms: {
          uTime: { value: 0 },
          uR: { value: spec.r },
          uW: { value: spec.w },
          uCount: { value: spec.count },
          uSpeed: { value: spec.speed },
          uSharp: { value: spec.sharp },
          uOpacity: { value: 0 },
          uSeed: { value: i * 3.7 },
          uColor: { value: new THREE.Color(spec.color) },
        },
        transparent: true,
        depthTest: false,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        side: THREE.DoubleSide,
      });
      const mesh = new THREE.Mesh(geo, mat);
      mesh.position.z = spec.z;
      mesh.renderOrder = 1;
      const pivot = new THREE.Group();
      pivot.add(mesh);
      this.ringGroup.add(pivot);
      this.ringPivots.push({ pivot, spec, mat });
    });
  }

  private buildParticles() {
    const count = this.mobile ? 520 : 1000;
    const seeds = new Float32Array(count * 4);
    const sizes = new Float32Array(count);
    for (let i = 0; i < count; i++) {
      seeds[i * 4] = Math.random();
      seeds[i * 4 + 1] = Math.random();
      seeds[i * 4 + 2] = Math.random();
      seeds[i * 4 + 3] = Math.random();
      sizes[i] = 0.5 + Math.random() * 1.7;
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(count * 3), 3));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 4));
    geo.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));

    this.particleMat = new THREE.ShaderMaterial({
      vertexShader: PARTICLE_VERT,
      fragmentShader: PARTICLE_FRAG,
      uniforms: {
        uTime: { value: 0 },
        uForm: { value: 0 },
        uPortalR: { value: 0.4 },
        uLinger: { value: 0 },
        uFade: { value: 0 },
        uWarp: { value: 0 },
        uPixelRatio: { value: this.pixelRatio },
      },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.particles = new THREE.Points(geo, this.particleMat);
    this.particles.frustumCulled = false;
    this.particles.renderOrder = 3;
    this.scene.add(this.particles);
  }

  private buildWarp() {
    const streaks = this.mobile ? 420 : 900;
    const pos = new Float32Array(streaks * 2 * 3);
    const end = new Float32Array(streaks * 2);
    const seed = new Float32Array(streaks * 2);
    for (let i = 0; i < streaks; i++) {
      const a = Math.random() * Math.PI * 2;
      const r = 0.25 + Math.pow(Math.random(), 1.6) * 5.5;
      const x = Math.cos(a) * r;
      const y = Math.sin(a) * r;
      const z = 6 - Math.random() * 96;
      const s = Math.random();
      for (let k = 0; k < 2; k++) {
        const o = (i * 2 + k) * 3;
        pos[o] = x;
        pos[o + 1] = y;
        pos[o + 2] = z;
        end[i * 2 + k] = k;
        seed[i * 2 + k] = s;
      }
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    geo.setAttribute("aEnd", new THREE.BufferAttribute(end, 1));
    geo.setAttribute("aSeed", new THREE.BufferAttribute(seed, 1));
    this.warpMat = new THREE.ShaderMaterial({
      vertexShader: WARP_VERT,
      fragmentShader: WARP_FRAG,
      uniforms: { uWarp: { value: 0 }, uStreak: { value: 0 } },
      transparent: true,
      depthTest: false,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.warp = new THREE.LineSegments(geo, this.warpMat);
    this.warp.frustumCulled = false;
    this.warp.renderOrder = 2;
    this.scene.add(this.warp);
  }

  /* ───── sizing ───── */

  private resize = () => {
    if (this.disposed) return;
    const w = Math.max(1, this.container.clientWidth);
    const h = Math.max(1, this.container.clientHeight);
    this.renderer.setSize(w, h, false);
    this.camera.aspect = w / h;
    this.lastFov = -1; // force projection refresh in next tick

    // Size the portal against the *reference* camera (z = 7, fov = 50)
    const halfH = 7 * Math.tan((50 * Math.PI) / 360);
    const halfW = halfH * this.camera.aspect;
    this.baseR = Math.min(2.55, halfW * 0.86, halfH * 0.88);
    this.coverR = Math.hypot(halfW, halfH) * 1.15;
  };

  private radiusFor(size: number) {
    return size <= 1
      ? size * this.baseR
      : this.baseR + (this.coverR - this.baseR) * (size - 1);
  }

  /* ───── frame ───── */

  private tick = (_time: number, deltaMs: number) => {
    if (this.disposed) return;
    const p = this.params;
    const dt = Math.min(deltaMs / 1000, 0.05);
    this.time += dt * p.spin;
    const t = this.time;

    // Camera
    if (this.lastFov !== p.fov) {
      this.camera.fov = p.fov;
      this.camera.updateProjectionMatrix();
      this.lastFov = p.fov;
    }
    const sway = 1 - p.warp;
    this.camera.position.set(Math.sin(t * 0.35) * 0.12 * sway, Math.cos(t * 0.27) * 0.08 * sway, p.camZ);
    this.camera.rotation.z = p.roll;

    // Portal radius
    const R = Math.max(this.radiusFor(p.size), 0.0001);
    const showPortal = p.size > 0.005;

    // Disc
    const K = 1.6 / 0.9;
    this.disc.visible = showPortal;
    this.disc.scale.setScalar(R * K);
    this.discMat.uniforms.uTime.value = t;
    this.discMat.uniforms.uForm.value = p.form;
    this.discMat.uniforms.uBloom.value = p.bloom;
    this.discMat.uniforms.uInterior.value = smooth(0.2, 0.62, p.size);

    // Rings
    this.ringGroup.visible = showPortal;
    this.ringGroup.scale.setScalar(R);
    const ringOpacity = p.form * (0.35 + 0.65 * p.bloom) * smooth(0.0, 0.25, p.size) * (1 - smooth(1.6, 2.0, p.size));
    for (const { pivot, spec, mat } of this.ringPivots) {
      pivot.rotation.x = spec.tiltX * Math.sin(t * spec.tiltSpeed + spec.phase);
      pivot.rotation.y = spec.tiltY * Math.cos(t * spec.tiltSpeed * 0.8 + spec.phase);
      mat.uniforms.uTime.value = t;
      mat.uniforms.uOpacity.value = ringOpacity * spec.opacity;
    }

    // Particles
    const pu = this.particleMat.uniforms;
    pu.uTime.value = t;
    pu.uForm.value = p.form;
    pu.uPortalR.value = Math.min(R, this.coverR * 0.9);
    pu.uLinger.value = p.linger;
    pu.uFade.value = p.fade;
    pu.uWarp.value = p.warp;
    this.particles.visible = p.fade < 1;

    // Warp streaks
    this.warp.visible = p.warp > 0.001;
    this.warpMat.uniforms.uWarp.value = p.warp;
    this.warpMat.uniforms.uStreak.value = p.warp * 9;

    this.renderer.render(this.scene, this.camera);
  };

  /* ───── cleanup ───── */

  dispose() {
    if (this.disposed) return;
    this.disposed = true;
    gsap.ticker.remove(this.tick);
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("orientationchange", this.resize);
    this.renderer.domElement.removeEventListener("webglcontextlost", this.onContextLost);

    this.scene.traverse((obj) => {
      const o = obj as THREE.Mesh;
      if (o.geometry) o.geometry.dispose();
      const m = o.material as THREE.Material | THREE.Material[] | undefined;
      if (Array.isArray(m)) m.forEach((x) => x.dispose());
      else if (m) m.dispose();
    });
    this.scene.clear();

    this.renderer.dispose();
    this.renderer.forceContextLoss();
    this.renderer.domElement.remove();
  }
}