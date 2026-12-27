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

    const saveCurrentSelection = async () => {
      const snapshot = readSelectionSnapshot(window);
      const textToSave = snapshot?.text ?? pendingText;
      if (!isValidCapture(textToSave)) {
        overlay?.hideButton();
        return;
      }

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
        }
      } catch (err) {
        console.error('Glint save failed:', err);
      }
    };

    const ui = await createShadowRootUi(ctx, {
      name: 'glint-overlay',
      position: 'overlay',
      onMount(container) {
        overlay = createOverlayController({
          container,
          onSaveClick: saveCurrentSelection,
        });
        return overlay;
      },
      onRemove(controller) {
        controller?.destroy();
        overlay = null;
      },
    });
    ui.mount();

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

    const scheduleSelectionCheck = () => {
      if (scheduleTimer !== null) {
        clearTimeout(scheduleTimer);
      }
      scheduleTimer = setTimeout(() => {
        scheduleTimer = null;
        updateButtonFromSelection();
      }, 0);
    };

    const handleSelectionChange = () => {
      const sel = window.getSelection();
      if (!sel || sel.isCollapsed || !isValidCapture(sel.toString())) {
        pendingText = '';
        overlay?.hideButton();
      }
    };

    const handleScroll = () => {
      overlay?.hideButton();
    };

    const handleMouseDown = (event: MouseEvent) => {
      const path = event.composedPath();
      if (path.includes(ui.shadowHost)) {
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
      if (scheduleTimer !== null) {
        clearTimeout(scheduleTimer);
      }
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
