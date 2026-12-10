// ui.js — UI 管理器
// 職責：動態建立所有 UI DOM（零依賴宿主 HTML）、進度條、事件綁定

export class UIManager {
  /**
   * @param {HTMLElement} rootEl   — .gm-root 容器
   * @param {Array}       models   — [{ name: string, file: string }]
   * @param {Object}      callbacks
   * @param {Function}    callbacks.onModelSwitch  — (file: string) => void
   * @param {Function}    callbacks.onResetCamera  — () => void
   * @param {Function}    callbacks.onAutoRotate   — (enabled: boolean) => void
   * @param {Function}    callbacks.onPlayPause    — () => void
   * @param {Function}    callbacks.onVMDLoad      — (file: File) => void
   */
  constructor(rootEl, models = [], callbacks = {}) {
    this._root    = rootEl;
    this._models  = models;
    this._onModelSwitch = callbacks.onModelSwitch ?? (() => {});
    this._onResetCamera = callbacks.onResetCamera ?? (() => {});
    this._onAutoRotate  = callbacks.onAutoRotate  ?? (() => {});
    this._onPlayPause   = callbacks.onPlayPause   ?? (() => {});
    this._onVMDLoad     = callbacks.onVMDLoad     ?? (() => {});

    this._toastTimer = null;
    this._isRotating = false;

    this._buildDOM();
    this._bindEvents();
  }

  // ── 建立 DOM ──────────────────────────────────────────────────────────

  _buildDOM() {
    // Loader overlay
    this._loaderEl = this._createElement('div', 'gm-loader', `
      <p class="gm-loader__text">載入中 0%</p>
      <div class="gm-loader__track">
        <div class="gm-loader__fill"></div>
      </div>
    `);
    this._loaderEl.setAttribute('role', 'status');
    this._loaderEl.setAttribute('aria-live', 'polite');
    this._root.appendChild(this._loaderEl);

    // Error toast
    this._toastEl = this._createElement('div', 'gm-toast');
    this._toastEl.setAttribute('role', 'alert');
    this._toastEl.setAttribute('aria-live', 'assertive');
    this._root.appendChild(this._toastEl);

    // 隱藏的 VMD 檔案選擇器
    this._vmdInput = document.createElement('input');
    this._vmdInput.type   = 'file';
    this._vmdInput.accept = '.vmd';
    this._vmdInput.style.display = 'none';
    this._root.appendChild(this._vmdInput);

    // Control panel
    const panel = this._createElement('div', 'gm-panel');
    panel.setAttribute('aria-label', '場景控制');

    // 角色按鈕群
    if (this._models.length > 0) {
      const charGroup = this._createElement('div', 'gm-char-btns');
      charGroup.setAttribute('role', 'group');
      charGroup.setAttribute('aria-label', '選擇角色');
      this._models.forEach(m => {
        const btn = this._createElement('button', 'gm-btn gm-btn--char');
        btn.dataset.model = m.file;
        btn.textContent   = m.name;
        btn.type          = 'button';
        charGroup.appendChild(btn);
      });
      panel.appendChild(charGroup);
      this._charGroupEl = charGroup;

      const div1 = this._createElement('div', 'gm-panel__divider');
      div1.setAttribute('aria-hidden', 'true');
      panel.appendChild(div1);
    }

    // ── 動畫控制按鈕 ──

    // 播放 / 暫停
    this._btnPlayPause = this._createElement('button', 'gm-btn gm-btn--icon');
    this._btnPlayPause.id    = 'gm-btn-play-pause';
    this._btnPlayPause.type  = 'button';
    this._btnPlayPause.title = '播放動畫';
    this._btnPlayPause.setAttribute('aria-label', '播放動畫');
    this._btnPlayPause.textContent = '▶';
    this._btnPlayPause.disabled    = true; // 無 VMD 時 disabled
    panel.appendChild(this._btnPlayPause);

    // 載入 VMD 檔案
    this._btnVMDLoad = this._createElement('button', 'gm-btn gm-btn--icon');
    this._btnVMDLoad.id    = 'gm-btn-vmd-load';
    this._btnVMDLoad.type  = 'button';
    this._btnVMDLoad.title = '載入 VMD 動畫';
    this._btnVMDLoad.setAttribute('aria-label', '載入 VMD 動畫');
    this._btnVMDLoad.textContent = '📂';
    panel.appendChild(this._btnVMDLoad);

    const div2 = this._createElement('div', 'gm-panel__divider');
    div2.setAttribute('aria-hidden', 'true');
    panel.appendChild(div2);

    // ── 場景控制按鈕 ──

    // 重設視角
    this._btnReset = this._createElement('button', 'gm-btn gm-btn--icon');
    this._btnReset.id          = 'gm-btn-reset';
    this._btnReset.type        = 'button';
    this._btnReset.title       = '重設視角';
    this._btnReset.setAttribute('aria-label', '重設視角');
    this._btnReset.textContent = '🏠';
    panel.appendChild(this._btnReset);

    // 自動旋轉
    this._btnRotate = this._createElement('button', 'gm-btn gm-btn--icon');
    this._btnRotate.id          = 'gm-btn-rotate';
    this._btnRotate.type        = 'button';
    this._btnRotate.title       = '自動旋轉';
    this._btnRotate.setAttribute('aria-label', '自動旋轉');
    this._btnRotate.textContent = '🔄';

    const savedRotate = localStorage.getItem('gm_auto_rotate');
    this._isRotating  = savedRotate ? JSON.parse(savedRotate) : false;
    this._syncRotateBtn();
    panel.appendChild(this._btnRotate);

    // 全螢幕
    this._btnFullscreen = this._createElement('button', 'gm-btn gm-btn--icon');
    this._btnFullscreen.id          = 'gm-btn-fullscreen';
    this._btnFullscreen.type        = 'button';
    this._btnFullscreen.title       = '全螢幕';
    this._btnFullscreen.setAttribute('aria-label', '全螢幕');
    this._btnFullscreen.textContent = '⛶';
    panel.appendChild(this._btnFullscreen);

    this._root.appendChild(panel);
    this._panelEl = panel;

    // 快取子元素引用
    this._loaderTextEl = this._loaderEl.querySelector('.gm-loader__text');
    this._loaderFillEl = this._loaderEl.querySelector('.gm-loader__fill');
  }

