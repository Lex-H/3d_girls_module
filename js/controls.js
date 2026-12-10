// controls.js — OrbitControls 初始化與設定
// 職責：初始化 OrbitControls、提供 reset() 動畫方法

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';

export class CameraControls {
  /**
   * @param {THREE.PerspectiveCamera} camera
   * @param {HTMLElement}             domElement         — renderer.domElement
   * @param {THREE.Vector3}           defaultPosition
   * @param {THREE.Vector3}           defaultTarget
   */
  constructor(camera, domElement, defaultPosition, defaultTarget) {
    this.camera  = camera;
    this.defaultPosition = defaultPosition.clone();
    this.defaultTarget   = defaultTarget.clone();

    this.controls = new OrbitControls(camera, domElement);
    this._configure();
  }

  _configure() {
    const c = this.controls;

    c.enableDamping  = true;
    c.dampingFactor  = 0.08;

    c.minDistance    = 0.5;
    c.maxDistance    = 20;

    c.minPolarAngle  = 0;
    c.maxPolarAngle  = Math.PI * 0.9;

    c.enablePan      = true;
    c.panSpeed       = 0.5;

    c.autoRotate      = false;
    c.autoRotateSpeed = 1.5;

    // 行動裝置觸控手勢設定
    c.touches = {
      ONE: THREE.TOUCH.ROTATE,
      TWO: THREE.TOUCH.DOLLY_PAN,
    };

    c.target.copy(this.defaultTarget);
    c.update();
  }

  /** 每幀呼叫（由 SceneManager.onTick 登記） */
  update() {
    this.controls.update();
  }

  /**
   * 重設至預設視角（帶 easeInOut 動畫）
   * @param {number} duration  — 毫秒，預設 600
   */
  reset(duration = 600) {
    const startPos    = this.camera.position.clone();
    const startTarget = this.controls.target.clone();
    const endPos      = this.defaultPosition.clone();
    const endTarget   = this.defaultTarget.clone();
    const startTime   = performance.now();

    const animate = (now) => {
      const t    = Math.min((now - startTime) / duration, 1);
      const ease = t < 0.5 ? 2 * t * t : -1 + (4 - 2 * t) * t;

      this.camera.position.lerpVectors(startPos, endPos, ease);
      this.controls.target.lerpVectors(startTarget, endTarget, ease);
      this.controls.update();

      if (t < 1) {
        requestAnimationFrame(animate);
      } else {
        this._saveToLocalStorage();
      }
    };
    requestAnimationFrame(animate);
  }

  /**
   * 設定自動旋轉，並寫入 localStorage
   * @param {boolean} enabled
   */
  setAutoRotate(enabled) {
    this.controls.autoRotate = enabled;
    localStorage.setItem('gm_auto_rotate', JSON.stringify(enabled));
  }

  /** 儲存當前鏡頭狀態到 localStorage */
  saveState() {
    this._saveToLocalStorage();
  }

  _saveToLocalStorage() {
    const pos  = this.camera.position;
    const targ = this.controls.target;
    localStorage.setItem('gm_camera_position',
      JSON.stringify({ x: pos.x,  y: pos.y,  z: pos.z  }));
    localStorage.setItem('gm_camera_target',
      JSON.stringify({ x: targ.x, y: targ.y, z: targ.z }));
  }

  dispose() {
    this.controls.dispose();
  }
}
