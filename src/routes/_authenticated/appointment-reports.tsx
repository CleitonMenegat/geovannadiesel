import { createFileRoute } from "@tanstack/react-router";
import { useQuery } from "@tanstack/react-query";
import * as React from "react";
import { Bar, BarChart, CartesianGrid, XAxis, YAxis } from "recharts";
import { BarChart3, CalendarDays } from "lucide-react";
import { supabase } from "@/integrations/supabase/client";
import { clinicLocalDateTimeToIso, formatClinicDateTimeInput } from "@/lib/whatsapp";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import {
  ChartContainer,
  ChartTooltip,
  ChartTooltipContent,
  type ChartConfig,
} from "@/components/ui/chart";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";

export const Route = createFileRoute("/_authenticated/appointment-reports")({
  head: () => ({
    meta: [
      { title: "Relatórios de Agendamentos | Revitalize Clínica" },
      {
        name: "description",
        content: "Acompanhe os atendimentos anuais e por período por convênio.",
      },
      {
        property: "og:title",
        content: "Relatórios de Agendamentos | Revitalize Clínica",
      },
      {
        property: "og:description",
        content: "Acompanhe os atendimentos anuais e por período por convênio.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AppointmentReportsPage,
});

const chartConfig = {
  quantidade: {
    label: "Atendimentos",
    color: "var(--color-primary)",
  },
} satisfies ChartConfig;

interface AppointmentReportRow {
  scheduled_at: string;
  convenio_id: string | null;
  convenios: { nome: string } | null;
}

interface ConvenioTotal {
  convenio: string;
  quantidade: number;
}

function getClinicDateParts(date: Date) {
  const [year, month] = formatClinicDateTimeInput(date).slice(0, 7).split("-");
  return { year, month };
}

function getLastDayOfMonth(year: string, month: string) {
  return String(new Date(Date.UTC(Number(year), Number(month), 0)).getUTCDate()).padStart(2, "0");
}

function getNextDate(date: string) {
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

function formatReportDate(date: string) {
  const [year, month, day] = date.split("-");
  return `${day}/${month}/${year}`;
}

async function fetchAppointments(start: string, end: string) {
  const appointments: AppointmentReportRow[] = [];
  const pageSize = 1000;
  let page = 0;

  while (true) {
    const result = await supabase
      .from("appointments")
      .select("scheduled_at, convenio_id, convenios(nome)")
      .gte("scheduled_at", start)
      .lt("scheduled_at", end)
      .order("scheduled_at", { ascending: true })
      .range(page * pageSize, page * pageSize + pageSize - 1);
    if (result.error) throw result.error;
    const pageRows = (result.data ?? []) as AppointmentReportRow[];
    appointments.push(...pageRows);
    if (pageRows.length < pageSize) break;
    page += 1;
  }

  return appointments;
}

function aggregateByConvenio(
  appointments: AppointmentReportRow[],
  convenioNames: string[],
): ConvenioTotal[] {
  const totals = new Map(convenioNames.map((name) => [name, 0]));
  appointments.forEach((appointment) => {
    const name = appointment.convenios?.nome ?? "Sem convênio";
    totals.set(name, (totals.get(name) ?? 0) + 1);
  });

  return Array.from(totals, ([convenio, quantidade]) => ({ convenio, quantidade })).sort(
    (a, b) => b.quantidade - a.quantidade || a.convenio.localeCompare(b.convenio, "pt-BR"),
  );
}

function AppointmentReportsPage() {
  const current = getClinicDateParts(new Date());
  const currentYear = Number(current.year);
  const [selectedYear, setSelectedYear] = React.useState(current.year);
  const [startDate, setStartDate] = React.useState(`${current.year}-${current.month}-01`);
  const [endDate, setEndDate] = React.useState(
    `${current.year}-${current.month}-${getLastDayOfMonth(current.year, current.month)}`,
  );
  const years = Array.from({ length: 7 }, (_, index) => String(currentYear + 1 - index));
  const missingPeriod = !startDate || !endDate;
  const invalidPeriod = !missingPeriod && startDate > endDate;

  const { data, isLoading, isError } = useQuery({
    queryKey: ["appointment-reports", selectedYear, startDate, endDate],
    queryFn: async () => {
      const year = Number(selectedYear);
      const annualStart = clinicLocalDateTimeToIso(`${year}-01-01T00:00`);
      const annualEnd = clinicLocalDateTimeToIso(`${year + 1}-01-01T00:00`);
      const periodStart = clinicLocalDateTimeToIso(`${startDate}T00:00`);
      const periodEnd = clinicLocalDateTimeToIso(`${getNextDate(endDate)}T00:00`);
      const [annualAppointments, periodAppointments, conveniosResult] = await Promise.all([
        fetchAppointments(annualStart, annualEnd),
        fetchAppointments(periodStart, periodEnd),
        supabase.from("convenios").select("nome").order("nome"),
      ]);
      if (conveniosResult.error) throw conveniosResult.error;

      return {
        annualAppointments,
        periodAppointments,
        convenioNames: (conveniosResult.data ?? []).map((item) => item.nome),
      };
    },
    enabled: !missingPeriod && !invalidPeriod,
  });

  const annualAppointments = data?.annualAppointments ?? [];
  const periodAppointments = data?.periodAppointments ?? [];
  const convenioNames = data?.convenioNames ?? [];
  const annualTotals = aggregateByConvenio(annualAppointments, convenioNames);
  const periodTotals = aggregateByConvenio(periodAppointments, convenioNames);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Relatórios por convênio</h1>
        <p className="text-sm text-muted-foreground">
          Quantidade de atendimentos distribuída por convênio.
        </p>
      </div>

      <div className="grid gap-3 sm:grid-cols-3 sm:items-end">
        <div className="space-y-1">
          <Label htmlFor="report-year">Ano da visão anual</Label>
          <Select value={selectedYear} onValueChange={setSelectedYear}>
            <SelectTrigger id="report-year" className="w-full" aria-label="Ano do relatório">
              <SelectValue placeholder="Ano" />
            </SelectTrigger>
            <SelectContent>
              {years.map((year) => (
                <SelectItem key={year} value={year}>
                  {year}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </div>
        <div className="space-y-1">
          <Label htmlFor="report-start-date">Data inicial</Label>
          <Input
            id="report-start-date"
            type="date"
            value={startDate}
            max={endDate || undefined}
            onChange={(event) => setStartDate(event.target.value)}
          />
        </div>
        <div className="space-y-1">
          <Label htmlFor="report-end-date">Data final</Label>
          <Input
            id="report-end-date"
            type="date"
            value={endDate}
            min={startDate || undefined}
            onChange={(event) => setEndDate(event.target.value)}
          />
        </div>
      </div>

      {missingPeriod || invalidPeriod ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-destructive">
            {missingPeriod
              ? "Informe a data inicial e a data final para consultar o período."
              : "A data final deve ser igual ou posterior à data inicial."}
          </CardContent>
        </Card>
      ) : isError ? (
        <Card>
          <CardContent className="py-10 text-center text-sm text-destructive">
            Não foi possível carregar os relatórios.
          </CardContent>
        </Card>
      ) : (
        <div className="grid gap-6 xl:grid-cols-2">
          <ReportPanel
            title={`Visão anual · ${selectedYear}`}
            icon={<BarChart3 className="size-5" />}
            total={annualAppointments.length}
            data={annualTotals}
            isLoading={isLoading}
          />
          <ReportPanel
            title={`Período · ${formatReportDate(startDate)} a ${formatReportDate(endDate)}`}
            icon={<CalendarDays className="size-5" />}
            total={periodAppointments.length}
            data={periodTotals}
            isLoading={isLoading}
          />
        </div>
      )}
    </div>
  );
}

function ReportPanel({
  title,
  icon,
  total,
  data,
  isLoading,
}: {
  title: string;
  icon: React.ReactNode;
  total: number;
  data: ConvenioTotal[];
  isLoading: boolean;
}) {
  const visibleData = data.filter((item) => item.quantidade > 0);

  return (
    <Card className="overflow-hidden">
      <CardHeader className="border-b">
        <div className="flex items-start justify-between gap-4">
          <div>
            <CardTitle className="flex items-center gap-2 text-base">
              <span className="text-primary">{icon}</span>
              {title}
            </CardTitle>
            <p className="mt-1 text-sm text-muted-foreground">Atendimentos por convênio</p>
          </div>
          <div className="text-right">
            <div className="text-3xl font-semibold tabular-nums" aria-live="polite">
              {isLoading ? "—" : total}
            </div>
            <div className="text-xs text-muted-foreground">Total</div>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-5 pt-5">
        {isLoading ? (
          <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
            Carregando...
          </div>
        ) : visibleData.length === 0 ? (
          <div className="flex h-64 items-center justify-center text-sm text-muted-foreground">
            Nenhum atendimento no período.
          </div>
        ) : (
          <ChartContainer config={chartConfig} className="h-64 w-full aspect-auto">
            <BarChart data={visibleData} layout="vertical" margin={{ left: 8, right: 16 }}>
              <CartesianGrid horizontal={false} />
              <YAxis
                dataKey="convenio"
                type="category"
                tickLine={false}
                axisLine={false}
                width={110}
                tickFormatter={(value: string) =>
                  value.length > 17 ? `${value.slice(0, 15)}…` : value
                }
              />
              <XAxis dataKey="quantidade" type="number" allowDecimals={false} hide />
              <ChartTooltip cursor={false} content={<ChartTooltipContent hideLabel />} />
              <Bar dataKey="quantidade" fill="var(--color-quantidade)" radius={[0, 4, 4, 0]} />
            </BarChart>
          </ChartContainer>
        )}

        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Convênio</TableHead>
              <TableHead className="w-28 text-right">Quantidade</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {data.map((item) => (
              <TableRow key={item.convenio}>
                <TableCell className="font-medium">{item.convenio}</TableCell>
                <TableCell className="text-right font-semibold tabular-nums">
                  {item.quantidade}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </CardContent>
    </Card>
  );
}