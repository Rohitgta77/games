// Procedural HDR sky, sun/moon light, fog colour and image-based lighting, all driven by the clock and weather.
import * as THREE from 'three';
import { U } from './materials.js';
import { clamp, smooth, lerp } from '../core/util.js';

const C = (r, g, b) => new THREE.Color(r, g, b), mix = (a, b, t) => a.clone().lerp(b, t);
const SKY = { // zenith, horizon, sun colour
  day: [C(.16, .34, .74), C(.66, .74, .82), C(1, .93, .8)], gold: [C(.2, .29, .52), C(1.05, .6, .32), C(1, .56, .24)], night: [C(.006, .01, .026), C(.05, .042, .05), C(.3, .4, .65)], rain: [C(.3, .34, .39), C(.46, .49, .52), C(.6, .62, .65)],
};
export class Sky {
  constructor(scene, renderer, q) {
    this.scene = scene; this.r = renderer; this.q = q; this.time = 7.2; this.rain = 0; this.cloud = .35; this.envT = -99;
    this.u = { top: { value: C(0, 0, 0) }, hor: { value: C(0, 0, 0) }, sunC: { value: C(0, 0, 0) }, uSunDir: U.uSunDir, uNoise: U.uNoise, uTime: U.uTime, night: U.uNight, cloud: { value: .4 }, moon: { value: new THREE.Vector3(0, 1, 0) }, lift: { value: 0 } };
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u, side: THREE.BackSide, depthWrite: false, depthTest: true,
      vertexShader: 'varying vec3 d; void main(){ d=position; vec4 p=projectionMatrix*mat4(mat3(modelViewMatrix))*vec4(position,1.); gl_Position=p.xyww; }',
      fragmentShader: `uniform vec3 top,hor,sunC,uSunDir,moon; uniform sampler2D uNoise; uniform float uTime,night,cloud,lift; varying vec3 d;
      float h(vec3 p){ return fract(sin(dot(floor(p),vec3(12.99,78.2,37.7)))*43758.5); }
      void main(){ vec3 v=normalize(d); float y=max(v.y,0.); vec3 c=mix(hor,top,pow(smoothstep(0.,.75,y),.55));
        float s=max(dot(v,uSunDir),0.); c+=sunC*(pow(s,6.)*.22+pow(s,48.)*.6)*(1.-cloud*.5); c+=sunC*smoothstep(.99955,.9998,s)*60.*(1.-night)*(1.-cloud*.8);
        float m=max(dot(v,moon),0.); c+=vec3(.75,.8,.9)*(smoothstep(.9997,.99982,m)*1.6+pow(m,300.)*.12)*night*(1.-cloud*.7);
        if(v.y>0.02){ vec2 p=v.xz/(v.y+.16)*.11; float t=uTime*.0007; vec4 a=texture2D(uNoise,p+t),b=texture2D(uNoise,p*2.7-t*1.6),e=texture2D(uNoise,p*7.+t); float n=a.r*.42+b.r*.27+b.g*.16+e.g*.1+e.a*.05;
          float k=smoothstep(.62-cloud*.42,.86-cloud*.34,n)*smoothstep(.02,.22,v.y); vec3 cc=mix(hor*1.15+sunC*.35*(1.-night),top*.9+hor*.35,smoothstep(.45,.85,n)); cc+=sunC*pow(s,9.)*.55*(1.-k*.6); c=mix(c,cc,k*.88);
          float st=h(v*260.); c+=vec3(.8,.9,1.)*step(.9972,st)*night*(1.-k)*fract(st*971.)*.35*smoothstep(.05,.4,v.y); }
        if(v.y<0.) c=mix(hor,hor*.45,smoothstep(0.,-.25,v.y)); gl_FragColor=vec4(c*(1.+lift),1.); }`,
    });
    this.mesh = new THREE.Mesh(new THREE.SphereGeometry(100, 32, 20), this.mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 10; scene.add(this.mesh);
    this.envScene = new THREE.Scene(); this.envScene.add(new THREE.Mesh(this.mesh.geometry, this.mat)); this.pm = new THREE.PMREMGenerator(renderer);
    const s = this.sun = new THREE.DirectionalLight(0xffffff, 3); s.castShadow = true; s.shadow.mapSize.set(q.shadow, q.shadow); s.shadow.bias = -.0004; s.shadow.normalBias = .06; s.shadow.radius = 2.5;
    const R = q.shadowR, cam = s.shadow.camera; cam.left = cam.bottom = -R; cam.right = cam.top = R; cam.near = 1; cam.far = 420; scene.add(s, s.target); this.hemi = new THREE.HemisphereLight(0xffffff, 0x807060, 0); scene.add(this.hemi); this.frame = 0;
  }
  update(dt, focus) {
    const h = this.time, a = (h - 6.1) / 12.2 * Math.PI, el = Math.sin(a), dir = U.uSunDir.value; // Kanpur, early winter path: sun stays south
    dir.set(Math.cos(a), el * .86, .5).normalize(); if (el < -.04) dir.y = Math.min(dir.y, -.05);
    const day = smooth(-.1, .16, el), gold = smooth(-.16, .06, el) * (1 - smooth(.1, .46, el)), night = 1 - day; U.uNight.value = clamp(1 - smooth(-.06, .13, el) + this.rain * .25 * day);
    const m = this.u.moon.value.set(-.35, .72, -.45).normalize(), R = this.rain, pick = i => { let c = mix(SKY.night[i], SKY.day[i], day); c = mix(c, SKY.gold[i], gold * .9); return mix(c, SKY.rain[i].clone().multiplyScalar(lerp(.12, 1, day)), R * .9); };
    this.u.top.value.copy(pick(0)); this.u.hor.value.copy(pick(1)); this.u.sunC.value.copy(pick(2)).multiplyScalar(day * (1 - R * .9)); this.u.cloud.value = clamp(this.cloud + R * .6); this.u.lift.value = 0;
    const H = this.u.hor.value; U.uFogCol.value.copy(H).lerp(this.u.top.value, .18).multiplyScalar(.9); U.uFogSun.value.copy(H).lerp(this.u.sunC.value, .35).multiplyScalar(lerp(.9, 1.25, gold)); U.uFogDen.value = lerp(.0017, .0042, clamp(R * .8 + gold * .22 + night * .08));
    // one shadow light: the sun by day, the moon by night
    const s = this.sun, useSun = el > -.02, D = useSun ? dir : m; s.color.copy(useSun ? pick(2) : SKY.night[2]); s.intensity = useSun ? 4.6 * smooth(-.02, .2, el) * (1 - R * .86) : .75 * smooth(-.02, -.14, el) * (1 - R * .7);
    const t = s.shadow.camera, tx = (t.right - t.left) / s.shadow.mapSize.x * 4; const fx = Math.round(focus.x / tx) * tx, fz = Math.round(focus.z / tx) * tx;
    this.frame++; s.shadow.autoUpdate = false;
    if (this.frame % this.q.shadowEvery === 0 || this.frame < 4) { s.target.position.set(fx, 0, fz); s.position.set(fx + D.x * 210, Math.max(D.y, .12) * 210, fz + D.z * 210); s.target.updateMatrixWorld(); s.updateMatrixWorld(); s.shadow.needsUpdate = true; }
    this.mesh.position.copy(focus);
    if (Math.abs(this.time - this.envT) > .12 || Math.abs(R - (this.envR || 0)) > .12) this.bake();
    this.scene.environmentIntensity = lerp(.95, 1, day); this.hemi.intensity = lerp(1.25, 1.15, day); this.hemi.color.copy(mix(C(.42, .46, .66), C(.85, .9, 1), day)); this.hemi.groundColor.copy(mix(C(.5, .34, .2), C(.62, .5, .38), day));
  }
  bake() { this.envT = this.time; this.envR = this.rain; const rt = this.pm.fromScene(this.envScene, .02, 1, 200); this.scene.environment = rt.texture; this.rt?.dispose(); this.rt = rt; }
}

