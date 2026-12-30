import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

/** Local metres: +Y is up, +Z is the shopfront. No game coordinates are changed. */
export interface CourtyardPart {
  node: THREE.Group;
  offset: THREE.Vector3;
}

export interface CourtyardModel {
  root: THREE.Group;
  parts: CourtyardPart[];
  dispose(): void;
}

type XYZ = readonly [number, number, number];
type Surface = THREE.MeshStandardMaterial;

class Resources {
  geometries = new Set<THREE.BufferGeometry>();
  materials = new Set<THREE.Material>();
  textures = new Set<THREE.Texture>();

  dispose(): void {
    this.geometries.forEach(geometry => geometry.dispose());
    this.materials.forEach(material => material.dispose());
    this.textures.forEach(texture => texture.dispose());
    this.geometries.clear();
    this.materials.clear();
    this.textures.clear();
  }
}

/** One mesh per material per architectural part, including small ironwork. */
class Mason {
  private batches = new Map<Surface, THREE.BufferGeometry[]>();

  constructor(readonly node: THREE.Group, private resources: Resources) {}

  add(geometry: THREE.BufferGeometry, material: Surface, position: XYZ = [0, 0, 0],
    rotation: XYZ = [0, 0, 0], scale: XYZ = [1, 1, 1]): void {
    if (geometry.index) {
      const flat = geometry.toNonIndexed();
      geometry.dispose();
      geometry = flat;
    }
    const transform = new THREE.Matrix4().compose(new THREE.Vector3(...position),
      new THREE.Quaternion().setFromEuler(new THREE.Euler(...rotation)), new THREE.Vector3(...scale));
    geometry.applyMatrix4(transform);
    this.resources.geometries.add(geometry);
    const batch = this.batches.get(material) ?? [];
    batch.push(geometry);
    this.batches.set(material, batch);
  }

  box(material: Surface, size: XYZ, position: XYZ, rotation: XYZ = [0, 0, 0]): void {
    this.add(new THREE.BoxGeometry(...size), material, position, rotation);
  }

  rod(material: Surface, a: XYZ, b: XYZ, radius = 0.025): void {
    const start = new THREE.Vector3(...a), end = new THREE.Vector3(...b);
    const geometry = new THREE.CylinderGeometry(radius, radius, start.distanceTo(end), 6);
    geometry.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0), end.clone().sub(start).normalize()));
    this.add(geometry, material, start.add(end).multiplyScalar(0.5).toArray() as [number, number, number]);
  }

  finish(): void {
    this.batches.forEach((geometries, material) => {
      const merged = mergeGeometries(geometries, false);
      if (!merged) throw new Error(`Unable to batch courtyard part ${this.node.name}`);
      this.resources.geometries.add(merged);
      geometries.forEach(geometry => {
        geometry.dispose();
        this.resources.geometries.delete(geometry);
      });
      const mesh = new THREE.Mesh(merged, material);
      mesh.name = `${this.node.name}_${material.name}`;
      mesh.castShadow = material.emissive.getHex() === 0 || material.emissiveIntensity < 0.5;
      mesh.receiveShadow = true;
      this.node.add(mesh);
    });
    this.batches.clear();
  }
}

function randomSource(seed: number): () => number {
  return () => {
    seed |= 0;
    seed = seed + 0x6d2b79f5 | 0;
    let value = Math.imul(seed ^ seed >>> 15, 1 | seed);
    value = value + Math.imul(value ^ value >>> 7, 61 | value) ^ value;
    return ((value ^ value >>> 14) >>> 0) / 4294967296;
  };
}

function canvasTexture(resources: Resources, size: number,
  paint: (context: CanvasRenderingContext2D, size: number) => void): THREE.CanvasTexture {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = size;
  const context = canvas.getContext('2d');
  if (!context) throw new Error('A 2D canvas is required for courtyard materials');
  paint(context, size);
  const texture = new THREE.CanvasTexture(canvas);
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.anisotropy = 4;
  resources.textures.add(texture);
  return texture;
}

function arch(width: number, height: number): THREE.Shape {
  const radius = width / 2;
  const shape = new THREE.Shape();
  shape.moveTo(-radius, 0);
  shape.lineTo(radius, 0);
  shape.lineTo(radius, height - radius);
  shape.absarc(0, height - radius, radius, 0, Math.PI, false);
  shape.lineTo(-radius, 0);
  return shape;
}

function hole(shape: THREE.Shape, width: number, height: number, x: number, y: number): void {
  const points = arch(width, height).getPoints(18).reverse().map(point => new THREE.Vector2(point.x + x, point.y + y));
  shape.holes.push(new THREE.Path(points));
}

function extrusion(shape: THREE.Shape, depth: number): THREE.ExtrudeGeometry {
  return new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 14, steps: 1 });
}

