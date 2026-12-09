import { create } from "zustand";

export type SiteMessageType = "success" | "error" | "info";

export interface SiteMessage {
  id: number;
  type: SiteMessageType;
  text: string;
}

interface SiteMessageState {
  message: SiteMessage | null;
  showMessage: (type: SiteMessageType, text: string) => void;
  clearMessage: () => void;
}

let autoClearTimer: ReturnType<typeof setTimeout> | null = null;

export const useSiteMessageStore = create<SiteMessageState>((set) => ({
  message: null,
  showMessage: (type, text) => {
    if (autoClearTimer) {
      clearTimeout(autoClearTimer);
      autoClearTimer = null;
    }
    const id = Date.now();
    set({ message: { id, type, text } });

    if (type !== "error") {
      autoClearTimer = setTimeout(() => {
        set((state) => (state.message?.id === id ? { message: null } : state));
      }, 6000);
    }
  },
  clearMessage: () => {
    if (autoClearTimer) {
      clearTimeout(autoClearTimer);
      autoClearTimer = null;
    }
    set({ message: null });
  },
}));

export function showSiteMessage(type: SiteMessageType, text: string) {
  useSiteMessageStore.getState().showMessage(type, text);
}
