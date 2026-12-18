import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Box, Eye, Grid, Layers, Printer, Scissors } from 'lucide-react';
import type { GeneratorConfig } from '../types/config';
import {
  computeBedFit,
  computeDimensions,
  computeVolumeEstimate,
} from '../geometry/dimensions';
import {
  buildGridfinityGhostGrid,
  buildPreviewSceneModel,
  buildPrintContactOverlay,
  buildPrinterBedOverlay,
} from '../geometry/previewBuilder';

export interface Viewport3DProps {
  config: GeneratorConfig;
}

type CameraView = 'iso' | 'front' | 'top' | 'bottom';

function disposeObject3D(root: THREE.Object3D): void {
  const geometries = new Set<THREE.BufferGeometry>();
  const materials = new Set<THREE.Material>();

  root.traverse((obj) => {
    if (
      obj instanceof THREE.Mesh ||
      obj instanceof THREE.Line ||
      obj instanceof THREE.LineSegments ||
      obj instanceof THREE.LineLoop
    ) {
      if (obj.geometry) geometries.add(obj.geometry);
      if (Array.isArray(obj.material)) {
        for (const m of obj.material) {
          if (m) materials.add(m);
        }
      } else if (obj.material) {
        materials.add(obj.material);
      }
    }
  });

  for (const geo of geometries) {
    geo.dispose();
  }
  for (const mat of materials) {
    if ('map' in mat && mat.map instanceof THREE.Texture) {
      mat.map.dispose();
    }
    mat.dispose();
  }
}

