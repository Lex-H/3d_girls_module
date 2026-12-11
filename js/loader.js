// loader.js — 多格式模型載入器
// 支援：GLB/GLTF（GLTFLoader）、PMX/PMD（MMDLoader）、VMD 動畫
// 依副檔名自動選擇 loader

import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MMDLoader }  from 'three/addons/loaders/MMDLoader.js';
import { TGALoader }  from 'three/addons/loaders/TGALoader.js';

// 註冊 TGA 貼圖支援（必須在模組頂層，MMDLoader 內部透過 DefaultLoadingManager 載貼圖）
THREE.DefaultLoadingManager.addHandler(/\.tga$/i, new TGALoader());

/**
 * 載入 3D 模型（自動偵測格式）
 * @param {string}   url         — 模型完整路徑
 * @param {Function} onProgress  — (percent: number 0–100) => void
 * @returns {Promise<THREE.Group>}
 */
export function loadModel(url, onProgress = () => {}) {
  const ext = url.split('?')[0].split('.').pop().toLowerCase();

  if (ext === 'pmx' || ext === 'pmd') {
    return _loadPMX(url, onProgress);
  }
  return _loadGLTF(url, onProgress);
}

// ── GLB / GLTF ────────────────────────────────────────────────────────

function _loadGLTF(url, onProgress) {
  return new Promise((resolve, reject) => {
    const manager = new THREE.LoadingManager();
    _applyURLEncoder(manager);
    manager.onError = (failedUrl) => reject(new Error(`載入失敗: ${failedUrl}`));

    let capturedScene = null;
    // 等所有子資源（貼圖等）載完才 resolve，避免模型逐漸顯現
    manager.onLoad = () => { if (capturedScene) resolve(capturedScene); };

    const loader = new GLTFLoader(manager);
    loader.load(
      url,
      (gltf) => {
        const model = gltf.scene;
        _centerAndScale(model);
        model.traverse(child => {
          if (child.isMesh) {
            child.castShadow    = true;
            child.receiveShadow = true;
          }
        });
        onProgress(100);
        capturedScene = model;
      },
      (xhr) => {
        if (xhr.total > 0) onProgress(Math.round((xhr.loaded / xhr.total) * 100));
      },
      reject
    );
  });
}

// ── PMX / PMD (MikuMikuDance) ─────────────────────────────────────────

function _loadPMX(url, onProgress) {
  return new Promise((resolve, reject) => {
    const manager = new THREE.LoadingManager();
    _applyURLEncoder(manager);
    manager.addHandler(/\.tga$/i, new TGALoader(manager));
    manager.onError = (failedUrl) => reject(new Error(`載入失敗: ${failedUrl}`));

    let capturedGroup = null;
    // 等所有子資源（貼圖等）載完才 resolve，避免模型逐漸顯現
    manager.onLoad = () => { if (capturedGroup) resolve(capturedGroup); };

    const loader = new MMDLoader(manager);
    loader.load(
      url,
      (mesh) => {
        // MMDLoader 回傳 SkinnedMesh，包進 Group 以統一介面
        const group = new THREE.Group();
        group.add(mesh);
        group.userData.mmdMesh = mesh; // 供 AnimationController 直接操作骨架

        _centerAndScale(group);
        mesh.castShadow    = true;
        mesh.receiveShadow = true;

        onProgress(100);
        capturedGroup = group;
      },
      (xhr) => {
        if (xhr.total > 0) onProgress(Math.round((xhr.loaded / xhr.total) * 100));
      },
      reject
    );
  });
}

// ── 共用工具 ──────────────────────────────────────────────────────────

/**
 * 對 LoadingManager 注入 URL encoder，將非 ASCII 路徑段 percent-encode
 * 解決手機瀏覽器（Android/iOS）不接受非 encode URL 的問題
 */
function _applyURLEncoder(manager) {
  manager.setURLModifier((url) => {
    try {
      const abs = new URL(url, window.location.href);
      abs.pathname = abs.pathname
        .split('/')
        .map(seg => encodeURIComponent(decodeURIComponent(seg)))
        .join('/');
      return abs.toString();
    } catch {
      return url;
    }
  });
}

/**
 * 自動置中並讓底部落在 y=0；若高度超過 2 單位則縮放
 * @param {THREE.Object3D} obj
 */
function _centerAndScale(obj) {
  const box    = new THREE.Box3().setFromObject(obj);
  const center = box.getCenter(new THREE.Vector3());
  const size   = box.getSize(new THREE.Vector3());

  obj.position.x -= center.x;
  obj.position.y -= box.min.y;
  obj.position.z -= center.z;

  if (size.y > 2) {
    obj.scale.setScalar(2 / size.y);
  }
}

/**
 * 載入 VMD 動畫檔案
 * @param {THREE.SkinnedMesh} mmdMesh   — PMX 模型的 SkinnedMesh（來自 group.userData.mmdMesh）
 * @param {string}            url       — VMD 檔案路徑或 blob URL
 * @param {Function}          onProgress — (percent: number 0–100) => void
 * @returns {Promise<THREE.AnimationClip>}
 */
export function loadVMD(mmdMesh, url, onProgress = () => {}) {
  return new Promise((resolve, reject) => {
    const loader = new MMDLoader();
    loader.loadAnimation(
      url,
      mmdMesh,
      (clip) => { onProgress(100); resolve(clip); },
      (xhr)  => { if (xhr.total > 0) onProgress(Math.round((xhr.loaded / xhr.total) * 100)); },
      reject
    );
  });
}

/**
 * Fallback：當模型載入失敗時建立紫色佔位方塊
 * @returns {THREE.Group}
 */
export function createFallbackModel() {
  const group = new THREE.Group();
  const geo   = new THREE.BoxGeometry(0.6, 1.8, 0.4);
  const mat   = new THREE.MeshStandardMaterial({ color: 0x7b68ee, roughness: 0.5 });
  const mesh  = new THREE.Mesh(geo, mat);
  mesh.position.y    = 0.9;
  mesh.castShadow    = true;
  mesh.receiveShadow = true;
  group.add(mesh);
  return group;
}
