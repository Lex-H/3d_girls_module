// scene.js — Three.js 場景管理
// 職責：WebGLRenderer、PerspectiveCamera、光源、動畫迴圈、resize

import * as THREE from 'three';

export class SceneManager {
  /**
   * @param {HTMLElement} container  — .gm-canvas-wrap DOM 節點
   * @param {Object}      opts
   * @param {string}      opts.bgColor  — 背景色 hex，預設 '#1a1a2e'
   */
  constructor(container, opts = {}) {
    this.container = container;
    this.width  = container.clientWidth  || 300;
    this.height = container.clientHeight || 300;

    this._animCallbacks = [];
    this._currentModel  = null;
    this._rafId         = null;
    this._clock         = new THREE.Clock();

    const isMobile = /Mobi|Android|iPhone|iPad/i.test(navigator.userAgent);
    this._isMobile = isMobile;

    this._initRenderer(isMobile);
    this._initScene(opts.bgColor ?? '#1a1a2e');
    this._initCamera();
    this._initLights();
    this._initResize();
    this._startLoop();
  }

  // ── Renderer ─────────────────────────────────────────────────────────
  _initRenderer(isMobile) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, isMobile ? 1.5 : 2));
    this.renderer.setSize(this.width, this.height);
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.shadowMap.enabled = !isMobile;
    this.renderer.shadowMap.type    = THREE.PCFSoftShadowMap;
    this.container.appendChild(this.renderer.domElement);
  }

  // ── Scene ─────────────────────────────────────────────────────────────
  _initScene(bgColor) {
    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(bgColor);
  }

  // ── Camera ────────────────────────────────────────────────────────────
  _initCamera() {
    this.camera = new THREE.PerspectiveCamera(
      45,
      this.width / this.height,
      0.1,
      1000
    );

    const posJSON  = localStorage.getItem('gm_camera_position');
    const targJSON = localStorage.getItem('gm_camera_target');
    const pos  = posJSON  ? JSON.parse(posJSON)  : { x: 0, y: 1.5, z: 3 };
    const targ = targJSON ? JSON.parse(targJSON) : { x: 0, y: 1,   z: 0 };

    this.camera.position.set(pos.x, pos.y, pos.z);
    this.defaultPosition = new THREE.Vector3(pos.x, pos.y, pos.z);
    this.defaultTarget   = new THREE.Vector3(targ.x, targ.y, targ.z);
  }

  // ── Lights ────────────────────────────────────────────────────────────
  _initLights() {
    const ambient = new THREE.AmbientLight(0xffffff, 0.6);
    this.scene.add(ambient);

    const dirLight = new THREE.DirectionalLight(0xffffff, 1.2);
    dirLight.position.set(3, 5, 3);
    if (!this._isMobile) {
      dirLight.castShadow = true;
      dirLight.shadow.camera.near = 0.1;
      dirLight.shadow.camera.far  = 20;
      dirLight.shadow.mapSize.set(1024, 1024);
    }
    this.scene.add(dirLight);

    const fillLight = new THREE.DirectionalLight(0x8888ff, 0.4);
    fillLight.position.set(-3, 2, -3);
    this.scene.add(fillLight);
  }

  // ── 渲染迴圈 ──────────────────────────────────────────────────────────
  _startLoop() {
    const tick = () => {
      this._rafId = requestAnimationFrame(tick);
      const delta = this._clock.getDelta();
      this._animCallbacks.forEach(fn => fn(delta));
      this.renderer.render(this.scene, this.camera);
    };
    tick();
  }

  /**
   * 登記每幀回呼（例如 controls.update）
   * @param {Function} fn
   */
  onTick(fn) {
    this._animCallbacks.push(fn);
  }

  // ── Resize ────────────────────────────────────────────────────────────
  _initResize() {
    this._resizeObserver = new ResizeObserver(() => {
      this.width  = this.container.clientWidth  || 1;
      this.height = this.container.clientHeight || 1;
      this.camera.aspect = this.width / this.height;
      this.camera.updateProjectionMatrix();
      this.renderer.setSize(this.width, this.height);
    });
    this._resizeObserver.observe(this.container);
  }

  // ── 公開 API ──────────────────────────────────────────────────────────

  /**
   * 將新模型加入場景，並釋放舊模型記憶體
   * @param {THREE.Group} group
   */
  setModel(group) {
    if (this._currentModel) {
      this.scene.remove(this._currentModel);
      this._currentModel.traverse(child => {
        if (child.isMesh) {
          child.geometry.dispose();
          const mats = Array.isArray(child.material) ? child.material : [child.material];
          mats.forEach(m => m.dispose());
        }
      });
    }
    this._currentModel = group;
    this.scene.add(group);
  }

  /**
   * 設定背景色，同步 CSS 變數與 localStorage
   * @param {string} hex
   */
  setBgColor(hex) {
    this.scene.background = new THREE.Color(hex);
    localStorage.setItem('gm_bg_color', hex);
  }

  /** 銷毀：停止迴圈、移除監聽器、釋放 renderer */
  dispose() {
    cancelAnimationFrame(this._rafId);
    this._resizeObserver.disconnect();
    this.renderer.dispose();
    if (this.renderer.domElement.parentNode) {
      this.renderer.domElement.parentNode.removeChild(this.renderer.domElement);
    }
  }
}
