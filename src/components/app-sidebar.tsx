import { Fragment, useState } from "react";
import { Link, useLocation } from "@tanstack/react-router";
import {
  LayoutDashboard,
  Users,
  CalendarDays,
  CalendarClock,
  MessageSquare,
  ContactRound,
  Send,
  Briefcase,
  Stethoscope,
  Settings,
  LogOut,
  ShieldCheck,
  BarChart3,
  ChevronDown,
  List,
} from "lucide-react";
import { useAuth } from "@/lib/auth-context";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { cn } from "@/lib/utils";

const navItems = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard, adminOnly: false },
  { to: "/agenda", label: "Agenda", icon: CalendarClock, adminOnly: false },
  { to: "/patients", label: "Pacientes", icon: Users, adminOnly: false },
] as const;

export function SidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const { user, role, signOut, isAdmin } = useAuth();
  const location = useLocation();
  const visible = navItems.filter((i) => !i.adminOnly || isAdmin);
  const appointmentsActive = ["/appointments", "/appointment-reports"].some((path) =>
    location.pathname.startsWith(path),
  );
  const settingsActive = [
    "/settings",
    "/mass-messages",
    "/templates",
    "/whatsapp-contacts",
    "/services",
    "/convenios",
  ].some((path) => location.pathname.startsWith(path));
  const [appointmentsOpen, setAppointmentsOpen] = useState(appointmentsActive);
  const [settingsOpen, setSettingsOpen] = useState(settingsActive);

  return (
    <div className="flex h-full flex-col bg-sidebar text-sidebar-foreground">
      <div className="px-5 py-4 flex items-center gap-2 border-b border-sidebar-border">
        <Stethoscope className="size-6 text-sidebar-primary" />
        <span className="font-semibold tracking-tight">ClinicaERP</span>
      </div>

      <nav className="flex-1 px-3 py-3 space-y-1 overflow-y-auto">
        {visible.map((item) => {
          const active = location.pathname.startsWith(item.to);
          const Icon = item.icon;
          return (
            <Fragment key={item.to}>
              <Link
                to={item.to}
                onClick={onNavigate}
                className={cn(
                  "flex items-center gap-3 px-3 py-2.5 rounded-md text-sm transition-colors min-h-11",
                  active
                    ? "bg-sidebar-primary text-sidebar-primary-foreground"
                    : "text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                )}
              >
                <Icon className="size-4 shrink-0" />
                <span className="truncate">{item.label}</span>
              </Link>
              {item.to === "/agenda" ? (
                <Collapsible open={appointmentsOpen} onOpenChange={setAppointmentsOpen}>
                  <CollapsibleTrigger asChild>
                    <Button
                      variant="ghost"
                      className={cn(
                        "w-full min-h-11 justify-start gap-3 px-3 py-2.5 text-sm font-normal text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                        appointmentsActive && "bg-sidebar-accent text-sidebar-accent-foreground",
                      )}
                    >
                      <CalendarDays className="size-4 shrink-0" />
                      <span className="flex-1 truncate text-left">Agendamentos</span>
                      <ChevronDown
                        className={cn(
                          "size-4 transition-transform",
                          appointmentsOpen && "rotate-180",
                        )}
                      />
                    </Button>
                  </CollapsibleTrigger>
                  <CollapsibleContent className="mt-1 space-y-1 pl-4">
                    <AppointmentSubmenuLink
                      to="/appointments"
                      label="Lista de agendamentos"
                      icon={List}
                      active={location.pathname === "/appointments"}
                      onNavigate={onNavigate}
                    />
                    <AppointmentSubmenuLink
                      to="/appointment-reports"
                      label="Relatórios por convênio"
                      icon={BarChart3}
                      active={location.pathname.startsWith("/appointment-reports")}
                      onNavigate={onNavigate}
                    />
                  </CollapsibleContent>
                </Collapsible>
              ) : null}
            </Fragment>
          );
        })}
        <Collapsible open={settingsOpen} onOpenChange={setSettingsOpen}>
          <CollapsibleTrigger asChild>
            <Button
              variant="ghost"
              className={cn(
                "w-full min-h-11 justify-start gap-3 px-3 py-2.5 text-sm font-normal text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
                settingsActive && "bg-sidebar-accent text-sidebar-accent-foreground",
              )}
            >
              <Settings className="size-4 shrink-0" />
              <span className="flex-1 truncate text-left">Configurações</span>
              <ChevronDown
                className={cn("size-4 transition-transform", settingsOpen && "rotate-180")}
              />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent className="mt-1 space-y-1 pl-4">
            <SettingsSubmenuLink
              to="/mass-messages"
              label="Mensagens em Massa"
              icon={Send}
              active={location.pathname.startsWith("/mass-messages")}
              onNavigate={onNavigate}
            />
            <SettingsSubmenuLink
              to="/templates"
              label="Templates WhatsApp"
              icon={MessageSquare}
              active={location.pathname.startsWith("/templates")}
              onNavigate={onNavigate}
            />
            <SettingsSubmenuLink
              to="/whatsapp-contacts"
              label="Contatos WhatsApp"
              icon={ContactRound}
              active={location.pathname.startsWith("/whatsapp-contacts")}
              onNavigate={onNavigate}
            />
            {isAdmin ? (
              <SettingsSubmenuLink
                to="/services"
                label="Tipos de Serviço"
                icon={Briefcase}
                active={location.pathname.startsWith("/services")}
                onNavigate={onNavigate}
              />
            ) : null}
            <SettingsSubmenuLink
              to="/convenios"
              label="Convênios"
              icon={ShieldCheck}
              active={location.pathname.startsWith("/convenios")}
              onNavigate={onNavigate}
            />
            {isAdmin ? (
              <SettingsSubmenuLink
                to="/settings"
                label="Configurações gerais"
                icon={Settings}
                active={location.pathname.startsWith("/settings")}
                onNavigate={onNavigate}
              />
            ) : null}
          </CollapsibleContent>
        </Collapsible>
      </nav>

      <div className="px-3 py-3 border-t border-sidebar-border space-y-2">
        <div className="px-2 text-xs text-sidebar-foreground/60">
          <div className="truncate font-medium text-sidebar-foreground">{user?.email}</div>
          <div className="capitalize">{role ?? "—"}</div>
        </div>
        <Button
          variant="ghost"
          size="sm"
          className="w-full justify-start text-sidebar-foreground/80 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
          onClick={() => void signOut()}
        >
          <LogOut className="size-4 mr-2" /> Sair
        </Button>
      </div>
    </div>
  );
}

function SettingsSubmenuLink({
  to,
  label,
  icon: Icon,
  active,
  onNavigate,
}: {
  to:
    | "/mass-messages"
    | "/templates"
    | "/whatsapp-contacts"
    | "/services"
    | "/convenios"
    | "/settings";
  label: string;
  icon: typeof Settings;
  active: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      to={to}
      onClick={onNavigate}
      className={cn(
        "flex min-h-10 items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
        active
          ? "bg-sidebar-primary text-sidebar-primary-foreground"
          : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
      )}
    >
      <Icon className="size-4 shrink-0" />
      <span className="truncate">{label}</span>
    </Link>
  );
}

function AppointmentSubmenuLink({
  to,
  label,
  icon: Icon,
  active,
  onNavigate,
}: {
  to: "/appointments" | "/appointment-reports";
  label: string;
  icon: typeof CalendarDays;
  active: boolean;
  onNavigate?: () => void;
}) {
  return (
    <Link
      to={to}
      onClick={onNavigate}
      className={cn(
        "flex min-h-10 items-center gap-3 rounded-md px-3 py-2 text-sm transition-colors",
        active
          ? "bg-sidebar-primary text-sidebar-primary-foreground"
          : "text-sidebar-foreground/70 hover:bg-sidebar-accent hover:text-sidebar-accent-foreground",
      )}
    >
      <Icon className="size-4 shrink-0" />
      <span className="truncate">{label}</span>
    </Link>
  );
}

export function AppSidebar() {
  return (
    <aside className="hidden lg:flex w-64 shrink-0 flex-col border-r border-sidebar-border">
      <SidebarNav />
    </aside>
  );
}