export const Viewport3D: React.FC<Viewport3DProps> = ({ config }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const gridGroupRef = useRef<THREE.Group | null>(null);
  const bedOverlayGroupRef = useRef<THREE.Group | null>(null);
  const contactOverlayGroupRef = useRef<THREE.Group | null>(null);
  const clipPlaneRef = useRef<THREE.Plane>(new THREE.Plane(new THREE.Vector3(-1, 0, 0), 500));

  const [showGrid, setShowGrid] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [sectionEnabled, setSectionEnabled] = useState(false);
  const [sectionOffset, setSectionOffset] = useState(0);
  const [printOrientationView, setPrintOrientationView] = useState(false);

  const dims = computeDimensions(config);
  const bedFit = computeBedFit(config, dims);
  const vol = computeVolumeEstimate(config, dims);

  useEffect(() => {
    const container = containerRef.current;
    if (!container) return;

    const scene = new THREE.Scene();
    scene.background = new THREE.Color(0x0b0f17);
    sceneRef.current = scene;

    const camera = new THREE.PerspectiveCamera(
      42,
      container.clientWidth / Math.max(1, container.clientHeight),
      0.5,
      2000,
    );
    camera.position.set(110, 95, 130);
    cameraRef.current = camera;

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(container.clientWidth, container.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.localClippingEnabled = true;
    container.appendChild(renderer.domElement);

    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.08;
    controls.target.set(0, 10, 0);
    controlsRef.current = controls;

    // Studio lighting
    const hemi = new THREE.HemisphereLight(0xe2e8f0, 0x1e293b, 0.9);
    scene.add(hemi);

    const keyLight = new THREE.DirectionalLight(0xffffff, 1.35);
    keyLight.position.set(120, 180, 110);
    keyLight.castShadow = true;
    keyLight.shadow.mapSize.set(1024, 1024);
    scene.add(keyLight);

    const rimLight = new THREE.DirectionalLight(0x38bdf8, 0.55);
    rimLight.position.set(-120, 60, -100);
    scene.add(rimLight);

    const fillLight = new THREE.DirectionalLight(0xfef3c7, 0.3);
    fillLight.position.set(0, -80, 60);
    scene.add(fillLight);

    let animId = 0;
    const animate = () => {
      animId = requestAnimationFrame(animate);
      controls.update();
      renderer.render(scene, camera);
    };
    animate();

    const resizeObs = new ResizeObserver(() => {
      if (!container) return;
      const w = container.clientWidth;
      const h = Math.max(1, container.clientHeight);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
      renderer.setSize(w, h);
    });
    resizeObs.observe(container);

    return () => {
      cancelAnimationFrame(animId);
      resizeObs.disconnect();

      for (const ref of [
        modelGroupRef,
        gridGroupRef,
        bedOverlayGroupRef,
        contactOverlayGroupRef,
      ]) {
        if (ref.current) {
          scene.remove(ref.current);
          disposeObject3D(ref.current);
          ref.current = null;
        }
      }

      controls.dispose();
      renderer.dispose();
      if (renderer.domElement.parentNode === container) {
        container.removeChild(renderer.domElement);
      }
    };
  }, []);

  // Update clipping plane
  useEffect(() => {
    if (sectionEnabled) {
      clipPlaneRef.current.constant = sectionOffset;
    } else {
      clipPlaneRef.current.constant = 5000;
    }
  }, [sectionEnabled, sectionOffset]);

  // Rebuild preview geometry and overlays on config/display change
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (modelGroupRef.current) {
      scene.remove(modelGroupRef.current);
      disposeObject3D(modelGroupRef.current);
      modelGroupRef.current = null;
    }

    if (gridGroupRef.current) {
      scene.remove(gridGroupRef.current);
      disposeObject3D(gridGroupRef.current);
      gridGroupRef.current = null;
    }

    if (bedOverlayGroupRef.current) {
      scene.remove(bedOverlayGroupRef.current);
      disposeObject3D(bedOverlayGroupRef.current);
      bedOverlayGroupRef.current = null;
    }

    if (contactOverlayGroupRef.current) {
      scene.remove(contactOverlayGroupRef.current);
      disposeObject3D(contactOverlayGroupRef.current);
      contactOverlayGroupRef.current = null;
    }

    const planes = [clipPlaneRef.current];
    const model = buildPreviewSceneModel(config, planes);
    model.traverse((obj) => {
      if (obj instanceof THREE.Mesh && obj.material instanceof THREE.MeshStandardMaterial) {
        obj.material.wireframe = wireframe;
      }
    });
    scene.add(model);
    modelGroupRef.current = model;

    if (showGrid) {
      const grid = buildGridfinityGhostGrid(dims.outerWidth, dims.outerLength);
      scene.add(grid);
      gridGroupRef.current = grid;
    }

    if (bedFit.enabled) {
      const bedOverlay = buildPrinterBedOverlay(bedFit);
      scene.add(bedOverlay);
      bedOverlayGroupRef.current = bedOverlay;
    }

    if (printOrientationView) {
      const contactOverlay = buildPrintContactOverlay(config, dims);
      scene.add(contactOverlay);
      contactOverlayGroupRef.current = contactOverlay;
    }
  }, [config, showGrid, wireframe, printOrientationView]);

  const setCameraView = (view: CameraView) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const dist = Math.max(dims.outerWidth, dims.outerLength, 80) * 1.15;
    ctrl.target.set(0, dims.totalHeight * 0.4, 0);

    switch (view) {
      case 'iso':
        cam.position.set(dist * 0.75, dist * 0.65, dist * 0.85);
        break;
      case 'front':
        cam.position.set(0, dims.totalHeight * 0.5, dist * 1.1);
        break;
      case 'top':
        cam.position.set(0, dist * 1.2, 0.01);
        break;
      case 'bottom':
        cam.position.set(0, -dist * 1.1, 0.01);
        break;
    }
    ctrl.update();
  };

  return (
    <div className="viewport-wrapper">
      <div ref={containerRef} className="viewport-canvas" />

      {/* Top-right floating camera & display controls */}
      <div className="viewport-toolbar">
        <div className="btn-group">
          <button type="button" onClick={() => setCameraView('iso')} title="Isometric View">
            <Box size={14} /> Iso
          </button>
          <button type="button" onClick={() => setCameraView('front')} title="Front View">
            Front
          </button>
          <button type="button" onClick={() => setCameraView('top')} title="Top View">
            Top
          </button>
          <button type="button" onClick={() => setCameraView('bottom')} title="Bottom View (Feet & Magnets)">
            Bottom
          </button>
        </div>

        <div className="btn-group">
          <button
            type="button"
            className={showGrid ? 'active' : ''}
            onClick={() => setShowGrid((v) => !v)}
            title="Toggle 42mm Gridfinity Baseplate Grid"
          >
            <Grid size={14} /> 42mm Grid
          </button>
          <button
            type="button"
            className={printOrientationView ? 'active' : ''}
            onClick={() => setPrintOrientationView((v) => !v)}
            title="Toggle First-Layer Bed Contact Print View"
          >
            <Printer size={14} /> Print View
          </button>
          <button
            type="button"
            className={wireframe ? 'active' : ''}
            onClick={() => setWireframe((v) => !v)}
            title="Toggle Wireframe"
          >
            <Layers size={14} /> Wire
          </button>
          <button
            type="button"
            className={sectionEnabled ? 'active' : ''}
            onClick={() => {
              setSectionEnabled((v) => !v);
              setSectionOffset(0);
            }}
            title="Toggle X-Section Cutaway (Inspect Recessed Floor)"
          >
            <Scissors size={14} /> Section
          </button>
        </div>
      </div>

      {/* Section plane slider */}
      {sectionEnabled && (
        <div className="section-slider-bar">
          <Eye size={14} />
          <span>Cutaway X:</span>
          <input
            type="range"
            min={-Math.ceil(dims.outerWidth / 2)}
            max={Math.ceil(dims.outerWidth / 2)}
            step={0.5}
            value={sectionOffset}
            onChange={(e) => setSectionOffset(Number(e.target.value))}
          />
          <span className="mono">{sectionOffset.toFixed(1)} mm</span>
        </div>
      )}

      {/* Bottom-left live dimension, filament & build plate HUD */}
      <div className="viewport-hud">
        <div className="hud-item">
          <span className="hud-label">Footprint</span>
          <span className="hud-val">
            {dims.outerWidth.toFixed(1)} × {dims.outerLength.toFixed(1)} × {dims.totalHeight.toFixed(1)} mm
            {dims.stackingLipEnabled && (
              <span className="hud-badge">(+4.4 lip)</span>
            )}
          </span>
        </div>
        <div className="hud-item">
          <span className="hud-label">{dims.laneCount > 1 ? 'Slots / Lanes' : 'Slots'}</span>
          <span className="hud-val">
            {dims.slotCount} × {config.slotPitch}mm
            {dims.laneCount > 1 && <span>· {dims.laneCount} lanes</span>}
          </span>
        </div>
        <div className="hud-item">
          <span className="hud-label">Volume & Filament</span>
          <span className="hud-val">
            {vol.volumeCm3.toFixed(1)} cm³ · {vol.massGrams.toFixed(1)}g ({config.infillPercent}%)
          </span>
        </div>
        {bedFit.enabled && (
          <div className="hud-item">
            <span className="hud-label">Build Plate</span>
            <span className="hud-val">
              {bedFit.fitsDirect ? (
                <span className="hud-badge ok">
                  Fits {bedFit.bedWidthMm}×{bedFit.bedDepthMm}
                </span>
              ) : bedFit.fitsRotated ? (
                <span className="hud-badge warn">Rotate 90°</span>
              ) : (
                <span className="hud-badge danger">Exceeds Bed</span>
              )}
            </span>
          </div>
        )}
        {printOrientationView && (
          <div className="hud-item">
            <span className="hud-label">Print View</span>
            <span className="hud-val">
              <span className="hud-badge ok">1st-Layer Contact</span>
            </span>
          </div>
        )}
      </div>
    </div>
  );
};
