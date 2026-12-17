import React, { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { OrbitControls } from 'three/examples/jsm/controls/OrbitControls.js';
import { Box, Eye, Grid, Layers, Scissors } from 'lucide-react';
import type { GeneratorConfig } from '../types/config';
import { computeDimensions } from '../geometry/dimensions';
import {
  buildGridfinityGhostGrid,
  buildPreviewSceneModel,
} from '../geometry/previewBuilder';

interface Viewport3DProps {
  config: GeneratorConfig;
}

type CameraView = 'iso' | 'front' | 'top' | 'bottom';

export const Viewport3D: React.FC<Viewport3DProps> = ({ config }) => {
  const containerRef = useRef<HTMLDivElement>(null);
  const sceneRef = useRef<THREE.Scene | null>(null);
  const cameraRef = useRef<THREE.PerspectiveCamera | null>(null);
  const controlsRef = useRef<OrbitControls | null>(null);
  const modelGroupRef = useRef<THREE.Group | null>(null);
  const gridGroupRef = useRef<THREE.Group | null>(null);
  const clipPlaneRef = useRef<THREE.Plane>(new THREE.Plane(new THREE.Vector3(-1, 0, 0), 500));

  const [showGrid, setShowGrid] = useState(true);
  const [wireframe, setWireframe] = useState(false);
  const [sectionEnabled, setSectionEnabled] = useState(false);
  const [sectionOffset, setSectionOffset] = useState(0);

  const dims = computeDimensions(config);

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

  // Rebuild preview geometry on config change
  useEffect(() => {
    const scene = sceneRef.current;
    if (!scene) return;

    if (modelGroupRef.current) {
      scene.remove(modelGroupRef.current);
      modelGroupRef.current.traverse((obj) => {
        if (obj instanceof THREE.Mesh) {
          obj.geometry.dispose();
          if (Array.isArray(obj.material)) {
            obj.material.forEach((m) => m.dispose());
          } else {
            obj.material.dispose();
          }
        }
      });
    }

    if (gridGroupRef.current) {
      scene.remove(gridGroupRef.current);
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
  }, [config, showGrid, wireframe, dims.outerWidth, dims.outerLength]);

  const setCameraView = (view: CameraView) => {
    const cam = cameraRef.current;
    const ctrl = controlsRef.current;
    if (!cam || !ctrl) return;
    const dist = Math.max(dims.outerWidth, dims.outerLength, 80) * 1.15;
    ctrl.target.set(0, dims.outerHeight * 0.4, 0);

    switch (view) {
      case 'iso':
        cam.position.set(dist * 0.75, dist * 0.65, dist * 0.85);
        break;
      case 'front':
        cam.position.set(0, dims.outerHeight * 0.5, dist * 1.1);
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

      {/* Bottom-left live dimension badge */}
      <div className="viewport-hud">
        <div className="hud-item">
          <span className="hud-label">Footprint</span>
          <span className="hud-val">
            {dims.outerWidth.toFixed(1)} × {dims.outerLength.toFixed(1)} × {dims.outerHeight.toFixed(1)} mm
          </span>
        </div>
        <div className="hud-item">
          <span className="hud-label">Slots</span>
          <span className="hud-val">
            {dims.slotCount} × {config.slotPitch} mm pitch
          </span>
        </div>
        <div className="hud-item">
          <span className="hud-label">Usable Depth</span>
          <span className="hud-val">
            {dims.effectiveToolDepth.toFixed(1)} mm
            {dims.recessedFloorClearanceSaved > 0 && (
              <em className="hud-badge">+{dims.recessedFloorClearanceSaved.toFixed(2)}mm saved</em>
            )}
          </span>
        </div>
      </div>
    </div>
  );
};
