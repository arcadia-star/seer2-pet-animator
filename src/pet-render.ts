import { LitElement, html, css } from "lit";
import { customElement, property } from "lit/decorators.js";
import { ActionState } from "./actionState";
import { petContainerUrl } from "./core.ts";
import { stagePlacement, validRenderScale, type RenderBackend } from "./rendering";

export type { RenderBackend } from "./rendering";

let ruffleLoadPromise: Promise<void> | null = null;
declare global {
  interface Window {
    handleEventFromSWF: (eventName: string, data: any) => void;
  }
  interface HTMLElementTagNameMap {
    "pet-render": PetRenderer;
  }
}

@customElement("pet-render")
export class PetRenderer extends LitElement {
  static styles = css`
    :host {
      display: block;
      width: 100%;
      height: 100%;
    }
    .viewport {
      width: 100%;
      height: 100%;
      overflow: hidden;
      pointer-events: none;
    }
    .container {
      transform-origin: top left;
    }
  `;

  @property({ type: String }) url = "";
  @property({ type: Boolean }) reverse = false;
  @property({ type: Boolean }) forceHttps = false;
  @property({ type: String }) scale = "noscale";
  @property({ type: Number }) offsetX = 120;
  @property({ type: Number }) offsetY = 50;
  @property({ type: Number }) scaleX = 1;
  @property({ type: Number }) scaleY = 1;
  @property({ type: String }) wmode = "transparent";
  @property({ type: String }) salign = "";

  @property({ type: Number, attribute: "render-scale" }) renderScale = 1;
  @property({ type: String, attribute: "preferred-renderer" }) preferredRenderer?: RenderBackend;
  @property({ type: String, attribute: "background-color" }) backgroundColor?: string;

  private _player: any = null;
  private _bufferObserver?: MutationObserver;
  private _instanceId = "";
  private _initialLoadComplete = false;
  private _ruffleLoaded = false;
  private loadedResolve?: () => void;
  private _readyPromise!: Promise<void>;
  private _messageHandler?: (e: MessageEvent) => void;

  render() {
    const ratio = validRenderScale(this.renderScale);
    return html`<div class="viewport">
      <div class="container"
        style="width:${100 * ratio}%;height:${100 * ratio}%;transform:scale(${1 / ratio})"
      ></div>
    </div>`;
  }

  async connectedCallback() {
    super.connectedCallback();
    this._prepareReady();
    await this._loadRuffle();
    if (this.isConnected && !this._player) this._createPlayer();
  }

  private _prepareReady() {
    // A second configuration change during loading must not strand earlier waiters.
    if (this.loadedResolve) return;
    this._readyPromise = new Promise<void>((resolve) => {
      this.loadedResolve = resolve;
    });
  }

  private async _loadRuffle() {
    if (!(window as any).RufflePlayer) {
      if (!ruffleLoadPromise) {
        ruffleLoadPromise = new Promise<void>((resolve, reject) => {
          const element = document.createElement("script");
          element.src =
            "https://cdn.jsdelivr.net/npm/@ruffle-rs/ruffle/ruffle.min.js";
          element.async = true;
          element.onload = () => {
            console.log("Ruffle loaded");
            resolve();
          };
          element.onerror = () => {
            console.error("Failed to load Ruffle");
            ruffleLoadPromise = null; // Reset on error so it can be tried again
            reject(new Error("Failed to load Ruffle"));
          };
          document.head.appendChild(element);
        });
      }
      try {
        await ruffleLoadPromise;
      } catch (error) {
        console.error("Ruffle loading failed:", error);
        this._ruffleLoaded = false;
        return; 
      }
    }
    this._ruffleLoaded = true;
  }

  private _removeMessageListener() {
    if (this._messageHandler) {
      window.removeEventListener("message", this._messageHandler);
      this._messageHandler = undefined;
    }
  }

