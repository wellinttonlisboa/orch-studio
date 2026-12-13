// The developer: name and e-mail come from git (the e-mail is the developer's id in orch); the avatar is orch's own.
export interface Profile {
  user: string;
  name: string;
  email: string;
  login: string;
  host: string;
  client: string;
  since: string;
  fromGit: boolean;
  avatar: string | null; // data:image/...;base64,...
}

export function initials(name: string, email = ""): string {
  const words = (name || email.split("@")[0] || "?")
    .trim()
    .split(/[\s._-]+/)
    .filter(Boolean);
  const first = words[0]?.[0] ?? "?";
  const last = words.length > 1 ? words[words.length - 1]![0] : "";
  return (first + last).toUpperCase();
}

export const EMAIL = /^[^@\s]+@[^@\s]+\.[^@\s]+$/;
