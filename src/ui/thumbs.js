import * as THREE from 'three';
import { makeVehicle } from '../entities/vehicleModels.js';
let rt, sc, cam; const W = 384, H = 200;
/** Vẽ ảnh xe cho showroom ngay bằng renderer của game. */
export function thumbs(r, main, list, color) {
  if (!rt) { rt = new THREE.WebGLRenderTarget(W, H, { samples: 4 }); rt.texture.colorSpace = THREE.SRGBColorSpace; sc = new THREE.Scene(); const k = new THREE.DirectionalLight(0xfff6ea, 3.2); k.position.set(4, 7, 5); const b = new THREE.DirectionalLight(0x8ad0ff, 2.6); b.position.set(-5, 3, -4); sc.add(k, b, new THREE.HemisphereLight(0xd4eaff, 0x8ab0d8, 1.6)); cam = new THREE.PerspectiveCamera(26, W / H, 0.1, 100); }
  sc.environment = main.environment; sc.environmentIntensity = 0.9; const px = new Uint8Array(W * H * 4);
  for (const c of list) {
    const t = c.dataset.car; const m = makeVehicle(t, color); m.rotation.y = 0.75; sc.add(m); m.updateMatrixWorld(true);
    const B = new THREE.Box3().setFromObject(m), ctr = B.getCenter(new THREE.Vector3()), R = B.getSize(new THREE.Vector3()).length() * 0.5; cam.position.copy(ctr).add(new THREE.Vector3(0, 0.34, 1).normalize().multiplyScalar(R * 2.75)); cam.lookAt(ctr);
    const old = r.getRenderTarget(), ca = r.getClearAlpha(), cc = r.getClearColor(new THREE.Color()); r.setRenderTarget(rt); r.setClearColor(0, 0); r.clear(); const sh = r.shadowMap.enabled; r.render(sc, cam); r.shadowMap.enabled = sh; r.readRenderTargetPixels(rt, 0, 0, W, H, px); r.setRenderTarget(old); r.setClearColor(cc, ca); m.removeFromParent(); m.userData.dispose?.();
    const x = c.getContext('2d'), im = x.createImageData(W, H); for (let y = 0; y < H; y++) im.data.set(px.subarray((H - 1 - y) * W * 4, (H - y) * W * 4), y * W * 4); x.putImageData(im, 0, 0);
  }
}
