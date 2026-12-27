import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOverlayController } from '../../src/content/overlay';

describe('overlay controller', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('shows and hides floating button and prevents mousedown default', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const onSaveClick = vi.fn();

    const controller = createOverlayController({ container, onSaveClick });
    const button = container.querySelector<HTMLButtonElement>('[data-glint-save-btn="true"]');
    expect(button).not.toBeNull();
    expect(controller.isButtonVisible()).toBe(false);

    controller.showButton({ left: 120, top: 240 });
    expect(controller.isButtonVisible()).toBe(true);
    expect(button?.style.left).toBe('120px');
    expect(button?.style.top).toBe('240px');
    expect(button?.style.display).toBe('inline-flex');

    const mouseDownEvent = new MouseEvent('mousedown', { cancelable: true, bubbles: true });
    button?.dispatchEvent(mouseDownEvent);
    expect(mouseDownEvent.defaultPrevented).toBe(true);

    button?.click();
    expect(onSaveClick).toHaveBeenCalledTimes(1);

    controller.hideButton();
    expect(controller.isButtonVisible()).toBe(false);
    expect(button?.style.display).toBe('none');

    controller.destroy();
  });

  it('shows toast and auto-hides after 1500ms', () => {
    vi.useFakeTimers();
    const container = document.createElement('div');
    document.body.appendChild(container);

    const controller = createOverlayController({ container, onSaveClick: vi.fn() });
    const toast = container.querySelector<HTMLDivElement>('[data-glint-toast="true"]');
    expect(toast).not.toBeNull();

    controller.showToast('已记录');
    expect(toast?.textContent).toBe('已记录');
    expect(toast?.style.display).toBe('block');

    vi.advanceTimersByTime(1499);
    expect(toast?.style.display).toBe('block');

    vi.advanceTimersByTime(1);
    expect(toast?.style.display).toBe('none');

    controller.destroy();
  });
});
