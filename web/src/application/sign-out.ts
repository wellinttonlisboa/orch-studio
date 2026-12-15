import type { StudioApi } from "./ports.ts";

/**
 * Signs a paired remote device out: revokes its server-side session and clears the httpOnly device cookie,
 * then forgets the local pairing hint and reloads, so the app opens on the pairing (touch) or key screen.
 * Returns false when the server refused, so the device stays signed in.
 */
export async function signOutPairedDevice(
  api: Pick<StudioApi, "devicesSignOut">,
  deps: { clearPairedHint: () => void; reload: () => void },
): Promise<boolean> {
  try {
    await api.devicesSignOut();
  } catch {
    return false;
  }
  deps.clearPairedHint();
  deps.reload();
  return true;
}
