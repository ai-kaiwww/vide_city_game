import * as THREE from 'three';
import { G, GLSL_COMMON } from '../gfx/globals.js';
/** Cột sáng đánh dấu địa điểm + điểm dẫn đường. */
export class Markers {
  constructor(g) { this.g = g; this.list = []; this.wp = null; this.geo = new THREE.CylinderGeometry(1, 1, 1, 28, 1, true).translate(0, 0.5, 0); this.near = null; this.goal = this.make(0xffd23a, 1); this.goal.visible = false; }
  make(col, k) { const m = new THREE.Mesh(this.geo, new THREE.ShaderMaterial({ uniforms: { ...G, c: { value: new THREE.Color(col) }, k: { value: k } }, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, vertexShader: 'varying vec2 vUv; void main(){vUv=uv;gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.);}', fragmentShader: `varying vec2 vUv; uniform vec3 c; uniform float k; ${GLSL_COMMON} void main(){ float a=pow(max(1.-vUv.y,0.),2.2)*(.55+.45*sin(vUv.y*36.-uTime*5.)); a+=smoothstep(.06,.0,vUv.y)*1.6; gl_FragColor=vec4(c*a*k*mix(1.1,1.5,uNight),1.); }` })); m.frustumCulled = false; this.g.scene.add(m); return m; }
  add(m) { m.mesh = this.make(m.col, 0.8); m.mesh.position.copy(m.pos); m.mesh.position.y += 0.03; m.mesh.scale.set(m.r * 0.8, m.h || 2.6, m.r * 0.8); this.list.push(m); return m; }
  remove(m) { m.mesh.removeFromParent(); m.mesh.material.dispose(); const i = this.list.indexOf(m); if (i >= 0) this.list.splice(i, 1); }
  setGoal(p, r = 4, col = 0xffd23a) { this.wp = p ? { pos: p, r, mission: true } : null; this.goal.visible = !!p; if (p) { this.goal.material.uniforms.c.value.setHex(col); this.goal.position.copy(p); this.goal.scale.set(r, 26, r); } this.g.hud.map?.route(); }
  setUser(p) { if (this.wp?.mission) return; this.wp = p ? { pos: p, r: 8 } : null; this.goal.visible = !!p; if (p) { this.goal.material.uniforms.c.value.setHex(0xff4ad0); this.goal.position.copy(p); this.goal.scale.set(3, 60, 3); } this.g.hud.map?.route(); }
  refresh() { this.g.missions.placeGivers(); }
  update() { const P = this.g.player, p = P.pos; this.near = null; for (const m of this.list) { const d = m.pos.distanceTo(p); m.mesh.visible = d < 260 && !(m.mission && this.g.missions.cur) && !(m.id === 'race' && this.g.missions.cur); if (m.mesh.visible && d < m.r + (P.vehicle ? 1.5 : 0.6) && (!m.needCar || P.vehicle) && (m.needCar || !P.vehicle)) this.near = m; } if (this.wp && !this.wp.mission && this.wp.pos.distanceTo(p) < 14) this.setUser(null); if (this.goal.visible) { const d = this.goal.position.distanceTo(p); this.goal.scale.y = 26 + d * 0.22; } }
  interact(inp) { if (this.near && inp.pressed('use')) { this.g.sound('ui'); const n = this.near; this.near = null; n.fn(); } }
}
