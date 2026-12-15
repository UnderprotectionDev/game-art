import { NavigationMenu as NavigationMenuPrimitive } from "@base-ui/react/navigation-menu";
import { cva } from "class-variance-authority";
import { ChevronDownIcon } from "lucide-react";

import { cn } from "../lib/utils";

/*
 * Paper: Components · Navigation + menus › Card · Navigation Menu (Parked ·
 * out of MVP). Closed menu triggers are raised #50545B (they open a menu and
 * hold no value); an open trigger sinks into the well; plain links stay
 * flat. The panel is the shared MENU surface (#141414, 1px #0A0A0A edge,
 * radius 12, hard 4px drop shadow, no bevel, 8px inset).
 */
function NavigationMenu({
  align = "start",
  className,
  children,
  ...props
}: NavigationMenuPrimitive.Root.Props &
  Pick<NavigationMenuPrimitive.Positioner.Props, "align">) {
  return (
    <NavigationMenuPrimitive.Root
      data-slot="navigation-menu"
      className={cn(
        "group/navigation-menu relative flex max-w-max flex-1 items-center justify-center",
        className
      )}
      {...props}
    >
      {children}
      <NavigationMenuPositioner align={align} />
    </NavigationMenuPrimitive.Root>
  );
}

function NavigationMenuList({
  className,
  ...props
}: React.ComponentPropsWithRef<typeof NavigationMenuPrimitive.List>) {
  return (
    <NavigationMenuPrimitive.List
      data-slot="navigation-menu-list"
      className={cn(
        "group flex flex-1 list-none items-center justify-center gap-1",
        className
      )}
      {...props}
    />
  );
}

function NavigationMenuItem({
  className,
  ...props
}: React.ComponentPropsWithRef<typeof NavigationMenuPrimitive.Item>) {
  return (
    <NavigationMenuPrimitive.Item
      data-slot="navigation-menu-item"
      className={cn("relative", className)}
      {...props}
    />
  );
}

// Paper: top-level items share one quiet face: 36px, radius 7, 14/20 600
// muted text, flat #333333 hover. Open, a trigger sinks into a #141414 well
// with a 1px #0A0A0A edge and 700 text.
const navigationMenuTriggerStyle = cva(
  "group/navigation-menu-trigger rounded-button text-data text-workbench-muted-text hover:bg-workbench-panel hover:text-workbench-text focus-visible:ring-workbench-focus focus-visible:ring-offset-workbench-background data-popup-open:border-pixel-edge data-popup-open:bg-workbench-preview data-popup-open:text-workbench-text data-popup-open:shadow-recessed disabled:text-workbench-utility-disabled-text data-disabled:text-workbench-utility-disabled-text inline-flex h-9 w-max items-center justify-center gap-[6px] border border-transparent bg-transparent px-3 font-sans leading-5 font-semibold outline-none focus-visible:ring-2 focus-visible:ring-offset-2 disabled:pointer-events-none data-disabled:pointer-events-none data-popup-open:font-bold"
);

function NavigationMenuTrigger({
  className,
  children,
  ...props
}: NavigationMenuPrimitive.Trigger.Props) {
  return (
    <NavigationMenuPrimitive.Trigger
      data-slot="navigation-menu-trigger"
      className={cn(navigationMenuTriggerStyle(), "group", className)}
      {...props}
    >
      {children}
      <ChevronDownIcon
        className="size-3.5 shrink-0 transition duration-120 group-data-open/navigation-menu-trigger:rotate-180 group-data-popup-open/navigation-menu-trigger:rotate-180"
        aria-hidden="true"
      />
    </NavigationMenuPrimitive.Trigger>
  );
}

function NavigationMenuContent({
  className,
  ...props
}: NavigationMenuPrimitive.Content.Props) {
  return (
    <NavigationMenuPrimitive.Content
      data-slot="navigation-menu-content"
      className={cn(
        "data-ending-style:data-activation-direction=left:translate-x-[50%] data-ending-style:data-activation-direction=right:translate-x-[-50%] data-starting-style:data-activation-direction=left:translate-x-[-50%] data-starting-style:data-activation-direction=right:translate-x-[50%] group-data-[viewport=false]/navigation-menu:border-pixel-edge group-data-[viewport=false]/navigation-menu:bg-workbench-preview group-data-[viewport=false]/navigation-menu:text-workbench-text data-[motion=from-end]:slide-in-from-right-52 data-[motion=from-start]:slide-in-from-left-52 data-[motion=to-end]:slide-out-to-right-52 data-[motion=to-start]:slide-out-to-left-52 data-[motion^=from-]:animate-in data-[motion^=from-]:fade-in data-[motion^=to-]:animate-out data-[motion^=to-]:fade-out group-data-[viewport=false]/navigation-menu:data-open:animate-in group-data-[viewport=false]/navigation-menu:data-open:fade-in-0 group-data-[viewport=false]/navigation-menu:data-open:zoom-in-95 group-data-[viewport=false]/navigation-menu:data-closed:animate-out group-data-[viewport=false]/navigation-menu:data-closed:fade-out-0 group-data-[viewport=false]/navigation-menu:data-closed:zoom-out-95 group-data-[viewport=false]/navigation-menu:rounded-overlay group-data-[viewport=false]/navigation-menu:shadow-menu h-full w-auto p-2 transition-[opacity,transform,translate] duration-120 ease-[cubic-bezier(0.22,1,0.36,1)] group-data-[viewport=false]/navigation-menu:border group-data-[viewport=false]/navigation-menu:duration-120 data-ending-style:opacity-0 data-starting-style:opacity-0 **:data-[slot=navigation-menu-link]:focus:outline-none",
        className
      )}
      {...props}
    />
  );
}