  private _createPlayer() {
    if (!this._ruffleLoaded) return;

    const container = this.shadowRoot!.querySelector(".container");
    const Ruffle = (window as any).RufflePlayer!.newest();

    if (!container) {
      console.error("Container element not found");
      return;
    }
    if (this._player) {
      console.error("Player already exists");
      return;
    }
    // Ignore delayed messages from a previous container after a reload or reconnect.
    this._instanceId = Math.random().toString(36).substring(2, 15);
    this._player = Ruffle.createPlayer();
    this._updatePlayerStyles();

    container!.appendChild(this._player);

    this._player.ruffle().load({
      url: this._buildSwfUrl(),
      allowScriptAccess: true,
      wmode: this.wmode,
      autoplay: "on",
      unmuteOverlay: "hidden",
      upgradeToHttps: window.location.protocol === "https:",
      splashScreen: false,
      scale: this.scale,
      salign: this.salign,
      menu: false,
      ...(this.preferredRenderer && { preferredRenderer: this.preferredRenderer }),
      ...(this.backgroundColor && { backgroundColor: this.backgroundColor }),
    });

    // 清理旧的事件监听器
    this._removeMessageListener();

    // 创建新的事件监听器
    this._messageHandler = (e) => this.handleEvent(e);
    window.addEventListener("message", this._messageHandler);
  }

  private handleEvent(e: MessageEvent) {
    if (!e.data || e.data.instanceId !== this._instanceId) return;

    switch (e.data.type) {
      case "animationComplete":
        this.dispatchEvent(
          new CustomEvent("animationComplete", {
            detail: {
              state: e.data.state,
              duration: e.data.duration,
              instanceId: this._instanceId,
            },
          })
        );
        break;
      case "hit":
        this.dispatchEvent(
          new CustomEvent("hit", {
            detail: {
              state: e.data.state,
              instanceId: this._instanceId,
            },
          })
        );
        break;
      case "petRenderCallbacksReady":
        this._initialLoadComplete = true;
        this.loadedResolve?.();
        this.loadedResolve = undefined;
        this._observeBuffer();
        this.dispatchEvent(
          new CustomEvent("ready", {
            detail: {
              instanceId: this._instanceId,
            },
          })
        );
        break;
    }
  }

  private _observeBuffer() {
    // Optional telemetry only. Rendering does not depend on Ruffle's shadow DOM.
    this._bufferObserver?.disconnect();
    const canvas = this._player?.shadowRoot?.querySelector("canvas");
    if (!canvas) return;
    const report = () => {
      this.dispatchEvent(new CustomEvent("renderSizeChange", {
        detail: { width: canvas.width, height: canvas.height },
      }));
    };
    this._bufferObserver = new MutationObserver(report);
    this._bufferObserver.observe(canvas, { attributeFilter: ["width", "height"] });
    report();
  }

  private _buildSwfUrl() {
    const placement = stagePlacement(this);
    const params = new URLSearchParams({
      url: this.url,
      instanceId: this._instanceId,
      scale: this.scale,
      offsetX: placement.offsetX.toString(),
      offsetY: placement.offsetY.toString(),
      scaleX: placement.scaleX.toString(),
      scaleY: placement.scaleY.toString(),
      forceHttps: this.forceHttps.toString(),
    });
    return `${petContainerUrl}?${params}`;
  }

  private _updateScale() {
    if (!this._player) return;

    const { scaleX, scaleY } = stagePlacement(this);
    this._player.updateScale(scaleX, scaleY);
  }

  private _updatePlayerStyles() {
    if (this._player) {
      // Mirror inside the scaled viewport so the anchor stays centered.
      this._player.style.transform = this.reverse ? "scaleX(-1)" : "";
      this._player.style.width = "100%";
      this._player.style.height = "100%";
    }
  }

  updated(changes: Map<string, unknown>) {
    if (!this._player) return;

    const reload = [
      "offsetX", "offsetY", "scale", "wmode", "salign", "forceHttps",
      "preferredRenderer", "backgroundColor",
    ].some((key) => changes.has(key));
    const rescale = changes.has("renderScale") && this.scale?.toLowerCase() === "noscale";
    const resizePet = changes.has("scaleX") || changes.has("scaleY");
    const changeMovie = changes.has("url");
    if (reload || rescale || (this.loadedResolve && (resizePet || changeMovie))) {
      this._reloadPlayer();
      return;
    }
    if (changes.has("reverse")) this._updatePlayerStyles();
    if (resizePet) this._updateScale();
    if (changeMovie) this._loadNewAnimation();
  }

