// animator.js — 動畫控制器
// 職責：VMD 動畫載入與播放、fallback 靜態姿勢

import { MMDAnimationHelper } from 'three/addons/animation/MMDAnimationHelper.js';
import { loadVMD } from './loader.js';

export class AnimationController {
  constructor() {
    this._helper   = new MMDAnimationHelper({ afterglow: 0.0 });
    this._mesh     = null;   // THREE.SkinnedMesh（來自 group.userData.mmdMesh）
    this._playing  = false;
    this._hasVMD   = false;
    this._blobUrl  = null;   // 暫存 createObjectURL，dispose 時釋放
  }

  /**
   * 綁定新模型（每次切換模型後呼叫）
   * @param {THREE.Group} group — loadModel() 回傳值
   */
  attachModel(group) {
    this._cleanup();
    this._mesh    = group.userData.mmdMesh ?? null;
    this._playing = false;
    this._hasVMD  = false;

    if (this._mesh) this._applyRestPose();
  }

  /**
   * 從 URL 載入並播放 VMD 動畫
   * @param {string}   url        — 路徑或 blob URL
   * @param {Function} onProgress — (percent 0–100) => void
   */
  async playVMD(url, onProgress = () => {}) {
    if (!this._mesh) return;

    // 移除舊動畫
    this._cleanup();

    const clip = await loadVMD(this._mesh, url, onProgress);
    this._helper.add(this._mesh, { animation: clip, physics: false });
    this._hasVMD  = true;
    this._playing = true;
  }

  /**
   * 從本機 File 物件載入（使用者用 input[file] 選取）
   * @param {File}     file
   * @param {Function} onProgress
   */
  async playVMDFile(file, onProgress = () => {}) {
    const url = URL.createObjectURL(file);
    this._blobUrl = url;
    await this.playVMD(url, onProgress);
  }

  play() {
    if (!this._mesh || !this._hasVMD) return;
    this._helper.enable('animation', true);
    this._playing = true;
  }

  pause() {
    if (!this._mesh) return;
    this._helper.enable('animation', false);
    this._playing = false;
  }

  get isPlaying() { return this._playing; }
  get hasVMD()    { return this._hasVMD;  }

  /** 每幀呼叫（由 SceneManager.onTick(delta) 登記） */
  update(delta) {
    if (this._mesh && this._playing) {
      this._helper.update(delta);
    }
  }

  /**
   * Fallback pose：手臂自然下垂，比 T-pose 自然
   * MMD 標準骨骼使用日文命名（左腕＝左上臂、左ひじ＝左前臂）
   * 若此 PMX 骨骼名稱不符，靜默忽略（不會拋出錯誤）
   */
  _applyRestPose() {
    if (!this._mesh?.skeleton) return;

    const bones = {};
    this._mesh.skeleton.bones.forEach(b => { bones[b.name] = b; });

    console.log('[GirlsModule] 骨骼名稱列表:', Object.keys(bones).join(', '));

    // 嘗試多種命名規則：日文 MMD 標準 / 中文 / 英文
    const leftArm  = bones['左腕']   ?? bones['左臂']   ?? bones['LeftArm']     ?? bones['L_arm']    ?? bones['Arm_L'];
    const rightArm = bones['右腕']   ?? bones['右臂']   ?? bones['RightArm']    ?? bones['R_arm']    ?? bones['Arm_R'];
    const leftFore = bones['左ひじ'] ?? bones['左前臂'] ?? bones['LeftForeArm'] ?? bones['L_elbow']  ?? bones['ForeArm_L'];
    const rightFore= bones['右ひじ'] ?? bones['右前臂'] ?? bones['RightForeArm']?? bones['R_elbow']  ?? bones['ForeArm_R'];

    const DEG = Math.PI / 180;
    // 上臂往下 45°（較大角度確保視覺明顯），前臂略彎 10°
    if (leftArm)   { leftArm.rotation.z   =  45 * DEG; leftArm.updateMatrix();   }
    if (rightArm)  { rightArm.rotation.z  = -45 * DEG; rightArm.updateMatrix();  }
    if (leftFore)  { leftFore.rotation.z  =  10 * DEG; leftFore.updateMatrix();  }
    if (rightFore) { rightFore.rotation.z = -10 * DEG; rightFore.updateMatrix(); }

    console.log('[GirlsModule] 右腕 rotation.z after:', rightArm?.rotation.z, '左腕 rotation.z after:', leftArm?.rotation.z);

    // 必須先更新骨骼 worldMatrix，skeleton.update() 才能讀到正確值
    this._mesh.updateMatrixWorld(true);
    this._mesh.skeleton.update();
  }

  _cleanup() {
    if (this._mesh) {
      try { this._helper.remove(this._mesh); } catch {}
    }
    if (this._blobUrl) {
      URL.revokeObjectURL(this._blobUrl);
      this._blobUrl = null;
    }
  }

  dispose() {
    this._cleanup();
    this._mesh    = null;
    this._playing = false;
  }
}
