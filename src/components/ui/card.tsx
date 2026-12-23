import { cn } from "cn";
import type * as React from "react";

function Card({
  className,
  size = "default",
  ...props
}: React.ComponentProps<"div"> & { size?: "default" | "sm" | "lg" }) {
  return (
    <div
      data-slot="card"
      data-size={size}
      className={cn(
        "group/card flex flex-col gap-4 rounded-3xl bg-card p-6 text-card-foreground shadow-card data-[size=sm]:p-4 md:px-7 md:data-[size=lg]:px-8 md:data-[size=sm]:p-4.5 md:data-[size=lg]:py-7",
        className,
      )}
      {...props}
    />
  );
}

export { Card };
