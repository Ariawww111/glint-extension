import type { OverlayPosition } from './selection';

export interface OverlayController {
  showButton(pos: OverlayPosition): void;
  hideButton(): void;
  showToast(message: string, durationMs?: number): void;
  isButtonVisible(): boolean;
  destroy(): void;
}

export interface CreateOverlayOptions {
  container: HTMLElement;
  onSaveClick: () => void | Promise<void>;
  onButtonPressStart?: () => void;
  onButtonPressEnd?: () => void;
}

const OVERLAY_STYLES = `
  .glint-save-btn {
    position: fixed;
    z-index: 2147483647;
    display: none;
    align-items: center;
    gap: 4px;
    padding: 6px 12px;
    border: 1px solid rgba(15, 23, 42, 0.14);
    border-radius: 9999px;
    background: #111827;
    color: #ffffff;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 13px;
    font-weight: 500;
    line-height: 1.2;
    cursor: pointer;
    pointer-events: auto;
    box-shadow: 0 6px 18px rgba(15, 23, 42, 0.22);
    user-select: none;
    transition: transform 0.12s ease, background-color 0.12s ease;
  }

  .glint-save-btn:hover {
    background: #1f2937;
    transform: translateY(-1px);
  }

  .glint-save-btn:active {
    transform: translateY(0);
  }

  .glint-toast {
    position: fixed;
    right: 20px;
    bottom: 24px;
    z-index: 2147483647;
    display: none;
    padding: 8px 14px;
    border-radius: 8px;
    background: rgba(17, 24, 39, 0.94);
    color: #ffffff;
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
    font-size: 13px;
    font-weight: 500;
    line-height: 1.3;
    box-shadow: 0 8px 24px rgba(15, 23, 42, 0.24);
    pointer-events: none;
  }
`;

export function createOverlayController(opts: CreateOverlayOptions): OverlayController {
  const { container, onSaveClick, onButtonPressStart, onButtonPressEnd } = opts;
  const doc = container.ownerDocument;

  const style = doc.createElement('style');
  style.textContent = OVERLAY_STYLES;

  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'glint-save-btn';
  button.dataset.glintSaveBtn = 'true';
  button.textContent = '💡 记录';

  const toast = doc.createElement('div');
  toast.className = 'glint-toast';
  toast.dataset.glintToast = 'true';
  toast.setAttribute('role', 'status');
  toast.setAttribute('aria-live', 'polite');

  const handlePressStart = (event: Event) => {
    event.preventDefault();
    event.stopPropagation();
    onButtonPressStart?.();
  };

  const handlePressEnd = (event: Event) => {
    event.stopPropagation();
    onButtonPressEnd?.();
  };

  const handleClick = (event: MouseEvent) => {
    event.preventDefault();
    event.stopPropagation();
    onButtonPressEnd?.();
    void onSaveClick();
  };

  button.addEventListener('pointerdown', handlePressStart);
  button.addEventListener('mousedown', handlePressStart);
  button.addEventListener('pointerup', handlePressEnd);
  button.addEventListener('mouseup', handlePressEnd);
  button.addEventListener('click', handleClick);

  container.append(style, button, toast);

  let toastTimer: ReturnType<typeof setTimeout> | null = null;
  let visible = false;

  const clearToastTimer = () => {
    if (toastTimer !== null) {
      clearTimeout(toastTimer);
      toastTimer = null;
    }
  };

  return {
    showButton(pos: OverlayPosition) {
      button.style.left = `${pos.left}px`;
      button.style.top = `${pos.top}px`;
      button.style.display = 'inline-flex';
      visible = true;
    },
    hideButton() {
      button.style.display = 'none';
      visible = false;
    },
    showToast(message: string, durationMs = 1500) {
      clearToastTimer();
      toast.textContent = message;
      toast.style.display = 'block';
      toastTimer = setTimeout(() => {
        toast.style.display = 'none';
        toastTimer = null;
      }, durationMs);
    },
    isButtonVisible() {
      return visible;
    },
    destroy() {
      clearToastTimer();
      button.removeEventListener('pointerdown', handlePressStart);
      button.removeEventListener('mousedown', handlePressStart);
      button.removeEventListener('pointerup', handlePressEnd);
      button.removeEventListener('mouseup', handlePressEnd);
      button.removeEventListener('click', handleClick);
      style.remove();
      button.remove();
      toast.remove();
    },
  };
}
