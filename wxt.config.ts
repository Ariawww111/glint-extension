import { defineConfig } from 'wxt';
import tailwindcss from '@tailwindcss/vite';

export default defineConfig({
  modules: ['@wxt-dev/module-react'],
  manifest: {
    name: 'Glint',
    description: '随手记录 AI 对话中的灵感',
    permissions: ['sidePanel', 'contextMenus', 'unlimitedStorage'],
    action: { default_title: 'Glint' },
    commands: {
      'save-selection': {
        suggested_key: { default: 'Ctrl+Shift+Y', mac: 'Command+Shift+Y' },
        description: '记录选中文字',
      },
    },
  },
  vite: () => ({ plugins: [tailwindcss()] }),
});
