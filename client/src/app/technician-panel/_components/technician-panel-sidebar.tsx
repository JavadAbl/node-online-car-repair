"use client";

import {
  Sidebar,
  SidebarContent,
  SidebarFooter,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarHeader,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarTrigger,
} from "@/components/ui/sidebar";
import { ClipboardList, Wrench } from "lucide-react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useAppSelector } from "@/lib/hooks/use-state";
import { cn } from "@/lib/shared/utils";

export default function TechnicianPanelSidebar() {
  const pathname = usePathname();
  const mobile = useAppSelector((state) => state.auth.user?.mobile);

  return (
    <Sidebar className="bg-sidebar text-sidebar-foreground border-r border-sidebar-border">
      <SidebarHeader className="flex flex-row items-center justify-between px-4 py-3 border-b border-sidebar-border">
        <h2 className="text-base font-semibold">Technician Panel</h2>
        <SidebarTrigger />
      </SidebarHeader>

      <SidebarContent className="px-2">
        <SidebarGroup className="my-1">
          <SidebarGroupLabel>Work</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              <SidebarMenuItem>
                <SidebarMenuButton
                  asChild
                  className={cn(
                    "rounded-md hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                    pathname.startsWith("/technician-panel/cartable") &&
                      "bg-sidebar-accent text-sidebar-accent-foreground",
                  )}
                >
                  <Link
                    href="/technician-panel/cartable"
                    className="flex items-center gap-2"
                  >
                    <ClipboardList className="h-4 w-4" />
                    <span>Job Cartable</span>
                  </Link>
                </SidebarMenuButton>
              </SidebarMenuItem>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="border-t border-sidebar-border p-3">
        <div className="flex items-center gap-3 px-2 py-2 rounded-md bg-sidebar-accent">
          <div className="flex h-8 w-8 items-center justify-center rounded-md bg-sidebar-primary text-sidebar-primary-foreground">
            <Wrench className="h-4 w-4" />
          </div>
          <div className="flex min-w-0 flex-col text-sm leading-none">
            <span className="truncate font-medium">{mobile || "Technician"}</span>
            <span className="mt-1 text-xs text-muted-foreground">Technician</span>
          </div>
        </div>
      </SidebarFooter>
    </Sidebar>
  );
}