/** Rain streaks that travel with the camera. */
export class Rain {
  constructor(scene, n = 2600) {
    const p = new Float32Array(n * 6), a = new Float32Array(n * 2); for (let i = 0; i < n; i++) { const x = Math.random() * 40, y = Math.random() * 22, z = Math.random() * 40; p.set([x, y, z, x, y, z], i * 6); a[i * 2 + 1] = 1; }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(p, 3)); g.setAttribute('e', new THREE.BufferAttribute(a, 1));
    this.u = { uTime: U.uTime, cam: { value: new THREE.Vector3() }, k: { value: 0 }, c: { value: new THREE.Color(.7, .76, .82) } };
    this.m = new THREE.LineSegments(g, new THREE.ShaderMaterial({ uniforms: this.u, transparent: true, depthWrite: false, vertexShader: 'attribute float e; uniform float uTime; uniform vec3 cam; varying float a; void main(){ vec3 p=position; p.y-=uTime*17.; p.x+=uTime*1.5; p=mod(p-cam,vec3(40.,22.,40.))-vec3(20.,8.,20.)+cam; p.y+=e*.55; p.x-=e*.05; a=smoothstep(20.,4.,length(p-cam)); gl_Position=projectionMatrix*viewMatrix*vec4(p,1.); }', fragmentShader: 'uniform float k; uniform vec3 c; varying float a; void main(){ gl_FragColor=vec4(c,a*k*.42); }' }));
    this.m.frustumCulled = false; scene.add(this.m);
  }
  update(cam, k, day) { this.m.visible = k > .02; this.u.cam.value.copy(cam); this.u.k.value = k; this.u.c.value.setRGB(.7, .76, .82).multiplyScalar(lerp(.25, 1, day)); }
}
