import { SidebarProvider } from "@/components/ui/sidebar";
import Auth from "@/components/shared/utils/auth";
import { cn } from "@/lib/shared/utils";
import { Background_Gradient } from "@/lib/shared/styles-classes";
import SidebarEdgeTab from "@/app/admin/components/sidebar-edge-tab";
import TechnicianPanelSidebar from "./_components/technician-panel-sidebar";

export default function TechnicianPanelLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  return (
    <Auth>
      <SidebarProvider>
        <TechnicianPanelSidebar />
        <SidebarEdgeTab />
        <div className={cn("grow shrink bg-background", Background_Gradient)}>
          {children}
        </div>
      </SidebarProvider>
    </Auth>
  );
}