function NavigationMenuPositioner({
  className,
  side = "bottom",
  sideOffset = 8,
  align = "start",
  alignOffset = 0,
  ...props
}: NavigationMenuPrimitive.Positioner.Props) {
  return (
    <NavigationMenuPrimitive.Portal>
      <NavigationMenuPrimitive.Positioner
        side={side}
        sideOffset={sideOffset}
        align={align}
        alignOffset={alignOffset}
        className={cn(
          "isolate z-50 h-(--positioner-height) w-(--positioner-width) max-w-(--available-width) transition-[top,left,right,bottom] duration-120 ease-[cubic-bezier(0.22,1,0.36,1)] data-instant:transition-none data-[side=bottom]:before:top-[-10px] data-[side=bottom]:before:right-0 data-[side=bottom]:before:left-0",
          className
        )}
        {...props}
      >
        <NavigationMenuPrimitive.Popup className="data-[ending-style]:easing-[ease] xs:w-(--popup-width) rounded-overlay border-pixel-edge bg-workbench-preview text-workbench-text shadow-menu relative h-(--popup-height) w-(--popup-width) origin-(--transform-origin) border font-sans transition-[opacity,transform,width,height,scale,translate] duration-120 ease-[cubic-bezier(0.22,1,0.36,1)] outline-none data-ending-style:scale-90 data-ending-style:opacity-0 data-ending-style:duration-120 data-starting-style:scale-90 data-starting-style:opacity-0">
          <NavigationMenuPrimitive.Viewport className="relative size-full overflow-hidden" />
        </NavigationMenuPrimitive.Popup>
      </NavigationMenuPrimitive.Positioner>
    </NavigationMenuPrimitive.Portal>
  );
}

function NavigationMenuLink({
  className,
  ...props
}: NavigationMenuPrimitive.Link.Props) {
  return (
    <NavigationMenuPrimitive.Link
      data-slot="navigation-menu-link"
      className={cn(
        // Paper: top-level links share the trigger's quiet face.
        "rounded-button text-data text-workbench-muted-text hover:bg-workbench-panel hover:text-workbench-text focus-visible:ring-workbench-focus focus-visible:ring-offset-workbench-background flex h-9 items-center gap-2 border border-transparent px-3 font-sans leading-5 font-semibold outline-none focus-visible:ring-2 focus-visible:ring-offset-2 [&_svg:not([class*='size-'])]:size-4",
        // Paper: panel links (12px padding, radius 6) stack a 14/20 600 title
        // over a 13/18 muted description; the highlight is flat #444444.
        "in-data-[slot=navigation-menu-content]:rounded-control in-data-[slot=navigation-menu-content]:text-label in-data-[slot=navigation-menu-content]:hover:bg-workbench-menu-highlight in-data-[slot=navigation-menu-content]:focus-visible:bg-workbench-menu-highlight in-data-[slot=navigation-menu-content]:hover:text-workbench-text in-data-[slot=navigation-menu-content]:h-auto in-data-[slot=navigation-menu-content]:flex-col in-data-[slot=navigation-menu-content]:items-stretch in-data-[slot=navigation-menu-content]:gap-1 in-data-[slot=navigation-menu-content]:border-0 in-data-[slot=navigation-menu-content]:p-3 in-data-[slot=navigation-menu-content]:leading-[18px] in-data-[slot=navigation-menu-content]:font-normal in-data-[slot=navigation-menu-content]:focus-visible:ring-offset-0",
        className
      )}
      {...props}
    />
  );
}

function NavigationMenuIndicator({
  className,
  ...props
}: React.ComponentPropsWithRef<typeof NavigationMenuPrimitive.Icon>) {
  return (
    <NavigationMenuPrimitive.Icon
      data-slot="navigation-menu-indicator"
      className={cn(
        "data-[state=hidden]:animate-out data-[state=hidden]:fade-out data-[state=visible]:animate-in data-[state=visible]:fade-in top-full z-1 flex h-1.5 items-end justify-center overflow-hidden duration-120",
        className
      )}
      {...props}
    >
      <div className="bg-border relative top-[60%] h-2 w-2 rotate-45" />
    </NavigationMenuPrimitive.Icon>
  );
}

export {
  NavigationMenu,
  NavigationMenuContent,
  NavigationMenuIndicator,
  NavigationMenuItem,
  NavigationMenuLink,
  NavigationMenuList,
  NavigationMenuTrigger,
  navigationMenuTriggerStyle,
  NavigationMenuPositioner,
};
