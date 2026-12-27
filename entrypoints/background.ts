import { isValidCapture } from '../src/core/capture';
import { createCaptureService } from '../src/background/captureService';
import type {
  GetSelectionMessage,
  GetSelectionResponse,
  GlintMessage,
  ShowToastMessage,
} from '../src/messaging';
import { createGlintRepository } from '../src/storage/dexieRepository';

const CONTEXT_MENU_ID = 'save-selection';
const COMMAND_SAVE_SELECTION = 'save-selection';

function registerContextMenu() {
  browser.contextMenus
    .removeAll()
    .then(() => {
      browser.contextMenus.create({
        id: CONTEXT_MENU_ID,
        title: '记录到 Glint',
        contexts: ['selection'],
      });
    })
    .catch(console.error);
}

async function requestTabSelection(tabId: number): Promise<GetSelectionResponse | null> {
  try {
    const message: GetSelectionMessage = { type: 'GET_SELECTION' };
    const response = (await browser.tabs.sendMessage(tabId, message)) as
      | GetSelectionResponse
      | undefined;
    if (response && typeof response.text === 'string') {
      return response;
    }
    return null;
  } catch {
    return null;
  }
}

async function notifyTabToast(tabId: number, message: string): Promise<void> {
  try {
    const payload: ShowToastMessage = { type: 'SHOW_TOAST', message };
    await browser.tabs.sendMessage(tabId, payload);
  } catch {
    // Pages where content scripts cannot be injected (e.g. chrome://) are expected to fail here.
  }
}

export default defineBackground(() => {
  const repo = createGlintRepository();
  const captureService = createCaptureService(repo);

  browser.sidePanel
    .setPanelBehavior({ openPanelOnActionClick: true })
    .catch(console.error);

  browser.runtime.onInstalled.addListener(() => {
    registerContextMenu();
  });

  // Ensure context menu exists when service worker starts cleanly.
  registerContextMenu();

  browser.runtime.onMessage.addListener((message: GlintMessage, _sender, sendResponse) => {
    if (message?.type === 'SAVE_SELECTION') {
      void captureService
        .saveSelection({
          text: message.text,
          url: message.url,
          title: message.title,
        })
        .then(sendResponse)
        .catch((err) => {
          sendResponse({
            ok: false,
            error: err instanceof Error ? err.message : 'Failed to save selection',
          });
        });
      return true;
    }
    return undefined;
  });

  browser.commands.onCommand.addListener((command) => {
    if (command !== COMMAND_SAVE_SELECTION) {
      return;
    }

    void (async () => {
      const [activeTab] = await browser.tabs.query({
        active: true,
        currentWindow: true,
      });
      const tabId = activeTab?.id;
      if (tabId === undefined) {
        return;
      }

      const selection = await requestTabSelection(tabId);
      if (!selection || !isValidCapture(selection.text)) {
        return;
      }

      const res = await captureService.saveSelection({
        text: selection.text,
        url: selection.url || activeTab?.url || '',
        title: selection.title || activeTab?.title || '',
      });
      if (res.ok) {
        await notifyTabToast(tabId, '已记录');
      }
    })();
  });

  browser.contextMenus.onClicked.addListener((info, tab) => {
    if (info.menuItemId !== CONTEXT_MENU_ID) {
      return;
    }

    void (async () => {
      const tabId = tab?.id;
      let payload: GetSelectionResponse | null = null;
      if (tabId !== undefined) {
        payload = await requestTabSelection(tabId);
      }

      const text =
        payload && isValidCapture(payload.text)
          ? payload.text
          : (info.selectionText ?? '');
      const url = payload?.url || info.pageUrl || tab?.url || '';
      const title = payload?.title || tab?.title || '';

      if (!isValidCapture(text)) {
        return;
      }

      const res = await captureService.saveSelection({ text, url, title });
      if (res.ok && tabId !== undefined) {
        await notifyTabToast(tabId, '已记录');
      }
    })();
  });
});