  async getUpdateComplete(): Promise<boolean> {
    const result = await super.getUpdateComplete();
    if (this._initialLoadComplete && this._player) await this._readyPromise;
    return result;
  }

  private _disposePlayer() {
    this._removeMessageListener();
    this._bufferObserver?.disconnect();
    this._bufferObserver = undefined;
    this._player?.remove();
    this._player = null;
  }

  private _reloadPlayer() {
    this._disposePlayer();
    this._prepareReady();
    this._createPlayer();
  }

  private _loadNewAnimation() {
    if (!this._player) {
      console.warn("Player not available for loadNewAnimation");
      return;
    }

    try {
      console.debug("Loading new animation", this.url, this._instanceId);

      // 重置ready状态，创建新的Promise
      // 重要：必须在调用loadNewAnimation之前创建新的Promise
      this._prepareReady();

      // 检查player是否有loadNewAnimation方法
      if (typeof this._player.loadNewAnimation !== 'function') {
        console.warn("loadNewAnimation method not available, falling back to reload");
        this._reloadPlayer();
        return;
      }

      this._player.loadNewAnimation(this.url);
    } catch (e) {
      console.error("Failed to load new animation:", e);
      // 如果调用失败，回退到重载player
      this._reloadPlayer();
    }
  }

  // 公共方法
  play() {
    this._player?.play();
  }

  pause() {
    this._player?.pause();
  }

  public async setState(state: ActionState) {
    await this._readyPromise;
    if (!this._player) {
      throw new Error("Player not available");
    }
    try {
      console.debug("setState", this._instanceId);
      this._player.setState(state);
    } catch (e) {
      throw new Error(`调用setState失败: ${e}`);
    }
  }

  /** Load a skill VFX SWF (exporting an `effect` MovieClip); it plays on the next attack's first hit. */
  public async armEffect(url: string) {
    await this._readyPromise;
    if (!this._player) {
      throw new Error("Player not available");
    }
    this._player.armEffect(url);
  }

  public async clearEffect() {
    await this._readyPromise;
    this._player?.clearEffect();
  }

  public async getState() {
    await this._readyPromise;
    if (!this._player) {
      throw new Error("Player not available");
    }
    try {
      console.debug("getState", this._instanceId);
      return this._player.getState();
    } catch (e) {
      throw new Error(`调用getCurrentState失败: ${e}`);
    }
  }

  // 获取可用状态列表
  public async getAvailableStates() {
    await this._readyPromise;
    if (!this._player) {
      throw new Error("Player not available");
    }
    try {
      console.debug("getAvailableStates", this._instanceId);
      return this._player.getAvailableStates();
    } catch (e) {
      throw new Error(`调用getAvailableStates失败: ${e}`);
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this._initialLoadComplete = false;
    this._disposePlayer();
  }
}

interface BasePetEventDetail {
  instanceId: string;
}

interface AnimationCompleteEventDetail extends BasePetEventDetail {
  animationName: string;
  loopCount?: number;
}

interface HitEventDetail extends BasePetEventDetail {
  hitType: "click" | "collision";
  position: {
    x: number;
    y: number;
  };
}

export type PetRendererEvent = {
  animationComplete: CustomEvent<AnimationCompleteEventDetail>;
  hit: CustomEvent<HitEventDetail>;
  ready: CustomEvent<BasePetEventDetail>;
  renderSizeChange: CustomEvent<{ width: number; height: number }>;
};

export type PetRendererAttributes =
  | "url"
  | "reverse"
  | "forceHttps"
  | "scale"
  | "offsetX"
  | "offsetY"
  | "scaleX"
  | "scaleY"
  | "wmode"
  | "salign"
  | "renderScale"
  | "preferredRenderer"
  | "backgroundColor";

export * from "./DefineCustomElement";
export * from "./actionState";
export * from "./pet-render.vue";
