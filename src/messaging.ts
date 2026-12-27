export interface SaveSelectionMessage {
  type: 'SAVE_SELECTION';
  text: string;
  url: string;
  title: string;
}

export interface GetSelectionMessage {
  type: 'GET_SELECTION';
}

export interface ShowToastMessage {
  type: 'SHOW_TOAST';
  message: string;
}

export type GlintMessage =
  | SaveSelectionMessage
  | GetSelectionMessage
  | ShowToastMessage;

export type SaveSelectionResponse =
  | { ok: true; status: 'saved' | 'duplicate'; id?: string }
  | { ok: false; error: string };

export interface GetSelectionResponse {
  text: string;
  url: string;
  title: string;
}
