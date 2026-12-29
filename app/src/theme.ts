export const APP_NAME = 'Cresgate';

export const light = {
  bg: '#F2F4FB', panel: '#E6EAF8', card: '#FFFFFF', ink: '#1B2340', mut: '#5D6684', line: '#C9CFE6',
  ac: '#3B4FD8', acx: '#FFFFFF', gold: '#F1C453', err: '#B3261E', ok: '#1F7A4D', chip: '#E3E7F5',
  soft: '#C9D3FF', soft2: '#ECEFFF',
};
export const dark: typeof light = {
  bg: '#111528', panel: '#1A2040', card: '#1A2040', ink: '#E8EBF7', mut: '#9AA3C4', line: '#2B3360',
  ac: '#8C9BFF', acx: '#10153A', gold: '#F1C453', err: '#FF8A80', ok: '#6FD3A0', chip: '#232A55',
  soft: '#34408A', soft2: '#1E2552',
};
export type Theme = typeof light;