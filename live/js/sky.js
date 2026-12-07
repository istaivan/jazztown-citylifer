// sky.js — JazzTown CityLifer v3.00. Day and night over the city: a gradient sky dome, the sun and moon on their arcs,
// v2.00's night sky kept and deepened (stars, planets, the galaxy band, fireflies over the park), a shadow-casting
// sun, hemisphere fill, and fog that warms at dusk. One city month = one day/night cycle (sim.hour).
import * as THREE from 'three';
import { rng } from './util.js';

export class Sky {
    constructor(scene, renderer) {
        this.scene = scene; this.renderer = renderer;
        const geo = new THREE.SphereGeometry(900, 32, 16);
        this.uni = { top: { value: new THREE.Color(0x4a7db8) }, mid: { value: new THREE.Color(0xa8c8e0) }, bot: { value: new THREE.Color(0xe8dcc0) }, sunDir: { value: new THREE.Vector3(0, 1, 0) }, sunCol: { value: new THREE.Color(0xfff0c0) } };
        this.dome = new THREE.Mesh(geo, new THREE.ShaderMaterial({
            uniforms: this.uni, side: THREE.BackSide, depthWrite: false, fog: false,
            vertexShader: 'varying vec3 vP; void main(){ vP = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
            fragmentShader: `uniform vec3 top; uniform vec3 mid; uniform vec3 bot; uniform vec3 sunDir; uniform vec3 sunCol; varying vec3 vP;
                void main(){ float h = vP.y; vec3 c = h > 0.0 ? mix(mid, top, smoothstep(0.0, 0.6, h)) : mix(mid, bot, smoothstep(0.0, -0.25, h));
                float s = max(dot(normalize(vP), normalize(sunDir)), 0.0); c += sunCol * (pow(s, 600.0) * 2.0 + pow(s, 8.0) * 0.25);
                gl_FragColor = vec4(c, 1.0); }`,
        }));
        this.dome.renderOrder = -10; scene.add(this.dome);
        this.sun = new THREE.DirectionalLight(0xfff0d8, 2.2); this.sun.castShadow = true;
        const sc = this.sun.shadow.camera; sc.left = -60; sc.right = 60; sc.top = 60; sc.bottom = -60; sc.near = 1; sc.far = 400;
        this.sun.shadow.mapSize.set(2048, 2048); this.sun.shadow.bias = -0.0006; this.sun.shadow.normalBias = 0.03;
        scene.add(this.sun, this.sun.target);
        this.moonLight = new THREE.DirectionalLight(0x9fb4ff, 0.0); scene.add(this.moonLight);
        this.hemi = new THREE.HemisphereLight(0xcfe3ff, 0x5a5040, 0.9); scene.add(this.hemi);
        this.amb = new THREE.AmbientLight(0x404858, 0.25); scene.add(this.amb);
        scene.fog = new THREE.Fog(0xa8c8e0, 90, 420);
        // night sky: stars (Points), planets (lit spheres), the galaxy band (a soft ribbon of points)
        const R = rng(1910), N = 2200, sp = new Float32Array(N * 3), sz = new Float32Array(N);
        for (let i = 0; i < N; i++) { const u = R() * 2 - 1, a = R() * Math.PI * 2, r = 820, y = Math.abs(u) * 0.95 + 0.05; const rr = Math.sqrt(1 - y * y); sp[i * 3] = Math.cos(a) * rr * r; sp[i * 3 + 1] = y * r; sp[i * 3 + 2] = Math.sin(a) * rr * r; sz[i] = R(); }
        const sg = new THREE.BufferGeometry(); sg.setAttribute('position', new THREE.BufferAttribute(sp, 3));
        this.stars = new THREE.Points(sg, new THREE.PointsMaterial({ color: 0xffffff, size: 2.2, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false }));
        const G = 1600, gp = new Float32Array(G * 3);
        for (let i = 0; i < G; i++) { const t = R() * Math.PI * 2, w = (R() - 0.5) * 0.18 * (1 + Math.sin(t * 3) * 0.4); const v = new THREE.Vector3(Math.cos(t), w, Math.sin(t)).normalize().applyAxisAngle(new THREE.Vector3(1, 0, 0.3).normalize(), 1.0).multiplyScalar(810); if (v.y < 20) v.y = Math.abs(v.y) + 20; gp.set([v.x, v.y, v.z], i * 3); }
        const gg = new THREE.BufferGeometry(); gg.setAttribute('position', new THREE.BufferAttribute(gp, 3));
        this.galaxy = new THREE.Points(gg, new THREE.PointsMaterial({ color: 0xc8b8ff, size: 3.4, sizeAttenuation: false, transparent: true, opacity: 0, depthWrite: false, fog: false, blending: THREE.AdditiveBlending }));
        this.planets = new THREE.Group();
        for (const [col, r, az, el] of [[0xffd9a0, 6, 0.6, 0.55], [0xff8f6a, 4, 2.2, 0.35], [0xb0d0ff, 5, 4.1, 0.7]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(r, 16, 10), new THREE.MeshBasicMaterial({ color: col, transparent: true, opacity: 0, fog: false })); m.position.setFromSphericalCoords(800, Math.PI / 2 - el, az); this.planets.add(m); }
        this.sunDisc = new THREE.Mesh(new THREE.SphereGeometry(18, 20, 12), new THREE.MeshBasicMaterial({ color: 0xfff3c8, fog: false }));
        this.moon = new THREE.Mesh(new THREE.SphereGeometry(14, 20, 12), new THREE.MeshStandardMaterial({ color: 0xdedbd0, emissive: 0x9a978c, emissiveIntensity: 0.6, fog: false }));
        scene.add(this.stars, this.galaxy, this.planets, this.sunDisc, this.moon);
        // fireflies over the park (v2.00's touch)
        const F = 90, fp = new Float32Array(F * 3); this.ffBase = [];
        for (let i = 0; i < F; i++) { const p = [9 + (R() - 0.5) * 12, 0.6 + R() * 2.2, 9 + (R() - 0.5) * 12]; this.ffBase.push(p); fp.set(p, i * 3); }
        const fg = new THREE.BufferGeometry(); fg.setAttribute('position', new THREE.BufferAttribute(fp, 3));
        this.fireflies = new THREE.Points(fg, new THREE.PointsMaterial({ color: 0xd8ff7a, size: 0.18, transparent: true, opacity: 0, depthWrite: false, blending: THREE.AdditiveBlending }));
        scene.add(this.fireflies);
        this.night = 0; this.hour = 12;
    }
    setParkCenter(x, z) { for (const p of this.ffBase) { p[0] += x - 9; p[2] += z - 9; } }
    /** hour 0..24; focus = where the shadow camera centres (the player / camera target) */
    update(hour, t, focus, era) {
        this.hour = hour;
        const a = (hour - 6) / 24 * Math.PI * 2, sunY = Math.sin(a), sunX = Math.cos(a);
        const dir = new THREE.Vector3(sunX * 0.8, sunY, 0.45).normalize();
        // night factor: 0 at full day, 1 at deep night, with dusk/dawn ramps
        const n = THREE.MathUtils.clamp(1 - (sunY + 0.12) / 0.4, 0, 1); this.night = n;
        const dusk = THREE.MathUtils.clamp(1 - Math.abs(sunY - 0.02) / 0.22, 0, 1) * (1 - n * 0.6);
        const dayTop = new THREE.Color(0x3f78c0), dayMid = new THREE.Color(era?.sky ?? 0xa8c8e0), nightTop = new THREE.Color(0x05070f), nightMid = new THREE.Color(0x141a30), duskC = new THREE.Color(0xff8a4c);
        this.uni.top.value.copy(dayTop).lerp(nightTop, n);
        this.uni.mid.value.copy(dayMid).lerp(nightMid, n).lerp(duskC, dusk * 0.65);
        this.uni.bot.value.copy(new THREE.Color(0xe8dcc0)).lerp(new THREE.Color(0x0a0c14), n).lerp(new THREE.Color(0xff9a5a), dusk * 0.4);
        this.uni.sunDir.value.copy(dir); this.uni.sunCol.value.setHex(dusk > 0.3 ? 0xffb070 : 0xfff0c0).multiplyScalar(1 - n);
        const f = focus || new THREE.Vector3();
        this.sun.position.copy(f).addScaledVector(dir, 200); this.sun.target.position.copy(f);
        this.sun.intensity = 2.4 * (1 - n) * (sunY > -0.05 ? 1 : 0); this.sun.color.setHex(dusk > 0.3 ? 0xffc080 : 0xfff0d8);
        this.moonLight.position.copy(f).addScaledVector(dir, -200); this.moonLight.target = this.sun.target; this.moonLight.intensity = 0.85 * n;
        this.hemi.intensity = 0.95 - 0.5 * n; this.hemi.color.copy(this.uni.mid.value).lerp(new THREE.Color(n > 0.5 ? 0x8fa6d8 : 0xffffff), 0.5);
        this.amb.intensity = 0.25 + 0.35 * n;
        this.scene.fog.color.copy(this.uni.mid.value); this.scene.fog.near = 90 - n * 30; this.scene.fog.far = 420 - n * 120;
        this.sunDisc.position.copy(dir).multiplyScalar(850); this.sunDisc.visible = sunY > -0.1;
        this.moon.position.copy(dir).multiplyScalar(-840); this.moon.visible = sunY < 0.1;
        this.stars.material.opacity = n * (0.75 + 0.25 * Math.sin(t * 0.7)); this.galaxy.material.opacity = n * 0.22;
        for (const p of this.planets.children) p.material.opacity = n;
        this.fireflies.material.opacity = n * (0.6 + 0.4 * Math.sin(t * 3));
        const P = this.fireflies.geometry.attributes.position.array;
        this.ffBase.forEach((b, i) => { P[i * 3] = b[0] + Math.sin(t * 0.7 + i) * 0.6; P[i * 3 + 1] = b[1] + Math.sin(t * 1.3 + i * 2) * 0.3; P[i * 3 + 2] = b[2] + Math.cos(t * 0.6 + i) * 0.6; });
        this.fireflies.geometry.attributes.position.needsUpdate = true;
        this.renderer.toneMappingExposure = 1.0 - 0.08 * n + 0.1 * dusk;
        return n;
    }
}
