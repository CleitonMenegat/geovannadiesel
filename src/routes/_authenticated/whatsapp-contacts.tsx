import { createFileRoute } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { useServerFn } from '@tanstack/react-start';
import { useEffect, useState } from 'react';
import { format } from 'date-fns';
import { ptBR } from 'date-fns/locale';
import { AlertCircle, CheckCircle2, ChevronLeft, ChevronRight, Clock, Search, UserRoundCheck, UsersRound } from 'lucide-react';
import { getWhatsAppContacts } from '@/lib/whatsapp-contacts.functions';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';

type ContactStatus = 'nao_contatado' | 'enviado' | 'erro' | 'confirmado' | 'cancelado';

const STATUS: Record<ContactStatus, { label: string; variant: 'default' | 'secondary' | 'destructive' | 'outline'; icon: typeof Clock }> = {
  nao_contatado: { label: 'Não contatado', variant: 'secondary', icon: Clock },
  enviado: { label: 'Enviado', variant: 'outline', icon: CheckCircle2 },
  erro: { label: 'Falha', variant: 'destructive', icon: AlertCircle },
  confirmado: { label: 'Confirmado', variant: 'default', icon: UserRoundCheck },
  cancelado: { label: 'Cancelado', variant: 'destructive', icon: AlertCircle },
};

export const Route = createFileRoute('/_authenticated/whatsapp-contacts')({
  head: () => ({
    meta: [
      { title: 'Contatos WhatsApp | ClínicaERP' },
      { name: 'description', content: 'Consulte pacientes contatados pelo WhatsApp e o status da última mensagem.' },
      { property: 'og:title', content: 'Contatos WhatsApp | ClínicaERP' },
      { property: 'og:description', content: 'Consulte pacientes contatados pelo WhatsApp e o status da última mensagem.' },
      { property: 'og:type', content: 'website' },
      { name: 'twitter:card', content: 'summary' },
    ],
  }),
  component: WhatsAppContactsPage,
});

function WhatsAppContactsPage() {
  const getContacts = useServerFn(getWhatsAppContacts);
  const [searchInput, setSearchInput] = useState('');
  const [search, setSearch] = useState('');
  const [status, setStatus] = useState<ContactStatus | 'all'>('all');
  const [page, setPage] = useState(1);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 300);
    return () => window.clearTimeout(timer);
  }, [searchInput]);

  const { data, isLoading, isError } = useQuery({
    queryKey: ['whatsapp-contacts', search, status, page],
    queryFn: () => getContacts({ data: { search, status, page } }),
    refetchInterval: 15000,
  });

  const total = data?.total ?? 0;
  const pageSize = data?.pageSize ?? 50;
  const totalPages = Math.max(1, Math.ceil(total / pageSize));

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Contatos WhatsApp</h1>
        <p className="text-sm text-muted-foreground">Acompanhe o último contato de cada paciente.</p>
      </div>

      <Card>
        <CardHeader>
          <div className="flex flex-col gap-3 sm:flex-row">
            <div className="relative flex-1">
              <Search className="absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
              <Input className="pl-9" placeholder="Buscar por nome ou telefone" value={searchInput} onChange={(event) => setSearchInput(event.target.value)} />
            </div>
            <Select value={status} onValueChange={(value) => { setStatus(value as ContactStatus | 'all'); setPage(1); }}>
              <SelectTrigger className="w-full sm:w-52"><SelectValue placeholder="Status" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="all">Todos os status</SelectItem>
                {Object.entries(STATUS).map(([value, option]) => <SelectItem key={value} value={value}>{option.label}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </CardHeader>
        <CardContent>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader><TableRow><TableHead>Nome</TableHead><TableHead>Telefone</TableHead><TableHead>Status</TableHead><TableHead>Último contato</TableHead><TableHead>Origem</TableHead></TableRow></TableHeader>
              <TableBody>
                {isLoading ? (
                  <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">Carregando contatos...</TableCell></TableRow>
                ) : isError ? (
                  <TableRow><TableCell colSpan={5} className="py-10 text-center text-destructive">Não foi possível carregar os contatos.</TableCell></TableRow>
                ) : !data?.contacts.length ? (
                  <TableRow><TableCell colSpan={5} className="py-10 text-center text-muted-foreground">Nenhum contato encontrado.</TableCell></TableRow>
                ) : data.contacts.map((contact) => {
                  const option = STATUS[contact.status];
                  const Icon = option.icon;
                  return (
                    <TableRow key={contact.patientId}>
                      <TableCell className="font-medium">{contact.name}</TableCell>
                      <TableCell>{contact.phone}</TableCell>
                      <TableCell><Badge variant={option.variant} className="gap-1"><Icon className="size-3" />{option.label}</Badge></TableCell>
                      <TableCell>{contact.lastContactAt ? format(new Date(contact.lastContactAt), "dd/MM/yyyy 'às' HH:mm", { locale: ptBR }) : '—'}</TableCell>
                      <TableCell>{contact.origin === 'automatico' ? 'Automático' : contact.origin === 'manual' ? 'Manual' : '—'}</TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>

          <div className="mt-4 flex flex-col gap-3 border-t pt-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="flex items-center gap-2 text-xs text-muted-foreground"><UsersRound className="size-4" />{total} contato(s)</p>
            <div className="flex items-center justify-end gap-2">
              <Button variant="outline" size="sm" onClick={() => setPage((current) => Math.max(1, current - 1))} disabled={page === 1}><ChevronLeft className="mr-1 size-4" />Anterior</Button>
              <span className="text-xs font-medium">Página {page} de {totalPages}</span>
              <Button variant="outline" size="sm" onClick={() => setPage((current) => Math.min(totalPages, current + 1))} disabled={page >= totalPages}>Próxima<ChevronRight className="ml-1 size-4" /></Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}