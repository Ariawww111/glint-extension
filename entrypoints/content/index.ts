import { isValidCapture } from '../../src/core/capture';
import { createOverlayController, type OverlayController } from '../../src/content/overlay';
import { computeButtonPosition, readSelectionSnapshot } from '../../src/content/selection';
import type {
  GetSelectionResponse,
  GlintMessage,
  SaveSelectionMessage,
  SaveSelectionResponse,
} from '../../src/messaging';

export default defineContentScript({
  matches: ['http://*/*', 'https://*/*'],
  async main(ctx) {
    let overlay: OverlayController | null = null;
    let pendingText = '';
    let scheduleTimer: ReturnType<typeof setTimeout> | null = null;
    let pressResetTimer: ReturnType<typeof setTimeout> | null = null;
    let isPressingButton = false;

    const clearScheduleTimer = () => {
      if (scheduleTimer !== null) {
        clearTimeout(scheduleTimer);
        scheduleTimer = null;
      }
    };

    const clearPressResetTimer = () => {
      if (pressResetTimer !== null) {
        clearTimeout(pressResetTimer);
        pressResetTimer = null;
      }
    };

    const markButtonPressStart = () => {
      clearScheduleTimer();
      clearPressResetTimer();
      isPressingButton = true;
      // Fallback reset in case pointer is released outside the button and click never fires.
      pressResetTimer = setTimeout(() => {
        isPressingButton = false;
        pressResetTimer = null;
      }, 500);
    };

    const markButtonPressEnd = () => {
      clearPressResetTimer();
      // Keep the guard briefly so async selectionchange/mouseup ticks don't cancel the click.
      pressResetTimer = setTimeout(() => {
        isPressingButton = false;
        pressResetTimer = null;
      }, 0);
    };

    const isContextInvalidatedError = (err: unknown): boolean => {
      if (!browser.runtime?.id) {
        return true;
      }
      const message = err instanceof Error ? err.message : String(err);
      return message.includes('Extension context invalidated');
    };

    const saveCurrentSelection = async () => {
      clearScheduleTimer();
      const snapshot = readSelectionSnapshot(window);
      const textToSave = snapshot?.text ?? pendingText;
      if (!isValidCapture(textToSave)) {
        overlay?.hideButton();
        return;
      }

      pendingText = '';
      overlay?.hideButton();
      const message: SaveSelectionMessage = {
        type: 'SAVE_SELECTION',
        text: textToSave,
        url: window.location.href,
        title: document.title,
      };

      try {
        const res = (await browser.runtime.sendMessage(message)) as
          | SaveSelectionResponse
          | undefined;
        if (res?.ok) {
          overlay?.showToast('已记录');
        } else {
          console.error('Glint save returned error:', res);
          overlay?.showToast('记录失败，请重试', 2000);
        }
      } catch (err) {
        console.error('Glint save failed:', err);
        if (isContextInvalidatedError(err)) {
          overlay?.showToast('扩展已更新，请刷新页面后重试', 2500);
        } else {
          overlay?.showToast('记录失败，请重试', 2000);
        }
      }
    };

    const ui = await createShadowRootUi(ctx, {
      name: 'glint-overlay',
      position: 'overlay',
      zIndex: 2147483647,
      onMount(container) {
        overlay = createOverlayController({
          container,
          onSaveClick: saveCurrentSelection,
          onButtonPressStart: markButtonPressStart,
          onButtonPressEnd: markButtonPressEnd,
        });
        return overlay;
      },
      onRemove(controller) {
        controller?.destroy();
        overlay = null;
      },
    });
    ui.mount();

    const isEventInsideOverlay = (event?: Event): boolean => {
      if (!event) {
        return false;
      }
      return event.composedPath().includes(ui.shadowHost);
    };

    const updateButtonFromSelection = () => {
      const snapshot = readSelectionSnapshot(window);
      if (!snapshot) {
        pendingText = '';
        overlay?.hideButton();
        return;
      }

      pendingText = snapshot.text;
      const pos = computeButtonPosition(snapshot.rect, {
        width: window.innerWidth,
        height: window.innerHeight,
      });
      overlay?.showButton(pos);
    };

    const scheduleSelectionCheck = (event?: Event) => {
      if (isPressingButton || isEventInsideOverlay(event)) {
        return;
      }
      clearScheduleTimer();
      scheduleTimer = setTimeout(() => {
        scheduleTimer = null;
        updateButtonFromSelection();
      }, 0);
    };

    const handleSelectionChange = () => {
      if (isPressingButton) {
        return;
      }
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !isValidCapture(sel.toString())) {
        pendingText = '';
        overlay?.hideButton();
      }
    };

    const handleScroll = () => {
      if (isPressingButton) {
        return;
      }
      overlay?.hideButton();
    };

    const handleMouseDown = (event: MouseEvent) => {
      if (isEventInsideOverlay(event)) {
        return;
      }
      overlay?.hideButton();
    };

    document.addEventListener('mouseup', scheduleSelectionCheck);
    document.addEventListener('keyup', scheduleSelectionCheck);
    document.addEventListener('selectionchange', handleSelectionChange);
    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('scroll', handleScroll, true);

    const handleMessage = (
      message: GlintMessage,
      _sender: unknown,
      sendResponse: (response?: GetSelectionResponse) => void,
    ) => {
      if (message?.type === 'GET_SELECTION') {
        sendResponse({
          text: window.getSelection()?.toString() ?? '',
          url: window.location.href,
          title: document.title,
        });
        return false;
      }
      if (message?.type === 'SHOW_TOAST') {
        overlay?.hideButton();
        overlay?.showToast(message.message);
        return false;
      }
      return undefined;
    };

    browser.runtime.onMessage.addListener(handleMessage);

    ctx.onInvalidated(() => {
      clearScheduleTimer();
      clearPressResetTimer();
      document.removeEventListener('mouseup', scheduleSelectionCheck);
      document.removeEventListener('keyup', scheduleSelectionCheck);
      document.removeEventListener('selectionchange', handleSelectionChange);
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('scroll', handleScroll, true);
      browser.runtime.onMessage.removeListener(handleMessage);
      ui.remove();
    });
  },
});