  _createElement(tag, className = '', innerHTML = '') {
    const el = document.createElement(tag);
    if (className) el.className = className;
    if (innerHTML) el.innerHTML = innerHTML;
    return el;
  }

  // ── 事件綁定 ──────────────────────────────────────────────────────────

  _bindEvents() {
    // 角色切換
    if (this._charGroupEl) {
      const lastModel = localStorage.getItem('gm_last_model');
      if (lastModel) this._setActiveCharBtn(lastModel);
      else if (this._models.length) this._setActiveCharBtn(this._models[0].file);

      this._charGroupEl.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-model]');
        if (!btn) return;
        const file = btn.dataset.model;
        this._setActiveCharBtn(file);
        localStorage.setItem('gm_last_model', file);
        this._onModelSwitch(file);
      });
    }

    // 播放 / 暫停
    this._btnPlayPause.addEventListener('click', () => {
      this._onPlayPause();
    });

    // 載入 VMD
    this._btnVMDLoad.addEventListener('click', () => {
      this._vmdInput.value = ''; // 允許重新選相同檔案
      this._vmdInput.click();
    });
    this._vmdInput.addEventListener('change', (e) => {
      const file = e.target.files?.[0];
      if (file) this._onVMDLoad(file);
    });

    // 重設視角
    this._btnReset.addEventListener('click', () => {
      this._onResetCamera();
    });

    // 自動旋轉
    this._btnRotate.addEventListener('click', () => {
      this._isRotating = !this._isRotating;
      this._syncRotateBtn();
      this._onAutoRotate(this._isRotating);
    });

    // 全螢幕
    this._btnFullscreen.addEventListener('click', () => {
      if (!document.fullscreenElement) {
        document.documentElement.requestFullscreen().catch(err => {
          this.showError(`全螢幕失敗：${err.message}`);
        });
      } else {
        document.exitFullscreen();
      }
    });

    document.addEventListener('fullscreenchange', () => {
      this._btnFullscreen.title = document.fullscreenElement ? '離開全螢幕' : '全螢幕';
    });
  }

  _setActiveCharBtn(file) {
    if (!this._charGroupEl) return;
    this._charGroupEl.querySelectorAll('[data-model]').forEach(btn => {
      btn.classList.toggle('gm-btn--active', btn.dataset.model === file);
    });
  }

  _syncRotateBtn() {
    this._btnRotate.classList.toggle('gm-btn--active', this._isRotating);
    this._btnRotate.title = this._isRotating ? '停止旋轉' : '自動旋轉';
  }

  // ── 公開 API ──────────────────────────────────────────────────────────

  /** 更新進度條 (0–100) */
  setProgress(percent) {
    if (this._loaderFillEl) this._loaderFillEl.style.width = `${percent}%`;
    if (this._loaderTextEl) this._loaderTextEl.textContent = `載入中 ${percent}%`;
  }

  showLoader() {
    this._loaderEl.classList.remove('gm-loader--hidden');
    this.setProgress(0);
  }

  hideLoader() {
    this._loaderEl.classList.add('gm-loader--hidden');
  }

  /**
   * 顯示錯誤 Toast，duration 後自動消失
   * @param {string} msg
   * @param {number} duration  — 毫秒
   */
  showError(msg, duration = 4000) {
    this._toastEl.textContent = msg;
    this._toastEl.classList.add('gm-toast--visible');
    clearTimeout(this._toastTimer);
    this._toastTimer = setTimeout(() => {
      this._toastEl.classList.remove('gm-toast--visible');
    }, duration);
  }

  /** 更新角色按鈕 active 狀態（供外部呼叫） */
  setActiveModel(file) {
    this._setActiveCharBtn(file);
  }

  /**
   * 同步播放按鈕狀態
   * @param {boolean} isPlaying
   * @param {boolean} hasVMD    — 是否已載入 VMD
   */
  syncPlayBtn(isPlaying, hasVMD = true) {
    this._btnPlayPause.disabled    = !hasVMD;
    this._btnPlayPause.textContent = isPlaying ? '⏸' : '▶';
    this._btnPlayPause.title       = isPlaying ? '暫停' : '播放';
    this._btnPlayPause.classList.toggle('gm-btn--active', isPlaying);
  }

  dispose() {
    clearTimeout(this._toastTimer);
  }
}
