import { Avatar, AvatarFallback, AvatarImage } from "../../../shared/ui/primitives/avatar.tsx";
import { initials, type Profile } from "../../../domain/profile.ts";
import { cn } from "../../../shared/lib/cn.ts";

export function SettingsAvatar({
  profile,
  size = 64,
  className,
}: {
  profile: Pick<Profile, "name" | "email" | "avatar">;
  size?: number;
  className?: string;
}) {
  const init = initials(profile.name, profile.email);
  return (
    <Avatar
      className={cn("shrink-0 border-2 border-text font-semibold text-[#c4b5fd]", className)}
      style={{ width: size, height: size }}
    >
      {profile.avatar ? <AvatarImage src={profile.avatar} alt="" /> : null}
      <AvatarFallback className="bg-transparent text-inherit" style={{ fontSize: size / 3.2 }}>
        {init}
      </AvatarFallback>
    </Avatar>
  );
}
