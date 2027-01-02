import { mergeProps } from "@base-ui/react/merge-props"
import { useRender } from "@base-ui/react/use-render"
import { cva, type VariantProps } from "class-variance-authority"

import { cn } from "@/lib/utils"

const badgeVariants = cva(
  "group/badge inline-flex w-fit shrink-0 items-center justify-center gap-1 overflow-hidden rounded-[6px] border border-transparent px-2 py-1 text-[11px] leading-none font-medium whitespace-nowrap transition-colors duration-150 focus-visible:border-ring focus-visible:ring-[2px] focus-visible:ring-ring/40 has-data-[icon=inline-end]:pr-1.5 has-data-[icon=inline-start]:pl-1.5 aria-invalid:border-destructive aria-invalid:ring-destructive/20 [&>svg]:pointer-events-none [&>svg]:size-3!",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground [a]:hover:bg-primary/90",
        secondary:
          "bg-slate-100 text-slate-700 [a]:hover:bg-slate-200/80",
        optimized:
          "bg-teal-50 text-[#065F53] border-teal-200/70",
        original:
          "bg-slate-100 text-slate-600 border-slate-200/80",
        completed:
          "bg-emerald-50 text-emerald-700 border-emerald-200/70",
        pending:
          "bg-amber-50 text-amber-700 border-amber-200/70",
        destructive:
          "bg-rose-50 text-rose-700 border-rose-200/70 focus-visible:ring-destructive/20",
        outline:
          "border-slate-200 text-slate-700 bg-white [a]:hover:bg-slate-50",
        ghost:
          "hover:bg-muted hover:text-muted-foreground",
        link: "text-primary underline-offset-4 hover:underline",
      },
    },
    defaultVariants: {
      variant: "default",
    },
  }
)

function Badge({
  className,
  variant = "default",
  render,
  ...props
}: useRender.ComponentProps<"span"> & VariantProps<typeof badgeVariants>) {
  return useRender({
    defaultTagName: "span",
    props: mergeProps<"span">(
      {
        className: cn(badgeVariants({ variant }), className),
      },
      props
    ),
    render,
    state: {
      slot: "badge",
      variant,
    },
  })
}

export { Badge, badgeVariants }
