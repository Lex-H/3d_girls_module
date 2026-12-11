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

    this._toastTimer   = null;
    this._isRotating   = false;
    this._dropdownOpen = false;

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

    // ── 角色下拉選單（浮層，掛在 root，非 panel 內部） ──
    this._charDropdown = null;
    this._btnCharSelect = null;

    if (this._models.length > 0) {
      this._charDropdown = this._createElement('div', 'gm-char-dropdown');
      this._charDropdown.setAttribute('role', 'listbox');
      this._charDropdown.setAttribute('aria-label', '選擇角色');
      this._models.forEach(m => {
        const opt = this._createElement('button', 'gm-char-option');
        opt.type = 'button';
        opt.dataset.model = m.file;
        opt.textContent   = m.name;
        opt.setAttribute('role', 'option');
      this._charDropdown.appendChild(opt);
      });
      this._root.appendChild(this._charDropdown);
    }

    // Control panel
    const panel = this._createElement('div', 'gm-panel');
    panel.setAttribute('aria-label', '場景控制');

    // 角色選擇觸發按鈕（置於 panel 最左）
    if (this._models.length > 0) {
      this._btnCharSelect = this._createElement('button', 'gm-btn gm-btn--char-select');
      this._btnCharSelect.type = 'button';
      this._btnCharSelect.setAttribute('aria-haspopup', 'listbox');
      this._btnCharSelect.setAttribute('aria-expanded', 'false');
      this._btnCharSelect.innerHTML = '<span class="gm-char-select__label">選擇角色</span><span class="gm-char-select__arrow" aria-hidden="true">▾</span>';
      panel.appendChild(this._btnCharSelect);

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
    this._btnPlayPause.disabled    = true;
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
    // 角色下拉選單
    if (this._btnCharSelect && this._charDropdown) {
      const lastModel = localStorage.getItem('gm_last_model');
      const initFile  = lastModel ?? (this._models.length ? this._models[0].file : null);
      if (initFile) this._syncCharSelect(initFile);

      // 觸發按鈕 toggle
      this._btnCharSelect.addEventListener('click', (e) => {
        e.stopPropagation();
        this._dropdownOpen ? this._closeDropdown() : this._openDropdown();
      });

      // 選擇選項
      this._charDropdown.addEventListener('click', (e) => {
        const opt = e.target.closest('[data-model]');
        if (!opt) return;
        const file = opt.dataset.model;
        this._syncCharSelect(file);
        localStorage.setItem('gm_last_model', file);
        this._closeDropdown();
        this._onModelSwitch(file);
      });

      // 點外部關閉
      document.addEventListener('click', () => this._closeDropdown());
      // 阻止 dropdown 內部點擊冒泡觸發關閉
      this._charDropdown.addEventListener('click', e => e.stopPropagation());
    }

    // 播放 / 暫停
    this._btnPlayPause.addEventListener('click', () => {
      this._onPlayPause();
    });

    // 載入 VMD
    this._btnVMDLoad.addEventListener('click', () => {
      this._vmdInput.value = '';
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

  // ── 下拉選單內部方法 ──────────────────────────────────────────────────

  _openDropdown() {
    if (!this._charDropdown) return;
    this._dropdownOpen = true;
    this._charDropdown.classList.add('gm-char-dropdown--open');
    this._btnCharSelect.setAttribute('aria-expanded', 'true');
    this._btnCharSelect.classList.add('gm-btn--active');
  }

  _closeDropdown() {
    if (!this._charDropdown || !this._dropdownOpen) return;
    this._dropdownOpen = false;
    this._charDropdown.classList.remove('gm-char-dropdown--open');
    this._btnCharSelect.setAttribute('aria-expanded', 'false');
    this._btnCharSelect.classList.remove('gm-btn--active');
  }

  _syncCharSelect(file) {
    const model = this._models.find(m => m.file === file);
    if (this._btnCharSelect) {
      const labelEl = this._btnCharSelect.querySelector('.gm-char-select__label');
      if (labelEl) labelEl.textContent = model ? model.name : '選擇角色';
    }
    if (this._charDropdown) {
      this._charDropdown.querySelectorAll('.gm-char-option').forEach(opt => {
        opt.classList.toggle('gm-char-option--active', opt.dataset.model === file);
      });
    }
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

  /** 更新角色選擇狀態（供外部呼叫） */
  setActiveModel(file) {
    this._syncCharSelect(file);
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
