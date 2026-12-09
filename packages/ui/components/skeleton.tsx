import { cn } from "@poynt/ui";

// `bg-muted`, ikke shadcn-standarden `bg-accent`: aksentfargen vår er rosa, og
// rosa plassholdere leses som feil/varsel i stedet for «laster».
function Skeleton({ className, ...props }: React.ComponentProps<"div">) {
  return (
    <div
      data-slot="skeleton"
      className={cn("bg-muted animate-pulse rounded-md", className)}
      {...props}
    />
  );
}

export { Skeleton };
