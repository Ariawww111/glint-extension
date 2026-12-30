import { afterEach, describe, expect, it, vi } from 'vitest';
import { createOverlayController } from '../../src/content/overlay';

describe('overlay controller', () => {
  afterEach(() => {
    vi.useRealTimers();
    document.body.innerHTML = '';
  });

  it('shows and hides floating button and guards pointer/mouse events', () => {
    const container = document.createElement('div');
    document.body.appendChild(container);
    const onSaveClick = vi.fn();
    const onButtonPressStart = vi.fn();
    const onButtonPressEnd = vi.fn();
    const parentMouseUp = vi.fn();
    container.addEventListener('mouseup', parentMouseUp);

    const controller = createOverlayController({
      container,
      onSaveClick,
      onButtonPressStart,
      onButtonPressEnd,
    });
    const button = container.querySelector<HTMLButtonElement>('[data-glint-save-btn="true"]');
    expect(button).not.toBeNull();
    expect(controller.isButtonVisible()).toBe(false);

    controller.showButton({ left: 120, top: 240 });
    expect(controller.isButtonVisible()).toBe(true);
    expect(button?.style.left).toBe('120px');
    expect(button?.style.top).toBe('240px');
    expect(button?.style.display).toBe('inline-flex');

    const pointerDownEvent = new Event('pointerdown', { cancelable: true, bubbles: true });
    button?.dispatchEvent(pointerDownEvent);
    expect(pointerDownEvent.defaultPrevented).toBe(true);
    expect(onButtonPressStart).toHaveBeenCalledTimes(1);

    const mouseDownEvent = new MouseEvent('mousedown', { cancelable: true, bubbles: true });
    button?.dispatchEvent(mouseDownEvent);
    expect(mouseDownEvent.defaultPrevented).toBe(true);
    expect(onButtonPressStart).toHaveBeenCalledTimes(2);

    const mouseUpEvent = new MouseEvent('mouseup', { cancelable: true, bubbles: true });
    button?.dispatchEvent(mouseUpEvent);
    expect(parentMouseUp).not.toHaveBeenCalled();
    expect(onButtonPressEnd).toHaveBeenCalledTimes(1);

    button?.click();
    expect(onSaveClick).toHaveBeenCalledTimes(1);
    expect(onButtonPressEnd).toHaveBeenCalledTimes(2);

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
