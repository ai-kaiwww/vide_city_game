import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
const L = new GLTFLoader().setMeshoptDecoder(MeshoptDecoder);
export async function loadModels(onStep = () => {}) {
  const names = ['car_hi', 'car_lo', 'linh', 'linh_lod', 'xbot', 'soldier']; const out = {}; let n = 0;
  await Promise.all(names.map(async (k) => { out[k] = await L.loadAsync(`./models/${k}.glb`); onStep(++n / names.length); }));
  return out;
}
