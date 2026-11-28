import { useEffect, useState } from "react";
import {
  LayoutDashboard,
  Building2,
  CreditCard,
  Receipt,
  Settings,
  ScrollText,
  Shield,
  Crown,
  Boxes,
  BookOpen,
  FileText,
  ChevronRight,
  Inbox,
  LifeBuoy,
  Newspaper,
  CalendarDays,
  Mail,
  UserCog,
  LogOut,
} from "lucide-react";
import { NavLink } from "@/components/NavLink";
import { useLocation, useNavigate } from "react-router-dom";
import {
  Collapsible,
  CollapsibleContent,
  CollapsibleTrigger,
} from "@/components/ui/collapsible";
import {
  Sidebar,
  SidebarContent,
  SidebarGroup,
  SidebarGroupContent,
  SidebarGroupLabel,
  SidebarMenu,
  SidebarMenuButton,
  SidebarMenuItem,
  SidebarMenuSub,
  SidebarMenuSubButton,
  SidebarMenuSubItem,
  SidebarHeader,
  SidebarFooter,
  useSidebar,
} from "@/components/ui/sidebar";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { api } from "@/lib/api";

const mainItems = [
  { title: "Dashboard", url: "/", icon: LayoutDashboard },
  { title: "Subscriptions", url: "/subscriptions", icon: CreditCard },
  { title: "Modules", url: "/modules", icon: Boxes },
  { title: "Tenants", url: "/tenants", icon: Building2 },
  { title: "Knowledge Library", url: "/knowledge", icon: BookOpen },
  { title: "Insights", url: "/insights", icon: Newspaper },
  { title: "Newsletter", url: "/newsletter", icon: Mail },
  { title: "Events", url: "/events", icon: CalendarDays },
  { title: "Contact Requests", url: "/contact-requests", icon: Inbox },
  { title: "Support Tickets", url: "/support-tickets", icon: LifeBuoy },
];

const templateItems = [
  { title: "Contract template", url: "/contract-templates" },
  { title: "Policy template", url: "/policy-templates" },
];

const systemItems = [
  // { title: "Audit Logs", url: "/audit-logs", icon: ScrollText },
  { title: "Settings", url: "/settings", icon: Settings },
  { title: "Transactions", url: "/transactions", icon: Receipt },
  { title: "Admin Users", url: "/admin-users", icon: UserCog },
];

type profileData = {
  firstName: string;
  lastName: string;
  email: string;
};

export function AdminSidebar() {
  const { state } = useSidebar();
  const collapsed = state === "collapsed";
  const location = useLocation();
  const isActive = (path: string) =>
    path === "/"
      ? location.pathname === "/"
      : location.pathname.startsWith(path);

  const templatesActive = templateItems.some((item) => isActive(item.url));
  const [templatesOpen, setTemplatesOpen] = useState(templatesActive);
  useEffect(() => {
    if (templatesActive) setTemplatesOpen(true);
  }, [templatesActive]);

  const queryClient = useQueryClient();
  const navigate = useNavigate();

  // The API has no server-side session to end — the token is all there is.
  // Clearing the query cache too matters: otherwise the next person to sign
  // in on this browser would briefly see the previous user's profile.
  const handleLogout = () => {
    localStorage.removeItem("adminToken");
    queryClient.clear();
    navigate("/login", { replace: true });
  };

  const { data, isLoading, isError } = useQuery<profileData>({
    queryKey: ["superadmin-profile"],
    queryFn: async () => {
      const res = await api.get("/auth/me");
      // console.log(res.data.data);
      return res.data?.data ?? res.data;
    },
    staleTime: 2 * 60 * 1000,
  });
  return (
    <Sidebar collapsible="icon">
      <SidebarHeader className="p-4">
        <div className="flex items-center gap-3">
          <div className="gradient-primary rounded-lg p-2 shadow-glow">
            <Crown className="h-5 w-5 text-primary-foreground" />
          </div>
          {!collapsed && (
            <div>
              <h1 className="text-lg font-bold tracking-tight text-foreground">
                Lexora
              </h1>
              <p className="text-xs text-muted-foreground">Platform Admin</p>
            </div>
          )}
        </div>
      </SidebarHeader>

      <SidebarContent>
        <SidebarGroup>
          <SidebarGroupLabel>Main</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {mainItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild isActive={isActive(item.url)}>
                    <NavLink to={item.url} end={item.url === "/"}>
                      <item.icon className="h-4 w-4" />
                      {!collapsed && <span>{item.title}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}

              <Collapsible
                open={templatesOpen}
                onOpenChange={setTemplatesOpen}
                className="group/collapsible"
              >
                <SidebarMenuItem>
                  <CollapsibleTrigger asChild>
                    <SidebarMenuButton isActive={templatesActive}>
                      <FileText className="h-4 w-4" />
                      {!collapsed && (
                        <>
                          <span>Templates</span>
                          <ChevronRight className="ml-auto h-4 w-4 transition-transform group-data-[state=open]/collapsible:rotate-90" />
                        </>
                      )}
                    </SidebarMenuButton>
                  </CollapsibleTrigger>
                  <CollapsibleContent>
                    <SidebarMenuSub>
                      {templateItems.map((item) => (
                        <SidebarMenuSubItem key={item.title}>
                          <SidebarMenuSubButton
                            asChild
                            isActive={isActive(item.url)}
                          >
                            <NavLink to={item.url}>
                              <span>{item.title}</span>
                            </NavLink>
                          </SidebarMenuSubButton>
                        </SidebarMenuSubItem>
                      ))}
                    </SidebarMenuSub>
                  </CollapsibleContent>
                </SidebarMenuItem>
              </Collapsible>
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>

        <SidebarGroup>
          <SidebarGroupLabel>System</SidebarGroupLabel>
          <SidebarGroupContent>
            <SidebarMenu>
              {systemItems.map((item) => (
                <SidebarMenuItem key={item.title}>
                  <SidebarMenuButton asChild isActive={isActive(item.url)}>
                    <NavLink to={item.url}>
                      <item.icon className="h-4 w-4" />
                      {!collapsed && <span>{item.title}</span>}
                    </NavLink>
                  </SidebarMenuButton>
                </SidebarMenuItem>
              ))}
            </SidebarMenu>
          </SidebarGroupContent>
        </SidebarGroup>
      </SidebarContent>

      <SidebarFooter className="p-4 gap-2">
        {!collapsed && (
          <div className="flex items-center gap-3 rounded-lg bg-muted p-3">
            <div className="gradient-accent h-8 w-8 shrink-0 rounded-full flex items-center justify-center">
              <span className="text-xs font-semibold text-primary-foreground">
                {data?.firstName?.[0]?.toUpperCase()}
                {data?.lastName?.[0]?.toUpperCase()}
              </span>
            </div>
            <div className="min-w-0">
              <p className="text-sm font-medium text-foreground truncate">
                {data?.firstName + " " + data?.lastName}
              </p>
              <p className="text-xs text-muted-foreground truncate">
                {data?.email}
              </p>
            </div>
          </div>
        )}
        <SidebarMenu>
          <SidebarMenuItem>
            <SidebarMenuButton
              onClick={handleLogout}
              tooltip="Log out"
              className="text-destructive hover:text-destructive"
            >
              <LogOut className="h-4 w-4" />
              {!collapsed && <span>Log out</span>}
            </SidebarMenuButton>
          </SidebarMenuItem>
        </SidebarMenu>
      </SidebarFooter>
    </Sidebar>
  );
}
