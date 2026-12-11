import type commonEn from './locales/en/common.json';
import type gamesEn from './locales/en/games.json';
import type shellEn from './locales/en/shell.json';

declare module 'i18next' {
  interface CustomTypeOptions {
    defaultNS: 'common';
    resources: {
      common: typeof commonEn;
      shell: typeof shellEn;
      games: typeof gamesEn;
    };
  }
}
