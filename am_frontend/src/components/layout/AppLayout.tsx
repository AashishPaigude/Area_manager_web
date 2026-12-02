import { SidebarProvider } from "@/components/ui/sidebar";
import { AppSidebar } from "./AppSidebar";
import { TopBar } from "./TopBar";

interface AppLayoutProps {
  children: React.ReactNode;
}

export function AppLayout({ children }: AppLayoutProps) {
  return (
    <SidebarProvider>
      <div className="min-h-screen flex w-full max-w-full overflow-x-hidden">
        <AppSidebar />
        <div className="flex-1 flex flex-col min-w-0 w-full overflow-x-hidden">
          <TopBar />
          <main className="flex-1 overflow-y-auto overflow-x-hidden p-3 md:p-4 bg-surface-sunken max-w-full">
            {children}
          </main>
        </div>
      </div>
    </SidebarProvider>
  );
}
