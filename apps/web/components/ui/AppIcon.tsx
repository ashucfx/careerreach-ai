"use client";

import Image from "next/image";

export interface AppIconProps {
  name: string;
  size?: number;
  className?: string;
}

export function AppIcon({ name, size = 19, className }: AppIconProps) {
  return (
    <Image
      src={`/brand/icons/${name}.svg`}
      alt=""
      width={size}
      height={size}
      aria-hidden="true"
      className={className}
    />
  );
}
