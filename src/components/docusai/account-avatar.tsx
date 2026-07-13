import { Avatar as OreoAvatar } from "@oreo-design/avatar/react";

import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { cn } from "@/lib/utils";

const OREO_VARIANT_ALPHABET = "abcdefghijklmnopqrstuvwxyz0123456789";
const OREO_PALETTES = [
  "grapefruit",
  "aurora-pink",
  "jade-cream",
  "peach-cream",
  "rose-milk",
  "sunset-punch",
] as const;

function hashAccountName(value: string) {
  let hash = 0x811c9dc5;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 0x01000193);
  }

  return hash >>> 0;
}

function stableVariantId(hash: number) {
  let output = "";
  let current = hash;

  for (let index = 0; index < 4; index += 1) {
    output += OREO_VARIANT_ALPHABET[current % OREO_VARIANT_ALPHABET.length];
    current = Math.imul(current ^ (current >>> 13), 0x85ebca6b) >>> 0;
  }

  return output || "hqhb";
}

function avatarStyleFromName(name: string) {
  const hash = hashAccountName(name || "DocusAI user");

  return {
    hue: hash % 360,
    palette: OREO_PALETTES[hash % OREO_PALETTES.length],
    variantId: stableVariantId(hash),
  };
}

type AccountAvatarProps = {
  avatarUrl?: string | null;
  className?: string;
  name: string;
  size?: number;
};

export function AccountAvatar({
  avatarUrl,
  className,
  name,
  size = 28,
}: AccountAvatarProps) {
  const avatarStyle = avatarStyleFromName(name);

  return (
    <Avatar
      className={cn(
        "overflow-hidden rounded-full after:border-0 after:rounded-full [&_svg]:block [&_svg]:size-full",
        className,
      )}
      data-slot="account-avatar"
      style={{ height: size, width: size }}
    >
      {avatarUrl ? (
        <AvatarImage alt={name} className="rounded-full" src={avatarUrl} />
      ) : null}
      <AvatarFallback className="overflow-hidden rounded-full p-0">
        <OreoAvatar
          appearance="dark"
          drift={8}
          palette={avatarStyle.palette}
          shape="silk"
          size={size}
          tone={{ hue: avatarStyle.hue }}
          variantId={avatarStyle.variantId}
        />
      </AvatarFallback>
    </Avatar>
  );
}