function archTrim(mason: Mason, material: Surface, x: number, y: number, z: number,
  width: number, height: number, thickness: number): void {
  const outer = arch(width + thickness * 2, height + thickness);
  hole(outer, width, height, 0, 0);
  mason.add(extrusion(outer, 0.14), material, [x, y, z]);
  // Splayed voussoirs and a slightly proud keystone read as stone, not painted lines.
  const radius = width / 2 + thickness * 0.5;
  for (let i = 0; i < 9; i++) {
    const theta = i * Math.PI / 8;
    mason.box(material, [0.085, thickness * 1.2, 0.18],
      [x + Math.cos(theta) * radius, y + height - width / 2 + Math.sin(theta) * radius, z + 0.065],
      [0, 0, theta - Math.PI / 2]);
  }
  mason.box(material, [0.19, 0.27, 0.22], [x, y + height + 0.045, z + 0.07]);
}

function roofTileGeometry(): THREE.BufferGeometry {
  const positions: number[] = [], uvs: number[] = [], indices: number[] = [];
  for (let row = 0; row < 2; row++) {
    for (let col = 0; col <= 8; col++) {
      const angle = -Math.PI / 2 + col * Math.PI / 8;
      const radius = row === 0 ? 0.095 : 0.104;
      positions.push(Math.sin(angle) * radius, Math.cos(angle) * radius, row * 0.38);
      uvs.push(col / 8, row);
      if (row === 0 && col < 8) {
        indices.push(col, col + 9, col + 1, col + 1, col + 9, col + 10);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

export function createCourtyardModel(): CourtyardModel {
  const resources = new Resources();
  const root = new THREE.Group();
  root.name = 'Travessa_das_Mares_Original_Corner_Shop';
  root.userData = { units: 'metres', front: '+Z', design: 'Original Macanese courtyard study' };
  const parts: CourtyardPart[] = [];
  const builders: Mason[] = [];
  const random = randomSource(1709);
  const section = (name: string, offset: XYZ): Mason => {
    const node = new THREE.Group();
    node.name = name;
    root.add(node);
    parts.push({ node, offset: new THREE.Vector3(...offset) });
    const mason = new Mason(node, resources);
    builders.push(mason);
    return mason;
  };
  const surface = (name: string, color: THREE.ColorRepresentation,
    properties: THREE.MeshStandardMaterialParameters = {}): Surface => {
    const material = new THREE.MeshStandardMaterial({ color, roughness: 0.86, ...properties });
    material.name = name;
    resources.materials.add(material);
    return material;
  };
  const instances = (name: string, geometry: THREE.BufferGeometry, material: Surface,
    placements: Array<{ position: XYZ; rotation?: XYZ; scale?: XYZ; color?: THREE.Color }>, parent: THREE.Group): void => {
    resources.geometries.add(geometry);
    const mesh = new THREE.InstancedMesh(geometry, material, placements.length);
    mesh.name = name;
    const dummy = new THREE.Object3D();
    placements.forEach((placement, index) => {
      dummy.position.set(...placement.position);
      dummy.rotation.set(...(placement.rotation ?? [0, 0, 0]));
      dummy.scale.set(...(placement.scale ?? [1, 1, 1]));
      dummy.updateMatrix();
      mesh.setMatrixAt(index, dummy.matrix);
      if (placement.color) mesh.setColorAt(index, placement.color);
    });
    mesh.instanceMatrix.needsUpdate = true;
    if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mesh.computeBoundingSphere();
    parent.add(mesh);
    // InstancedMesh owns GPU buffers in addition to its shared geometry/material.
    instanceMeshes.push(mesh);
  };
  const instanceMeshes: THREE.InstancedMesh[] = [];
  const dispose = (): void => {
    instanceMeshes.forEach(mesh => mesh.dispose());
    instanceMeshes.length = 0;
    resources.dispose();
    root.clear();
  };

  try {
    const plaster = canvasTexture(resources, 256, (context, size) => {
      context.fillStyle = '#e1dfd2';
      context.fillRect(0, 0, size, size);
      for (let i = 0; i < 12000; i++) {
        const value = 90 + Math.floor(random() * 120);
        context.fillStyle = `rgba(${value},${value},${value - 8},${0.025 + random() * 0.07})`;
        context.fillRect(random() * size, random() * size, 1 + random() * 3, 1 + random() * 2);
      }
      for (let i = 0; i < 32; i++) {
        context.fillStyle = 'rgba(98,101,83,0.055)';
        context.beginPath();
        context.ellipse(random() * size, random() * size, 4 + random() * 17, 10 + random() * 30, 0, 0, Math.PI * 2);
        context.fill();
      }
    });
    plaster.repeat.set(0.7, 0.7);
    const mosaic = canvasTexture(resources, 1024, (context, size) => {
      context.fillStyle = '#737970';
      context.fillRect(0, 0, size, size);
      const cols = 96, rows = 88, cw = size / cols, ch = size / rows;
      for (let row = 0; row < rows; row++) {
        for (let col = -1; col <= cols; col++) {
          const u = (col + (row % 2) * 0.5) / cols;
          const v = row / rows;
          const wave = Math.sin(u * Math.PI * 6 + Math.sin(v * Math.PI * 4) * 1.15);
          const dark = Math.abs(Math.sin(v * Math.PI * 8 + wave * 1.5)) < 0.38;
          const shade = Math.floor(random() * 23);
          context.fillStyle = dark ? `rgb(${59 + shade},${67 + shade},${66 + shade})` : `rgb(${161 + shade},${162 + shade},${146 + shade})`;
          const x = u * size, y = row * ch;
          context.beginPath();
          context.moveTo(x + 1.1, y + 1.0);
          context.lineTo(x + cw - 0.7, y + 0.8 + random());
          context.lineTo(x + cw - 1, y + ch - 1.1);
          context.lineTo(x + 0.5 + random(), y + ch - 0.7);
          context.closePath();
          context.fill();
        }
      }
    });
    mosaic.name = 'Hand_laid_wave_calcada';
    const signTexture = canvasTexture(resources, 512, (context, size) => {
      context.fillStyle = '#244b44';
      context.fillRect(0, 0, size, size);
      context.strokeStyle = '#c8b27f';
      context.lineWidth = 6;
      context.strokeRect(16, 130, 480, 252);
      context.fillStyle = '#e2d5ab';
      context.textAlign = 'center';
      // Built-in serif only; no font request or external asset is made.
      context.font = '42px Georgia, serif';
      context.fillText('CASA DAS MARÉS', 256, 231);
      context.font = '23px Georgia, serif';
      context.fillText('CHÁ  ·  MERCEARIA', 256, 291);
      context.font = '19px Georgia, serif';
      context.fillText('EST. 1926', 256, 337);
    });
    signTexture.wrapS = signTexture.wrapT = THREE.ClampToEdgeWrapping;
    const sage = surface('Weathered_sage_stucco', '#8eac94', { map: plaster, bumpMap: plaster, bumpScale: 0.035 });
    const tan = surface('Ochre_lime_stucco', '#c7b38e', { map: plaster, bumpMap: plaster, bumpScale: 0.025 });
    const cream = surface('Warm_limestone_cornice', '#ddcfb0', { map: plaster, bumpScale: 0.015 });
    const stone = surface('Granite_foundation', '#767c74', { map: plaster });
    const ground = surface('Damp_wave_mosaic', '#ffffff', { map: mosaic, roughness: 0.5, bumpMap: mosaic, bumpScale: 0.018 });
    const edgeStone = surface('Cut_basalt_plinth', '#414f51');
    const wood = surface('Aged_walnut_joinery', '#523c2b', { roughness: 0.78 });
    const woodLight = surface('Worn_wood_edges', '#8c6e48');
    const shutter = surface('Bottle_green_shutters', '#28544b');
    const iron = surface('Blackened_iron', '#263733', { metalness: 0.65, roughness: 0.44 });
    const brass = surface('Dull_brass', '#af8850', { metalness: 0.65, roughness: 0.48 });
    const glow = surface('Amber_window_glass', '#c9a66e', { emissive: '#e4a555', emissiveIntensity: 0.6, roughness: 0.48 });
    const lampGlow = surface('Lantern_opal', '#ffe1a0', { emissive: '#ffb64e', emissiveIntensity: 2.3, roughness: 0.35 });
    const dark = surface('Interior_shadow', '#242d29');
    const tile = surface('Oxide_barrel_tiles', '#ffffff', { roughness: 0.85, side: THREE.DoubleSide });
    const roofUnder = surface('Terracotta_underroof', '#673f35');
    const redCanvas = surface('Faded_oxblood_canvas', '#a25b4e', { roughness: 1, side: THREE.DoubleSide });
    const paleCanvas = surface('Unbleached_canvas', '#d3c5a7', { roughness: 1, side: THREE.DoubleSide });
    const ceramic = surface('Blue_glazed_ceramic', '#536d78', { roughness: 0.3, metalness: 0.12 });
    const clay = surface('Worn_terracotta_pots', '#9b6551');
    const foliage = surface('Bougainvillea_leaf', '#ffffff', { side: THREE.DoubleSide });
    const flower = surface('Bougainvillea_bracts', '#ffffff', { side: THREE.DoubleSide, roughness: 0.93 });
    const soil = surface('Potting_soil', '#373b29');
    const sign = surface('Painted_shop_sign', '#ffffff', { map: signTexture });

    const paving = section('01_Calcada_and_granite_steps', [0, -0.45, 0]);
    paving.box(edgeStone, [11.8, 0.34, 10.0], [0, -0.2, 0.45]);
    paving.box(ground, [11.65, 0.08, 9.85], [0, 0.005, 0.45]);
    // Narrow raised apron and real steps establish believable ankle/door scale.
    paving.box(stone, [6.55, 0.16, 0.7], [0, 0.12, 1.85]);
    paving.box(cream, [1.5, 0.10, 0.4], [1.65, 0.10, 2.28]);
    paving.box(stone, [0.65, 0.16, 4.45], [3.2, 0.12, -0.45]);
    for (let z = -3.9; z < 5.15; z += 0.55) {
      paving.box(stone, [0.16, 0.1, 0.51], [5.15, 0.06, z]);
    }
    for (let x = -5.5; x < 5.2; x += 0.55) {
      paving.box(stone, [0.51, 0.1, 0.16], [x, 0.06, 4.75]);
    }
    // A small iron drain and two brass evidence-like details, with no game state.
    paving.box(iron, [0.7, 0.025, 0.32], [3.87, 0.06, 2.85]);
    for (let x = 3.57; x < 4.2; x += 0.085) paving.box(edgeStone, [0.025, 0.03, 0.27], [x, 0.077, 2.85]);

    const front = section('02_Sage_front_arch_wall_420mm', [0, 0, 0.9]);
    const frontShape = new THREE.Shape();
    frontShape.moveTo(-3, 0.22); frontShape.lineTo(3, 0.22);
    frontShape.lineTo(3, 6.05); frontShape.lineTo(-3, 6.05); frontShape.closePath();
    hole(frontShape, 2.10, 2.45, -1.26, 0.43);
    hole(frontShape, 1.23, 2.53, 1.68, 0.24);
    for (const x of [-1.94, 0, 1.94]) hole(frontShape, 0.96, 1.73, x, 3.78);
    front.add(extrusion(frontShape, 0.42), sage, [0, 0, 1.28]);
    archTrim(front, cream, -1.26, 0.43, 1.72, 2.10, 2.45, 0.15);
    archTrim(front, cream, 1.68, 0.24, 1.72, 1.23, 2.53, 0.15);
    for (const x of [-1.94, 0, 1.94]) {
      archTrim(front, cream, x, 3.78, 1.72, 0.96, 1.73, 0.115);
      front.box(cream, [1.45, 0.12, 0.35], [x, 3.76, 1.75]);
    }
    for (const x of [-2.91, 2.91]) {
      front.box(cream, [0.22, 5.83, 0.16], [x, 3.14, 1.76]);
      for (let y = 0.4; y < 6; y += 0.34) front.box(cream, [0.33, 0.11, 0.20], [x, y, 1.78]);
    }
    for (const [y, depth, height] of [[3.18, 0.58, 0.15], [3.37, 0.65, 0.11], [5.9, 0.62, 0.16], [6.08, 0.79, 0.16]] as const) {
      front.box(cream, [6.32, height, depth], [0, y, 1.54]);
    }
    // Low salts, chipped render and damp footings are modelled patches.
    for (const x of [-2.7, 0.1, 2.77]) front.box(stone, [0.24, 0.22, 0.06], [x, 0.36, 1.72]);

    const sides = section('03_Ochre_side_and_rear_masonry', [0.85, 0, -0.45]);
    const sideShape = new THREE.Shape();
    sideShape.moveTo(-2.2, 0.22); sideShape.lineTo(2.2, 0.22);
    sideShape.lineTo(2.2, 6.05); sideShape.lineTo(-2.2, 6.05); sideShape.closePath();
    for (const u of [-1.03, 1.03]) {
      hole(sideShape, 0.9, 1.7, u, 3.8);
      hole(sideShape, 0.9, 1.55, u, 1.05);
    }
    sides.add(extrusion(sideShape, 0.4), tan, [2.6, 0, -0.5], [0, Math.PI / 2, 0]);
    sides.box(tan, [0.4, 5.83, 4.4], [-2.8, 3.135, -0.5]);
    sides.box(tan, [6, 5.83, 0.4], [0, 3.135, -2.5]);
    for (const x of [-2.8, 2.8]) {
      sides.box(stone, [0.45, 0.36, 4.48], [x, 0.4, -0.5]);
      for (const y of [3.2, 5.93, 6.1]) sides.box(cream, [0.62, 0.13, 4.68], [x, y, -0.5]);
    }
    sides.box(stone, [6.1, 0.36, 0.43], [0, 0.4, -2.54]);
    for (const y of [3.2, 5.93, 6.1]) sides.box(cream, [6.35, 0.13, 0.65], [0, y, -2.54]);
    // Back door, utility conduit and clerestory give the reverse view a finished elevation.
    sides.box(wood, [1.05, 2.25, 0.10], [-1.55, 1.34, -2.76]);
    for (const x of [-2.14, -0.96]) sides.box(cream, [0.11, 2.4, 0.18], [x, 1.4, -2.78]);
    sides.box(cream, [1.3, 0.15, 0.2], [-1.55, 2.62, -2.78]);
    sides.box(iron, [0.3, 0.035, 0.07], [-1.3, 1.25, -2.85]);
    for (const x of [-1.6, 1.5]) {
      sides.box(cream, [1.2, 1, 0.12], [x, 4.75, -2.75]);
      sides.box(shutter, [1.01, 0.8, 0.10], [x, 4.75, -2.84]);
      for (let y = 4.42; y < 5.12; y += 0.09) sides.box(woodLight, [0.87, 0.022, 0.025], [x, y, -2.9]);
    }
    sides.rod(iron, [2.35, 0.26, -2.84], [2.35, 6.12, -2.84], 0.055);
    for (const y of [0.8, 2.5, 4.8]) sides.box(iron, [0.19, 0.06, 0.08], [2.35, y, -2.85]);

    const interior = section('04_Shop_recess_and_upper_floor', [0, 0.18, 0]);
    interior.box(wood, [5.2, 0.15, 3.6], [0, 0.29, -0.48]);
    interior.box(dark, [5.18, 0.16, 3.6], [0, 3.43, -0.48]);
    interior.box(dark, [5.18, 0.12, 3.6], [0, 5.85, -0.48]);
    // The shop window sits 36cm behind the exterior arch, with shelves in front.
    interior.add(extrusion(arch(2.03, 2.4), 0.035), glow, [-1.26, 0.45, 1.16]);
    for (const x of [-2.24, -1.26, -0.28]) interior.box(wood, [0.075, 2.08, 0.17], [x, 1.49, 1.38]);
    for (const y of [0.49, 1.02, 1.65, 2.12]) interior.box(wood, [2.03, 0.065, 0.25], [-1.26, y, 1.42]);
    interior.box(wood, [2.0, 0.43, 0.25], [-1.26, 0.66, 1.48]);
    for (let i = 0; i < 12; i++) {
      const x = -2.08 + (i % 6) * 0.33;
      const y = i < 6 ? 1.12 : 1.77;
      const mat = i % 3 === 0 ? ceramic : i % 3 === 1 ? clay : cream;
      interior.add(new THREE.CylinderGeometry(0.065, 0.08, 0.18 + (i % 3) * 0.025, 8), mat, [x, y, 1.49]);
      interior.add(new THREE.CylinderGeometry(0.07, 0.07, 0.035, 8), brass, [x, y + 0.11, 1.49]);
    }
    interior.add(extrusion(arch(1.18, 2.48), 0.11), wood, [1.68, 0.26, 1.37]);
    for (const x of [1.39, 1.96]) {
      interior.box(woodLight, [0.43, 1.72, 0.035], [x, 1.24, 1.50]);
      interior.box(wood, [0.31, 1.55, 0.04], [x, 1.24, 1.525]);
    }
    const fan = new THREE.Shape();
    fan.moveTo(-0.51, 0); fan.absarc(0, 0, 0.51, Math.PI, 0, true); fan.closePath();
    interior.add(extrusion(fan, 0.035), glow, [1.68, 2.14, 1.52]);
    for (const angle of [0.35, 0.8, Math.PI / 2, 2.34, 2.79]) {
      interior.rod(wood, [1.68, 2.14, 1.57], [1.68 + Math.cos(angle) * 0.49, 2.14 + Math.sin(angle) * 0.49, 1.57], 0.018);
    }
    interior.add(new THREE.TorusGeometry(0.065, 0.013, 6, 14), brass, [1.42, 1.31, 1.59]);
    for (const x of [-1.94, 0, 1.94]) {
      interior.add(extrusion(arch(0.93, 1.69), 0.04), glow, [x, 3.8, 1.40]);
      interior.box(wood, [0.055, 1.6, 0.13], [x, 4.58, 1.48]);
      for (const y of [4.22, 4.69, 5.04]) interior.box(wood, [0.9, 0.045, 0.11], [x, y, 1.49]);
    }

    const shutters = section('05_Louvred_shutters_and_side_windows', [0.42, 0.2, 0.65]);
    for (const x of [-1.94, 0, 1.94]) {
      for (const direction of [-1, 1]) {
        const center = x + direction * 0.73;
        const yaw = direction * -0.28;
        const panel = new THREE.Group();
        const panelMason = new Mason(panel, resources);
        panelMason.box(shutter, [0.45, 1.34, 0.055], [0, 4.46, 0]);
        for (const px of [-0.205, 0.205]) panelMason.box(shutter, [0.055, 1.43, 0.095], [px, 4.46, 0.035]);
        for (const y of [3.77, 5.15]) panelMason.box(shutter, [0.45, 0.07, 0.10], [0, y, 0.035]);
        for (let y = 3.89; y < 5.12; y += 0.105) panelMason.box(shutter, [0.35, 0.055, 0.1], [0, y, 0.07], [-0.36, 0, 0]);
        panelMason.box(iron, [0.21, 0.035, 0.03], [0, 4.39, 0.11]);
        panelMason.finish();
        // Bake the open leaf transform into the shared shutters batch.
        panel.updateMatrixWorld(true);
        panel.children.forEach(child => {
          const mesh = child as THREE.Mesh<THREE.BufferGeometry, Surface>;
          shutters.add(mesh.geometry.clone(), mesh.material, [center, 0, 1.84], [0, yaw, 0]);
          mesh.geometry.dispose();
          resources.geometries.delete(mesh.geometry);
        });
      }
    }
    for (const z of [-1.53, 0.53]) {
      for (const y of [1.05, 3.8]) {
        const height = y < 2 ? 1.55 : 1.7;
        const sideWindow = new THREE.Group();
        const windowMason = new Mason(sideWindow, resources);
        archTrim(windowMason, cream, 0, y, 0, 0.90, height, 0.12);
        windowMason.add(extrusion(arch(0.87, height - 0.025), 0.035), glow, [0, y + 0.01, -0.22]);
        windowMason.box(wood, [0.045, height - 0.2, 0.09], [0, y + height / 2 - 0.08, -0.09]);
        for (let h = y + 0.38; h < y + height - 0.2; h += 0.38) windowMason.box(wood, [0.87, 0.04, 0.09], [0, h, -0.09]);
        for (const direction of [-1, 1]) {
          windowMason.box(shutter, [0.32, height - 0.23, 0.08], [direction * 0.68, y + (height - 0.23) / 2, 0.07]);
          for (let h = y + 0.1; h < y + height - 0.25; h += 0.11) windowMason.box(shutter, [0.28, 0.045, 0.12], [direction * 0.68, h, 0.12], [-0.3, 0, 0]);
        }
        windowMason.finish();
        sideWindow.children.forEach(child => {
          const mesh = child as THREE.Mesh<THREE.BufferGeometry, Surface>;
          shutters.add(mesh.geometry.clone(), mesh.material, [3.02, 0, z], [0, Math.PI / 2, 0]);
          mesh.geometry.dispose();
          resources.geometries.delete(mesh.geometry);
        });
      }
    }

    const balcony = section('06_Projecting_iron_balcony', [0, 0.6, 1.25]);
    balcony.box(cream, [5.25, 0.18, 1.0], [0, 3.56, 2.05]);
    balcony.box(stone, [5.31, 0.08, 1.03], [0, 3.48, 2.05]);
    for (const x of [-2.1, -0.75, 0.75, 2.1]) {
      balcony.box(cream, [0.17, 0.45, 0.55], [x, 3.25, 1.87], [-0.4, 0, 0]);
    }
    for (const y of [3.72, 4.45]) {
      balcony.box(iron, [5.25, 0.05, 0.045], [0, y, 2.52]);
      for (const x of [-2.6, 2.6]) balcony.box(iron, [0.045, 0.05, 0.92], [x, y, 2.08]);
    }
    for (let x = -2.55; x <= 2.6; x += 0.23) {
      balcony.box(iron, [0.025, 0.75, 0.025], [x, 4.08, 2.52]);
      if (Math.round((x + 2.55) / 0.23) % 2 === 0) {
        balcony.add(new THREE.TorusGeometry(0.085, 0.011, 5, 14), iron, [x + 0.11, 4.12, 2.52], [0, 0, 0], [1, 1.8, 1]);
      }
    }
    for (const x of [-2.6, 2.6]) {
      for (const z of [1.7, 1.97, 2.24, 2.5]) balcony.box(iron, [0.03, 0.75, 0.03], [x, 4.08, z]);
      balcony.add(new THREE.SphereGeometry(0.065, 8, 6), brass, [x, 4.5, 2.52]);
    }

    const awning = section('07_Striped_scalloped_canopy', [0, 0.1, 1.8]);
    for (let stripe = 0; stripe < 10; stripe++) {
      const shape = new THREE.Shape();
      // Cross-section: wall top to a bowed, projecting 1.3m cloth canopy.
      shape.moveTo(0, 0); shape.quadraticCurveTo(0.45, -0.04, 1.28, -0.43);
      shape.lineTo(1.28, -0.47); shape.quadraticCurveTo(0.45, -0.08, 0, -0.04); shape.closePath();
      const cloth = stripe % 2 ? paleCanvas : redCanvas;
      awning.add(extrusion(shape, 0.29), cloth, [-2.42 + stripe * 0.29, 3.06, 1.75], [0, -Math.PI / 2, 0]);
      const scallop = new THREE.Shape();
      scallop.moveTo(-0.145, 0); scallop.lineTo(0.145, 0); scallop.lineTo(0.145, -0.14);
      scallop.quadraticCurveTo(0, -0.30, -0.145, -0.14); scallop.closePath();
      awning.add(extrusion(scallop, 0.035), cloth, [-2.565 + stripe * 0.29, 2.65, 3.025]);
    }
    awning.rod(iron, [-2.75, 2.66, 3.04], [0.2, 2.66, 3.04], 0.022);
    for (const x of [-2.65, 0.12]) awning.rod(iron, [x, 2.0, 1.78], [x, 2.64, 2.99], 0.025);

    const roof = section('08_Hipped_roof_and_individual_barrel_tiles', [0, 1.8, -0.3]);
    const roofPoints = [
      [-3.35, 6.24, 2.12], [3.35, 6.24, 2.12], [2.25, 7.35, -0.5], [-2.25, 7.35, -0.5],
      [3.35, 6.24, -3.12], [-3.35, 6.24, -3.12],
    ];
    const under = new THREE.BufferGeometry();
    under.setAttribute('position', new THREE.Float32BufferAttribute(roofPoints.flat(), 3));
    under.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 1, 1, 0, 0, 0], 2));
    under.setIndex([0, 1, 2, 0, 2, 3, 4, 5, 3, 4, 3, 2, 1, 4, 2, 5, 0, 3]);
    under.computeVertexNormals();
    roof.add(under, roofUnder);
    const tilePlacements: Array<{ position: XYZ; rotation: XYZ; color: THREE.Color }> = [];
    const tileColor = (): THREE.Color => new THREE.Color().setHSL(0.025 + random() * 0.025, 0.38 + random() * 0.18, 0.26 + random() * 0.13).convertSRGBToLinear();
    const slope = Math.atan2(1.11, 2.62);
    for (const direction of [1, -1]) {
      for (let row = 0; row < 9; row++) {
        const travel = row * 0.32;
        const fraction = travel / Math.hypot(1.11, 2.62);
        const maxX = 2.25 + 1.1 * fraction;
        for (let x = -maxX + 0.10; x < maxX - 0.03; x += 0.187) {
          tilePlacements.push({ position: [x, 7.36 - Math.sin(slope) * travel, -0.5 + direction * Math.cos(slope) * travel],
            rotation: [direction === 1 ? slope : -slope, direction === 1 ? 0 : Math.PI, 0], color: tileColor() });
        }
      }
    }
    // Hip ends are tiled too: not two flat red triangles in side elevation.
    const hipSlope = Math.atan2(1.11, 1.1);
    for (const direction of [-1, 1]) {
      for (let row = 1; row <= 5; row++) {
        const travel = row * 0.27, fraction = travel / Math.hypot(1.11, 1.1);
        const maxZ = 2.62 * fraction;
        for (let z = -maxZ + 0.1; z < maxZ; z += 0.19) {
          const rotation = new THREE.Euler().setFromQuaternion(
            new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), direction * Math.PI / 2)
              .multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), hipSlope)));
          tilePlacements.push({ position: [direction * (2.25 + Math.cos(hipSlope) * travel), 7.36 - Math.sin(hipSlope) * travel, z - 0.5],
            rotation: [rotation.x, rotation.y, rotation.z], color: tileColor() });
        }
      }
    }
    instances('Instanced_handmade_barrel_tiles', roofTileGeometry(), tile, tilePlacements, roof.node);
    const ridgePlacements: Array<{ position: XYZ; rotation: XYZ; scale: XYZ; color: THREE.Color }> = [];
    for (let x = -2.42; x < 2.4; x += 0.32) ridgePlacements.push({ position: [x, 7.39, -0.5], rotation: [0, Math.PI / 2, 0], scale: [1.3, 1.3, 1], color: tileColor() });
    instances('Instanced_ridge_caps', roofTileGeometry(), tile, ridgePlacements, roof.node);
    // Horizontal eaves have volume and continuous cream fascia.
    for (const z of [-3.02, 2.02]) roof.box(cream, [6.65, 0.14, 0.18], [0, 6.2, z]);
    for (const x of [-3.24, 3.24]) roof.box(cream, [0.18, 0.14, 5.12], [x, 6.2, -0.5]);

    const props = section('09_Ceramic_pots_bench_and_shop_sign', [-0.65, 0, 0.85]);
    const pot = (x: number, z: number, radius: number, height: number, material: Surface): void => {
      const profile = [new THREE.Vector2(radius * 0.58, 0), new THREE.Vector2(radius * 0.65, height * 0.06),
        new THREE.Vector2(radius, height * 0.72), new THREE.Vector2(radius * 1.02, height * 0.92),
        new THREE.Vector2(radius * 0.94, height), new THREE.Vector2(radius * 0.82, height),
        new THREE.Vector2(radius * 0.78, height * 0.79)];
      props.add(new THREE.LatheGeometry(profile, 14), material, [x, 0.09, z]);
      props.add(new THREE.CylinderGeometry(radius * 0.80, radius * 0.80, 0.025, 14), soil, [x, height * 0.83 + 0.09, z]);
      props.add(new THREE.TorusGeometry(radius * 0.99, 0.023, 5, 18), cream, [x, height * 0.91 + 0.09, z], [Math.PI / 2, 0, 0]);
    };
    pot(-3.64, 2.0, 0.29, 0.68, ceramic);
    pot(2.72, 2.9, 0.25, 0.54, clay);
    pot(3.65, -1.5, 0.30, 0.68, ceramic);
    // Bench: seat at 46cm, rather than a toy-scale block.
    for (let z = -0.17; z <= 0.2; z += 0.09) props.box(woodLight, [1.75, 0.055, 0.075], [4.12, 0.46, 0.38 + z]);
    for (const y of [0.72, 0.88, 1.04]) props.box(wood, [1.75, 0.11, 0.055], [4.12, y, 0.04]);
    for (const x of [3.45, 4.79]) {
      props.rod(iron, [x, 0.10, 0.17], [x, 1.1, 0.04], 0.035);
      props.rod(iron, [x, 0.10, 0.65], [x, 0.58, 0.53], 0.035);
      props.rod(iron, [x, 0.65, 0.07], [x, 0.65, 0.64], 0.035);
    }
    props.box(wood, [1.94, 0.6, 0.14], [-1.23, 3.31, 1.92]);
    props.box(sign, [1.82, 0.53, 0.025], [-1.23, 3.31, 2.005]);
    // Original ceramic street plaque; abstract tiles avoid depending on CJK fonts.
    for (let x = 0; x < 4; x++) for (let y = 0; y < 2; y++) {
      props.box(x % 2 === y ? ceramic : cream, [0.14, 0.14, 0.035], [2.5 + x * 0.15, 2.93 + y * 0.15, 1.83]);
    }
    props.box(wood, [0.43, 0.08, 0.32], [0.8, 0.11, 3.74], [0, 0.18, 0]);
    props.box(cream, [0.27, 0.013, 0.19], [0.8, 0.159, 3.74], [0, 0.18, 0]);

    const greenery = section('10_Bougainvillea_and_balcony_planters', [-0.35, 0.5, 0.9]);
    for (const x of [-1.8, 1.78]) {
      greenery.box(clay, [0.8, 0.26, 0.28], [x, 3.77, 2.49]);
      greenery.box(soil, [0.7, 0.035, 0.21], [x, 3.91, 2.49]);
    }
    greenery.rod(wood, [-3.64, 0.6, 2.0], [-3.33, 2.2, 1.9], 0.035);
    greenery.rod(wood, [-3.33, 2.2, 1.9], [-2.85, 3.4, 1.93], 0.028);
    const leaves: Array<{ position: XYZ; rotation: XYZ; scale: XYZ; color: THREE.Color }> = [];
    const flowers: Array<{ position: XYZ; rotation: XYZ; scale: XYZ; color: THREE.Color }> = [];
    const cluster = (center: XYZ, spread: XYZ, count: number, blossom: boolean): void => {
      for (let i = 0; i < count; i++) {
        const angle = random() * Math.PI * 2, r = Math.sqrt(random());
        const x = center[0] + Math.cos(angle) * spread[0] * r;
        const z = center[2] + Math.sin(angle) * spread[2] * r;
        const y = center[1] + (random() - 0.5) * spread[1];
        leaves.push({ position: [x, y, z], rotation: [random() * 2, angle, random() * 3],
          scale: [0.07 + random() * 0.05, 0.13 + random() * 0.065, 0.045],
          color: new THREE.Color().setHSL(0.26 + random() * 0.12, 0.25 + random() * 0.22, 0.24 + random() * 0.14).convertSRGBToLinear() });
        if (blossom && i % 2 === 0) {
          for (let petal = 0; petal < 3; petal++) flowers.push({
            position: [x + Math.cos(petal * 2.1) * 0.035, y + 0.035, z + Math.sin(petal * 2.1) * 0.035],
            rotation: [random(), petal * 2.1, random()], scale: [0.065, 0.075, 0.025],
            color: new THREE.Color().setHSL(0.92 + random() * 0.055, 0.50 + random() * 0.18, 0.40 + random() * 0.18).convertSRGBToLinear() });
        }
      }
    };
    cluster([-3.53, 1.23, 2.0], [0.45, 0.9, 0.4], 80, true);
    cluster([-3.13, 2.36, 1.94], [0.48, 1.05, 0.24], 65, true);
    cluster([-2.75, 3.2, 1.92], [0.48, 0.55, 0.25], 55, true);
    cluster([2.72, 0.95, 2.9], [0.37, 0.5, 0.34], 65, false);
    cluster([3.65, 1.24, -1.5], [0.42, 0.7, 0.4], 70, true);
    for (const x of [-1.8, 1.78]) {
      cluster([x, 4.0, 2.55], [0.53, 0.38, 0.31], 70, true);
      cluster([x + 0.16, 3.65, 2.67], [0.21, 0.55, 0.18], 30, true);
    }
    instances('Instanced_waxy_leaves', new THREE.OctahedronGeometry(1, 0), foliage, leaves, greenery.node);
    instances('Instanced_papery_bougainvillea_bracts', new THREE.OctahedronGeometry(1, 0), flower, flowers, greenery.node);

    const lanterns = section('11_Warm_practical_lanterns', [0.5, 0.2, 0.9]);
    const lantern = (x: number, y: number, z: number, turn = 0): void => {
      const local = new THREE.Group();
      const builder = new Mason(local, resources);
      builder.box(iron, [0.13, 0.38, 0.08], [0, 0.22, 0]);
      builder.rod(iron, [0, 0.35, 0], [0, 0.35, 0.38], 0.025);
      builder.rod(iron, [0, 0.35, 0.38], [0, 0.22, 0.45], 0.025);
      builder.box(lampGlow, [0.20, 0.30, 0.20], [0, -0.02, 0.45]);
      for (const px of [-0.13, 0.13]) for (const pz of [0.32, 0.58]) {
        builder.rod(iron, [px, -0.2, pz], [px * 0.85, 0.17, 0.45 + (pz - 0.45) * 0.85], 0.015);
      }
      builder.add(new THREE.ConeGeometry(0.24, 0.18, 4), iron, [0, 0.24, 0.45], [0, Math.PI / 4, 0]);
      builder.box(iron, [0.29, 0.045, 0.29], [0, -0.21, 0.45]);
      builder.add(new THREE.SphereGeometry(0.045, 6, 5), brass, [0, 0.37, 0.45]);
      builder.finish();
      local.children.forEach(child => {
        const mesh = child as THREE.Mesh<THREE.BufferGeometry, Surface>;
        lanterns.add(mesh.geometry.clone(), mesh.material, [x, y, z], [0, turn, 0]);
        mesh.geometry.dispose();
        resources.geometries.delete(mesh.geometry);
      });
    };
    lantern(0.66, 2.47, 1.83);
    lantern(-2.73, 2.44, 1.83);
    lantern(3.05, 2.72, -0.48, Math.PI / 2);
    // Lights stay outside exportable model; these markers also follow exploded parts.
    const lampPositions: XYZ[] = [[0.66, 2.46, 2.3], [-2.73, 2.43, 2.3], [3.52, 2.71, -0.48]];
    lampPositions.forEach((position, index) => {
      const light = new THREE.PointLight('#ffbc70', index === 0 ? 6 : 4, 4.6, 2);
      light.name = `Practical_lantern_${index + 1}`;
      light.position.set(...position);
      light.castShadow = false;
      lanterns.node.add(light);
    });

    builders.forEach(builder => builder.finish());
    root.updateMatrixWorld(true);
    return { root, parts, dispose };
  } catch (error) {
    dispose();
    throw error;
  }
}
