// main.js — 套件入口
// export class GirlsModule：可嵌入任何頁面，也可由 index.html 獨立使用

import { SceneManager }        from './scene.js';
import { CameraControls }      from './controls.js';
import { UIManager }           from './ui.js';
import { AnimationController } from './animator.js';
import { loadModel, createFallbackModel } from './loader.js';

export class GirlsModule {
  /**
   * @param {string|HTMLElement} container   — CSS 選擇器或 DOM 節點
   * @param {Object}             options
   * @param {string}             options.modelsBasePath  — 模型目錄路徑，結尾須有 '/'，預設 'assets/models/'
   * @param {Array}              options.models          — [{ name: string, file: string }]
   * @param {string}             options.bgColor         — 背景色，預設 '#1a1a2e'
   * @param {boolean}            options.autoRotate      — 預設 false
   */
  constructor(container, options = {}) {
    this._containerEl = typeof container === 'string'
      ? document.querySelector(container)
      : container;

    if (!this._containerEl) {
      throw new Error(`[GirlsModule] 找不到容器：${container}`);
    }

    this._opts = {
      modelsBasePath: 'assets/models/',
      models: [{ name: '角色 01', file: 'character_01.glb' }],
      bgColor: '#1a1a2e',
      autoRotate: false,
      ...options,
    };

    const savedRotate = localStorage.getItem('gm_auto_rotate');
    if (savedRotate !== null) this._opts.autoRotate = JSON.parse(savedRotate);

    this._saveTimer = null;
    this._init();
  }

  // ── 初始化 ────────────────────────────────────────────────────────────

  _init() {
    // 1. 建立 .gm-root 包裝元素
    this._rootEl = document.createElement('div');
    this._rootEl.className = 'gm-root';
    this._containerEl.appendChild(this._rootEl);

    // 2. 建立 canvas 容器
    this._canvasWrap = document.createElement('div');
    this._canvasWrap.className = 'gm-canvas-wrap';
    this._rootEl.appendChild(this._canvasWrap);

    // 3. 場景
    this._scene = new SceneManager(this._canvasWrap, {
      bgColor: localStorage.getItem('gm_bg_color') ?? this._opts.bgColor,
    });

    // 4. 鏡頭控制
    this._controls = new CameraControls(
      this._scene.camera,
      this._scene.renderer.domElement,
      this._scene.defaultPosition,
      this._scene.defaultTarget,
    );
    this._scene.onTick(() => this._controls.update());

    // 5. 動畫控制器（onTick 傳入 delta）
    this._animator = new AnimationController();
    this._scene.onTick(delta => this._animator.update(delta));

    // 6. 套用初始 autoRotate
    this._controls.setAutoRotate(this._opts.autoRotate);

    // 7. 鏡頭移動後 debounce 儲存狀態
    this._scene.renderer.domElement.addEventListener('pointerup', () => {
      clearTimeout(this._saveTimer);
      this._saveTimer = setTimeout(() => this._controls.saveState(), 2000);
    });

    // 8. UI 管理器
    this._ui = new UIManager(
      this._rootEl,
      this._opts.models,
      {
        onModelSwitch: (file) => this.loadModel(file),
        onResetCamera: ()     => this._controls.reset(),
        onAutoRotate:  (on)   => this._controls.setAutoRotate(on),
        onPlayPause:   ()     => this._handlePlayPause(),
        onVMDLoad:     (file) => this._handleVMDLoad(file),
      }
    );

    // 9. 初始載入模型
    const lastModel = localStorage.getItem('gm_last_model');
    const initFile  = lastModel ?? this._opts.models[0]?.file ?? 'character_01.glb';
    this.loadModel(initFile);
  }

  // ── 內部事件處理 ──────────────────────────────────────────────────────

  _handlePlayPause() {
    if (this._animator.isPlaying) {
      this._animator.pause();
    } else {
      this._animator.play();
    }
    this._ui.syncPlayBtn(this._animator.isPlaying, this._animator.hasVMD);
  }

  async _handleVMDLoad(file) {
    this._ui.showLoader();
    this._ui.setProgress(0);
    try {
      await this._animator.playVMDFile(file, pct => this._ui.setProgress(pct));
      this._ui.syncPlayBtn(true, true);
    } catch (err) {
      console.warn('[GirlsModule] VMD 載入失敗：', err);
      this._ui.showError(`⚠ VMD 載入失敗：${err.message ?? err}`);
    } finally {
      this._ui.hideLoader();
    }
  }

  // ── 公開 API ──────────────────────────────────────────────────────────

  /**
   * 載入模型；失敗時自動 fallback 佔位方塊
   * @param {string} file  — 檔名，例如 'march7/星穹铁道—三月七3.pmx'
   */
  async loadModel(file) {
    this._ui.showLoader();
    this._ui.setProgress(0);

    const url = this._opts.modelsBasePath + file;

    try {
      const model = await loadModel(url, (pct) => this._ui.setProgress(pct));
      this._scene.setModel(model);
      this._ui.setActiveModel(file);
      // 綁定新模型到動畫控制器，套用 fallback pose
      this._animator.attachModel(model);
      this._ui.syncPlayBtn(false, false);
    } catch (err) {
      console.warn(`[GirlsModule] 模型載入失敗（${file}）：`, err);
      this._scene.setModel(createFallbackModel());
      this._ui.showError(`⚠ 模型 ${file} 未找到，顯示佔位方塊`);
    } finally {
      this._ui.hideLoader();
    }
  }

  /** 重設鏡頭到預設位置 */
  resetCamera() {
    this._controls.reset();
  }

  /** 設定背景色 */
  setBgColor(hex) {
    this._scene.setBgColor(hex);
  }

  /**
   * 銷毀套件，釋放所有資源（適用於 SPA 頁面切換）
   */
  dispose() {
    clearTimeout(this._saveTimer);
    this._animator.dispose();
    this._controls.dispose();
    this._scene.dispose();
    this._ui.dispose();
    if (this._rootEl.parentNode) {
      this._rootEl.parentNode.removeChild(this._rootEl);
    }
  }
}
