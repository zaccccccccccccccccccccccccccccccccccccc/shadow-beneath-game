import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { createCourtyardModel, type CourtyardModel } from './courtyard-model';

export type CourtyardView = 'perspective' | 'front' | 'side' | 'back';

export interface CourtyardOptions {
  interactive?: boolean;
  onEnter?: () => void;
  onReady?: () => void;
  onError?: (error: unknown) => void;
}

export interface CourtyardHandle {
  destroy(): void;
  setView(view: CourtyardView): void;
  setExploded(value: boolean): void;
  enterDoor(open:()=>void): void;
  capturePng(): string;
  exportGLB(): Promise<Blob>;
  /** Mesh objects / full-model triangles / most recent render's actual draw calls. */
  getInfo(): { meshes: number; triangles: number; drawCalls: number };
}

/**
 * Self-contained visual study. Mount only when needed and destroy with the host gate.
 * Nothing is fetched: plaster, calcada, sign, roof tiles and vegetation are original.
 * The host owns its layout/fallback; this module only appends its absolute canvas.
 */
export function mountCourtyard(host: HTMLElement, options: CourtyardOptions = {}): CourtyardHandle {
  let renderer: THREE.WebGLRenderer | undefined;
  let model: CourtyardModel | undefined;
  let disposed = false;
  let failed = false;
  let ready = false;
  let view: CourtyardView = 'perspective';
  let frame = 0;
  let lastTime = 0;
  let inViewport = true;
  let hasSize = false;
  let explodeTarget = 0;
  let explodeAmount = 0;
  let dragPointer: number | null = null;
  let dragX = 0, dragY = 0;
  let orbit = 0, elevation = 0, zoom = 1;
  const pointer = new THREE.Vector2();
  const smoothedPointer = new THREE.Vector2();
  const modelBounds = new THREE.Box3();
  const framingCorner = new THREE.Vector3();
  const cleanup: Array<() => void> = [];
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  const coarse = window.matchMedia('(pointer: coarse)');
  let reducedMotion = motion.matches;
  const scene = new THREE.Scene();
  scene.background = new THREE.Color('#18262c');
  scene.fog = new THREE.Fog('#24363b', 23, 48);
  const perspective = new THREE.PerspectiveCamera(36, 1, 0.1, 90);
  const orthographic = new THREE.OrthographicCamera(-8, 8, 8, -8, 0.1, 90);
  const target = new THREE.Vector3(0, 3.05, 0.3);
  const door = new THREE.Vector3(1.68,1.45,1.52);
  const threshold = new THREE.Vector3(1.68,1.53,2.65);
  let passage: { start:number; open:()=>void } | undefined;
  let progress=0;
  let camera: THREE.Camera = perspective;
  const key = new THREE.DirectionalLight('#b5cbd8', 1.5);
  const fill = new THREE.HemisphereLight('#b9cddd', '#645747', 0.95);
  fill.name = 'Cool_moon_and_warm_street_bounce';
  key.name = 'Single_moon_shadow';
  key.position.set(-3, 11, 7);
  key.target.position.set(0, 2, 0);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  key.shadow.camera.left = -9;
  key.shadow.camera.right = 9;
  key.shadow.camera.top = 11;
  key.shadow.camera.bottom = -7;
  key.shadow.camera.near = 0.5;
  key.shadow.camera.far = 30;
  key.shadow.normalBias = 0.045;
  key.shadow.bias = -0.0002;
  key.shadow.radius = 3;
  scene.add(fill, key, key.target);
  const bounce = new THREE.DirectionalLight('#98aeb8', 0.5);
  bounce.name = 'Cool_courtyard_rim';
  bounce.position.set(-5, 6, -6);
  scene.add(bounce);

  const notifyError = (error: unknown): void => {
    // Consumer callbacks are never allowed to strand a live context/listener.
    try { options.onError?.(error); } catch (callbackError) { console.error(callbackError); }
  };

  function destroy(): void {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(frame);
    frame = 0;
    cleanup.splice(0).reverse().forEach(remove => remove());
    if (renderer) {
      const canvas = renderer.domElement;
      if (dragPointer !== null && canvas.hasPointerCapture(dragPointer)) canvas.releasePointerCapture(dragPointer);
      canvas.remove();
      key.shadow.map?.dispose();
      key.shadow.mapPass?.dispose();
      model?.dispose();
      model = undefined;
      scene.clear();
      renderer.renderLists.dispose();
      renderer.dispose();
      renderer.forceContextLoss();
      renderer = undefined;
    } else {
      model?.dispose();
      model = undefined;
      scene.clear();
    }
  }

  const fail = (error: unknown): void => {
    if (disposed) return;
    failed = true;
    destroy();
    notifyError(error);
  };

  function assertLive(): void {
    if (disposed || failed || !renderer || !model) throw new Error('Courtyard scene is unavailable or destroyed');
  }

  function updateCamera(): void {
    if (view !== 'perspective') {
      camera = orthographic;
      const halfHeight = Math.max(5.35, 6.6 / perspective.aspect) + explodeAmount * 1.8;
      orthographic.left = -halfHeight * perspective.aspect;
      orthographic.right = halfHeight * perspective.aspect;
      orthographic.top = halfHeight;
      orthographic.bottom = -halfHeight;
      orthographic.updateProjectionMatrix();
      const positions: Record<Exclude<CourtyardView, 'perspective'>, [number, number, number]> = {
        front: [0, 3.05, 24], side: [24, 3.05, 0.3], back: [0, 3.05, -24],
      };
      orthographic.position.set(...positions[view]);
      orthographic.lookAt(target);
      (scene.fog as THREE.Fog).near = 32;
      (scene.fog as THREE.Fog).far = 60;
      return;
    }
    camera = perspective;
    // Human-sized building, modest elevated street camera, restrained cursor drift.
    const yaw = 0.49 + orbit + (reducedMotion ? 0 : smoothedPointer.x * 0.045);
    const pitch = THREE.MathUtils.clamp(0.22 + elevation + (reducedMotion ? 0 : smoothedPointer.y * 0.02), 0.04, 0.75);
    const direction = new THREE.Vector3(Math.sin(yaw) * Math.cos(pitch), Math.sin(pitch), Math.cos(yaw) * Math.cos(pitch));
    const right = new THREE.Vector3(Math.cos(yaw), 0, -Math.sin(yaw));
    const up = new THREE.Vector3().crossVectors(direction, right);
    const tangent = Math.tan(THREE.MathUtils.degToRad(perspective.fov / 2));
    let distance = 15;
    // Fit the actual plinth corners as well as the roof, including narrow hosts.
    // Explicit viewer zoom can move closer; pointer parallax never crops the model.
    for (let corner = 0; corner < 8; corner++) {
      framingCorner.set(corner & 1 ? modelBounds.max.x : modelBounds.min.x,
        corner & 2 ? modelBounds.max.y : modelBounds.min.y,
        corner & 4 ? modelBounds.max.z : modelBounds.min.z).sub(target);
      distance = Math.max(distance, framingCorner.dot(direction) + Math.max(
        Math.abs(framingCorner.dot(right)) / (tangent * perspective.aspect),
        Math.abs(framingCorner.dot(up)) / tangent));
    }
    distance = (distance * 1.06 + explodeAmount * 2.8) * zoom;
    perspective.position.set(target.x + Math.sin(yaw) * Math.cos(pitch) * distance,
      target.y + Math.sin(pitch) * distance, target.z + Math.cos(yaw) * Math.cos(pitch) * distance);
    if(progress){
      perspective.position.lerp(threshold,progress);
      perspective.lookAt(target.clone().lerp(door,progress));
    } else perspective.lookAt(target);
    (scene.fog as THREE.Fog).near = distance + 5;
    (scene.fog as THREE.Fog).far = distance + 32;
    perspective.far = Math.max(90, distance + 30);
    perspective.updateProjectionMatrix();
  }

  const applyExploded = (): void => {
    model?.parts.forEach(part => part.node.position.copy(part.offset).multiplyScalar(explodeAmount));
  };

  function draw(): boolean {
    if (!renderer || disposed || !hasSize) return false;
    try {
      updateCamera();
      renderer.render(scene, camera);
      if (!ready) {
        ready = true;
        // Ready means an actual frame exists, not just a WebGL context.
        try { options.onReady?.(); } catch (error) { console.error(error); }
      }
      return true;
    } catch (error) {
      fail(error);
      return false;
    }
  }

  const canAnimate = (): boolean => !disposed && hasSize && inViewport && !document.hidden;

  function tick(time: number): void {
    frame = 0;
    if (!canAnimate()) { lastTime = 0; return; }
    const dt = lastTime ? Math.min(0.05, (time - lastTime) / 1000) : 1 / 60;
    lastTime = time;
    const blend = 1 - Math.exp(-dt * 7);
    if (reducedMotion) smoothedPointer.set(0, 0);
    else smoothedPointer.lerp(pointer, blend);
    explodeAmount = reducedMotion ? explodeTarget : THREE.MathUtils.lerp(explodeAmount, explodeTarget, blend);
    if (Math.abs(explodeTarget - explodeAmount) < 0.001) explodeAmount = explodeTarget;
    applyExploded();
    if(passage){
      const t=THREE.MathUtils.clamp((time-passage.start)/1100,0,1);
      progress=t*t*(3-2*t);
      if(t===1){
        const {open}=passage;
        passage=undefined;
        open();
        progress=0;
        invalidate();
        return;
      }
    }
    if (!draw()) return;
    const moving = !reducedMotion && view === 'perspective' && smoothedPointer.distanceToSquared(pointer) > 0.00001;
    if (passage || moving || explodeAmount !== explodeTarget) frame = requestAnimationFrame(tick);
    else lastTime = 0;
  }

  function invalidate(): void {
    if (canAnimate() && !frame) frame = requestAnimationFrame(tick);
  }

  function resize(): void {
    if (!renderer || disposed) return;
    const width = host.clientWidth, height = host.clientHeight;
    hasSize = width > 0 && height > 0;
    if (!hasSize) {
      cancelAnimationFrame(frame); frame = 0; lastTime = 0;
      return;
    }
    renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, coarse.matches || width < 720 ? 1.25 : 1.5));
    renderer.setSize(width, height, false);
    perspective.aspect = width / height;
    perspective.updateProjectionMatrix();
    // Same world-space datum and framing for all three orthographic elevations.
    const halfHeight = Math.max(5.35, 6.6 / perspective.aspect);
    orthographic.left = -halfHeight * perspective.aspect;
    orthographic.right = halfHeight * perspective.aspect;
    orthographic.top = halfHeight;
    orthographic.bottom = -halfHeight;
    orthographic.updateProjectionMatrix();
    invalidate();
  }

  const handle: CourtyardHandle = {
    destroy,
    setView(next): void {
      if (disposed) return;
      if (!['perspective', 'front', 'side', 'back'].includes(next)) return;
      view = next;
      pointer.set(0, 0); smoothedPointer.set(0, 0);
      invalidate();
    },
    setExploded(value): void {
      if (disposed) return;
      explodeTarget = value ? 1 : 0;
      if (reducedMotion) { explodeAmount = explodeTarget; applyExploded(); }
      invalidate();
    },
    enterDoor(open){
      if(passage)return;
      if(disposed || !model || reducedMotion || !canAnimate()){open();return;}
      view='perspective';
      explodeTarget=0;
      passage={start:performance.now(),open};
      invalidate();
    },
    capturePng(): string {
      assertLive();
      if (!hasSize) throw new Error('Courtyard host has no drawable size');
      // Rendering and readback in the same task avoids preserveDrawingBuffer's cost.
      if (!draw() || !renderer) throw new Error('Courtyard frame could not be captured');
      return renderer.domElement.toDataURL('image/png');
    },
    async exportGLB(): Promise<Blob> {
      assertLive();
      // Export a snapshot so toggling/destroying the viewer during export is safe.
      // Instance batches are flattened here for ordinary glTF compatibility.
      const snapshot = new THREE.Group();
      snapshot.name = 'Courtyard_segmented_model';
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Map<THREE.Material, THREE.Material>();
      const textures = new Map<THREE.Texture, THREE.Texture>();
      const cloneMaterial = (source: THREE.Material): THREE.Material => {
        const cached = materials.get(source);
        if (cached) return cached;
        const result = source.clone();
        for (const [key, value] of Object.entries(result)) {
          if (!(value instanceof THREE.Texture)) continue;
          let copy = textures.get(value);
          if (!copy) { copy = value.clone(); textures.set(value, copy); }
          (result as unknown as Record<string, unknown>)[key] = copy;
        }
        materials.set(source, result);
        return result;
      };
      const sourceRoot = model!.root;
      try {
        // Baseline assembly is exported even if the viewer is exploded.
        for (const sourcePart of sourceRoot.children) {
          const part = new THREE.Group();
          part.name = sourcePart.name;
          snapshot.add(part);
          sourcePart.traverse(object => {
            if (!(object instanceof THREE.Mesh)) return;
            const source = object;
            const materialList = Array.isArray(source.material) ? source.material : [source.material];
            if (source instanceof THREE.InstancedMesh) {
              // Bake the batch into a single named mesh, retaining per-instance
              // colour as vertex colour without thousands of glTF materials/nodes.
              const pieces: THREE.BufferGeometry[] = [];
              const matrix = new THREE.Matrix4();
              const instanceColor = new THREE.Color();
              try {
                for (let i = 0; i < source.count; i++) {
                  source.getMatrixAt(i, matrix);
                  const piece = source.geometry.clone().applyMatrix4(matrix);
                  pieces.push(piece);
                  if (source.instanceColor) {
                    source.getColorAt(i, instanceColor);
                    const colors = new Float32Array(piece.getAttribute('position').count * 3);
                    for (let vertex = 0; vertex < colors.length; vertex += 3) {
                      colors[vertex] = instanceColor.r;
                      colors[vertex + 1] = instanceColor.g;
                      colors[vertex + 2] = instanceColor.b;
                    }
                    piece.setAttribute('color', new THREE.BufferAttribute(colors, 3));
                  }
                }
                const geometry = mergeGeometries(pieces, false);
                if (!geometry) throw new Error(`Unable to export ${source.name}`);
                geometries.add(geometry);
                const batchMaterials = materialList.map(material => {
                  const result = cloneMaterial(material) as THREE.MeshStandardMaterial;
                  result.vertexColors = !!source.instanceColor;
                  return result;
                });
                const mesh = new THREE.Mesh(geometry, batchMaterials.length === 1 ? batchMaterials[0] : batchMaterials);
                mesh.name = source.name;
                mesh.position.copy(source.position); mesh.quaternion.copy(source.quaternion); mesh.scale.copy(source.scale);
                part.add(mesh);
              } finally {
                pieces.forEach(piece => piece.dispose());
              }
            } else {
              const geometry = source.geometry.clone(); geometries.add(geometry);
              const mesh = new THREE.Mesh(geometry, materialList.length === 1 ? cloneMaterial(materialList[0]) : materialList.map(cloneMaterial));
              mesh.name = source.name;
              mesh.position.copy(source.position); mesh.quaternion.copy(source.quaternion); mesh.scale.copy(source.scale);
              part.add(mesh);
            }
          });
        }
        const { GLTFExporter } = await import('three/addons/exporters/GLTFExporter.js');
        const result = await new GLTFExporter().parseAsync(snapshot, { binary: true, onlyVisible: true, maxTextureSize: 1024 });
        if (!(result instanceof ArrayBuffer)) throw new Error('Courtyard exporter returned a non-binary asset');
        return new Blob([result], { type: 'model/gltf-binary' });
      } finally {
        geometries.forEach(geometry => geometry.dispose());
        new Set(materials.values()).forEach(material => material.dispose());
        textures.forEach(texture => texture.dispose());
        snapshot.clear();
      }
    },
    getInfo(): { meshes: number; triangles: number; drawCalls: number } {
      let meshes = 0, triangles = 0;
      model?.root.traverse(object => {
        if (!(object instanceof THREE.Mesh)) return;
        meshes++;
        const count = object.geometry.index?.count ?? object.geometry.getAttribute('position').count;
        triangles += count / 3 * (object instanceof THREE.InstancedMesh ? object.count : 1);
      });
      return { meshes, triangles, drawCalls: renderer?.info.render.calls ?? 0 };
    },
  };

  try {
    renderer = new THREE.WebGLRenderer({ alpha: false, antialias: true, powerPreference: 'low-power' });
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 1.05;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    const canvas = renderer.domElement;
    canvas.className = 'courtyard-scene-canvas';
    canvas.setAttribute('aria-label', 'Three-dimensional Macanese corner shop courtyard');
    canvas.setAttribute('role', 'img');
    canvas.style.cssText = `position:absolute;inset:0;width:100%;height:100%;display:block;${options.interactive ? 'touch-action:none;cursor:grab;' : 'pointer-events:none;'}`;
    // Append only after the full model has built successfully; fallback DOM survives.
    model = createCourtyardModel();
    modelBounds.setFromObject(model.root);
    scene.add(model.root);
    host.append(canvas);
    const listen = <K extends keyof HTMLElementEventMap>(element: HTMLElement, type: K,
      listener: (event: HTMLElementEventMap[K]) => void, listenerOptions?: AddEventListenerOptions): void => {
      element.addEventListener(type, listener, listenerOptions);
      cleanup.push(() => element.removeEventListener(type, listener, listenerOptions));
    };
    const updatePointer = (event: PointerEvent): void => {
      if (!event.isPrimary || view !== 'perspective') return;
      if (options.interactive && dragPointer === event.pointerId) {
        orbit -= (event.clientX - dragX) * 0.006;
        elevation = THREE.MathUtils.clamp(elevation + (event.clientY - dragY) * 0.004, -0.16, 0.48);
        dragX = event.clientX; dragY = event.clientY;
      } else if (!reducedMotion && event.pointerType !== 'touch') {
        const rect = host.getBoundingClientRect();
        pointer.set(THREE.MathUtils.clamp((event.clientX - rect.left) / Math.max(1, rect.width) * 2 - 1, -1, 1),
          THREE.MathUtils.clamp((event.clientY - rect.top) / Math.max(1, rect.height) * 2 - 1, -1, 1));
      }
      invalidate();
    };
    listen(host, 'pointermove', updatePointer, { passive: true });
    listen(host, 'pointerleave', () => { pointer.set(0, 0); invalidate(); }, { passive: true });
    if (options.interactive) {
      const down = new THREE.Vector2();
      listen(canvas,'pointerup',event=>{
        if(!options.onEnter || event.pointerId!==dragPointer || explodeTarget || explodeAmount>.01 || !model) return;
        if(Math.hypot(event.clientX-down.x,event.clientY-down.y)>7)return;
        const rect=canvas.getBoundingClientRect();
        const ray=new THREE.Raycaster();
        ray.setFromCamera(new THREE.Vector2((event.clientX-rect.left)*2/rect.width-1,1-(event.clientY-rect.top)*2/rect.height),camera);
        const hit=ray.intersectObject(model.root,true)[0];
        if(!hit)return;
        const point=model.root.worldToLocal(hit.point.clone());
        if(Math.abs(point.x-1.68)<.70 && point.y>0 && point.y<2.65 && Math.abs(point.z-1.52)<.32) options.onEnter();
      });
      listen(canvas, 'pointerdown', event => {
        down.set(event.clientX,event.clientY);
        if (!event.isPrimary || event.button !== 0) return;
        dragPointer = event.pointerId; dragX = event.clientX; dragY = event.clientY;
        canvas.setPointerCapture(event.pointerId);
        canvas.style.cursor = 'grabbing';
      });
      const endDrag = (): void => {
        if (dragPointer !== null && canvas.hasPointerCapture(dragPointer)) canvas.releasePointerCapture(dragPointer);
        dragPointer = null; canvas.style.cursor = 'grab';
      };
      listen(canvas, 'pointerup', endDrag);
      listen(canvas, 'pointercancel', endDrag);
      listen(canvas, 'lostpointercapture', endDrag);
      listen(canvas, 'wheel', event => {
        if (view !== 'perspective') return;
        event.preventDefault();
        zoom = THREE.MathUtils.clamp(zoom * Math.exp(THREE.MathUtils.clamp(event.deltaY, -120, 120) * 0.001), 0.76, 1.5);
        invalidate();
      }, { passive: false });
    }
    const onContextLost = (event: Event): void => {
      event.preventDefault();
      fail(new Error('Courtyard WebGL context was lost'));
    };
    canvas.addEventListener('webglcontextlost', onContextLost);
    cleanup.push(() => canvas.removeEventListener('webglcontextlost', onContextLost));
    const onVisibility = (): void => {
      if (document.hidden) { cancelAnimationFrame(frame); frame = 0; lastTime = 0; }
      else invalidate();
    };
    document.addEventListener('visibilitychange', onVisibility);
    cleanup.push(() => document.removeEventListener('visibilitychange', onVisibility));
    const onMotion = (): void => {
      reducedMotion = motion.matches;
      pointer.set(0, 0); smoothedPointer.set(0, 0);
      if (reducedMotion) { explodeAmount = explodeTarget; applyExploded(); }
      invalidate();
    };
    motion.addEventListener('change', onMotion);
    coarse.addEventListener('change', resize);
    cleanup.push(() => { motion.removeEventListener('change', onMotion); coarse.removeEventListener('change', resize); });
    window.addEventListener('resize', resize, { passive: true });
    cleanup.push(() => window.removeEventListener('resize', resize));
    if (typeof ResizeObserver !== 'undefined') {
      const observer = new ResizeObserver(resize);
      observer.observe(host);
      cleanup.push(() => observer.disconnect());
    }
    if (typeof IntersectionObserver !== 'undefined') {
      const observer = new IntersectionObserver(entries => {
        inViewport = entries[0]?.isIntersecting ?? true;
        if (inViewport) invalidate();
        else { cancelAnimationFrame(frame); frame = 0; lastTime = 0; }
      });
      observer.observe(host);
      cleanup.push(() => observer.disconnect());
    }
    resize();
  } catch (error) {
    fail(error);
  }
  return handle;
}
