"use client";

import { Cropper as CropperPrimitive } from "@origin-space/image-cropper";
import type * as React from "react";

import { cn } from "@/lib/utils";

function Cropper({
  className,
  ...props
}: React.ComponentProps<typeof CropperPrimitive.Root>) {
  return (
    <CropperPrimitive.Root
      data-slot="cropper"
      className={cn(
        "relative flex w-full cursor-move touch-none items-center justify-center overflow-hidden rounded-md border bg-muted outline-none focus-visible:ring-2 focus-visible:ring-ring/30",
        className,
      )}
      {...props}
    />
  );
}

function CropperDescription({
  className,
  children = "Usa la rueda del mouse o gesto de pinza para hacer zoom. Arrastra o usa las flechas para mover la imagen dentro del área de recorte.",
  ...props
}: React.ComponentProps<typeof CropperPrimitive.Description>) {
  return (
    <CropperPrimitive.Description
      data-slot="cropper-description"
      className={cn("sr-only", className)}
      {...props}
    >
      {children}
    </CropperPrimitive.Description>
  );
}

function CropperImage({
  className,
  ...props
}: React.ComponentProps<typeof CropperPrimitive.Image>) {
  return (
    <CropperPrimitive.Image
      data-slot="cropper-image"
      className={cn(
        "pointer-events-none size-full select-none object-cover",
        className,
      )}
      {...props}
    />
  );
}

function CropperCropArea({
  className,
  ...props
}: React.ComponentProps<typeof CropperPrimitive.CropArea>) {
  return (
    <CropperPrimitive.CropArea
      data-slot="cropper-crop-area"
      className={cn(
        "pointer-events-none absolute rounded-full border-2 border-background shadow-[0_0_0_9999px_rgba(0,0,0,0.6)]",
        className,
      )}
      {...props}
    />
  );
}

export { Cropper, CropperCropArea, CropperDescription, CropperImage };
