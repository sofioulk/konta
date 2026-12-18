import { cn } from "@/utils/cn";
export function Button({ className, variant = "default", ...p }) {
  return (
    <button
      className={cn("btn", variant === "primary" && "btn-primary", className)}
      {...p}
    />
  );
}
