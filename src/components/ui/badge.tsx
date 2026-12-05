import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const badgeVariants = cva(
  "inline-flex w-fit shrink-0 items-center justify-center gap-1 whitespace-nowrap rounded-md border px-1.5 py-0.5 text-xs font-medium [&>svg]:size-3 [&>svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "border-transparent bg-primary text-primary-foreground",
        secondary: "border-transparent bg-secondary text-secondary-foreground",
        outline: "border-border bg-background text-foreground",
        high: "border-[var(--high-border)] bg-[var(--high-bg)] text-[var(--high-fg)]",
        medium: "border-[var(--medium-border)] bg-[var(--medium-bg)] text-[var(--medium-fg)]",
        low: "border-[var(--low-border)] bg-[var(--low-bg)] text-[var(--low-fg)]",
        unknown: "border-[var(--unknown-border)] bg-[var(--unknown-bg)] text-[var(--unknown-fg)]",
      },
    },
    defaultVariants: { variant: "default" },
  },
);

function Badge({ className, variant, ...props }: React.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return <span data-slot="badge" className={cn(badgeVariants({ variant }), className)} {...props} />;
}

export { Badge, badgeVariants };
