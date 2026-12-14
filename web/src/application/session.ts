export type SessionInfo = {
  version: string;
  port: number;
  editor?: string;
  webUi?: {
    ok: boolean;
    fix: string;
  };
};
