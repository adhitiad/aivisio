"use client";

import { toast as sonnerToast } from "sonner";

type ToastOptions = {
  title?: string;
  description?: string;
  variant?: "default" | "destructive";
  duration?: number;
};

/**
 * Kompatibilitas API lama (`toast({ title, description, variant })`) di atas
 * Sonner, komponen toast resmi shadcn/ui. Tidak ada state toast buatan sendiri.
 */
function toast({ title, description, variant, duration }: ToastOptions) {
  const options = { description, duration };
  if (variant === "destructive") return sonnerToast.error(title ?? "", options);
  return sonnerToast(title ?? "", options);
}

function useToast() {
  return {
    toast,
    dismiss: (id?: string | number) => {
      if (id !== undefined) sonnerToast.dismiss(id);
    },
  };
}

export { toast, useToast };
