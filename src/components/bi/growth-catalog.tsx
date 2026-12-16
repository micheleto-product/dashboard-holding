import { Link } from "@tanstack/react-router";
import { useState } from "react";
import { ArrowRight, Plus, Search } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  PILLARS,
  NATURES,
  METRICS,
  validateCatalog,
  type Nature,
  type Channel,
} from "@/lib/bi/growth-taxonomy";
import { useGrowth } from "./growth-state";
import { GrowthSelect, MultiSelect } from "./growth-controls";
export function GrowthCatalog() {
  const { channels, addChannel, dataset } = useGrowth();
  const [query, setQuery] = useState(""),
    [open, setOpen] = useState(false);
  const [name, setName] = useState(""),
    [subchannels, setSubchannels] = useState("");
  const [nature, setNature] = useState<Nature>("próprio"),
    [pillars, setPillars] = useState<string[]>(["aquisicao"]);
  const [mode, setMode] = useState<"channels" | "metrics">("channels");
  const active = new Set(dataset.facts.map((f) => f.channelId));
  const issues = validateCatalog(channels);
  const save = () => {
    const names = subchannels
      .split(";")
      .map((s) => s.trim())
      .filter(Boolean);
    if (!name.trim() || !names.length || !pillars.length) return;
    const channel: Channel = {
      id: `custom-${crypto.randomUUID()}`,
      name: name.trim(),
      nature,
      pillars: PILLARS.filter((p) => pillars.includes(p.id)).map((p) => p.id),
      subchannels: names.map((n, i) => ({
        id: `s${i + 1}`,
        name: n,
        platform: n.split(" — ")[0] ?? n,
      })),
    };
    addChannel(channel);
    setOpen(false);
    setName("");
    setSubchannels("");
  };
  return (
    <div className="space-y-5">
      <p className="text-xs text-muted-foreground" role="status">
        {issues.length
          ? `Catálogo com ${issues.length} inconsistência(s): ${issues[0]?.message}`
          : `Catálogo íntegro: ${channels.length} canais, ${PILLARS.length} pilares e ${METRICS.length} métricas validados. Razões usam apenas escopos com numerador e denominador.`}
      </p>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="relative min-w-0 flex-1 sm:max-w-sm">
          <Search className="absolute left-3 top-2.5 size-4 text-muted-foreground" />
          <Input
            aria-label="Buscar no catálogo"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Buscar canais, subcanais ou métricas"
            className="pl-9"
          />
        </div>
        <div className="flex gap-2">
          <Button
            variant={mode === "channels" ? "secondary" : "ghost"}
            onClick={() => setMode("channels")}
          >
            Canais
          </Button>
          <Button
            variant={mode === "metrics" ? "secondary" : "ghost"}
            onClick={() => setMode("metrics")}
          >
            Métricas
          </Button>
          <Button
            size="icon"
            aria-label="Criar canal personalizado"
            title="Criar canal personalizado"
            onClick={() => setOpen(true)}
          >
            <Plus />
          </Button>
        </div>
      </div>
      {mode === "channels" ? (
        <div className="grid gap-3 lg:grid-cols-2">
          {channels
            .filter((c) =>
              `${c.name} ${c.subchannels.map((s) => s.name).join(" ")}`
                .toLowerCase()
                .includes(query.toLowerCase()),
            )
            .map((c) => (
              <article key={c.id} className="min-w-0 rounded-lg border bg-card p-4">
                <div className="flex items-start justify-between gap-2">
                  <h2 className="min-w-0 text-sm font-semibold break-words">{c.name}</h2>
                  <Badge variant={active.has(c.id) ? "success" : "neutral"}>
                    {active.has(c.id) ? "Com dados" : "Sem dados"}
                  </Badge>
                </div>
                <p className="mt-1 text-xs text-muted-foreground">
                  {c.nature} · {c.subchannels.length} subcanais
                </p>
                <div className="mt-3 flex flex-wrap gap-1">
                  {c.pillars.map((id) => (
                    <span
                      key={id}
                      className="rounded-sm bg-accent px-1.5 py-0.5 text-[10px] text-accent-foreground"
                    >
                      {PILLARS.find((p) => p.id === id)?.name}
                    </span>
                  ))}
                </div>
                <details className="mt-3 text-xs">
                  <summary className="cursor-pointer text-muted-foreground">
                    Subcanais e plataformas
                  </summary>
                  <ul className="mt-2 space-y-1.5">
                    {c.subchannels.map((s) => (
                      <li key={s.id} className="border-l-2 border-primary/30 pl-2">
                        {s.name} <span className="text-muted-foreground">· {s.id}</span>
                      </li>
                    ))}
                  </ul>
                </details>
                <Button asChild variant="ghost" size="sm" className="mt-3">
                  <Link to="/growth/$view" params={{ view: "importar" }}>
                    Importar dados <ArrowRight />
                  </Link>
                </Button>
              </article>
            ))}
        </div>
      ) : (
        <>
          <div className="grid gap-3 md:hidden">
            {METRICS.filter((m) =>
              `${m.name} ${m.id}`.toLowerCase().includes(query.toLowerCase()),
            ).map((m) => (
              <article key={m.id} className="min-w-0 rounded-lg border bg-card p-4">
                <h3 className="text-sm font-semibold break-words">{m.name}</h3>
                <p className="mt-1 font-mono text-xs break-words text-muted-foreground">{m.id}</p>
                <dl className="mt-3 grid grid-cols-2 gap-x-4 gap-y-3 text-sm">
                  <div className="min-w-0">
                    <dt className="text-[11px] tracking-wide text-muted-foreground uppercase">
                      Pilar
                    </dt>
                    <dd className="mt-0.5 break-words">
                      {PILLARS.find((p) => p.id === m.pillar)?.name}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[11px] tracking-wide text-muted-foreground uppercase">
                      Tipo / unidade
                    </dt>
                    <dd className="mt-0.5 break-words">
                      {
                        { additive: "Aditiva", ratio: "Razão", stock: "Estoque", unique: "Única" }[
                          m.type
                        ]
                      }{" "}
                      · {m.unit}
                    </dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[11px] tracking-wide text-muted-foreground uppercase">
                      Fórmula
                    </dt>
                    <dd className="mt-0.5 break-words">{m.formula}</dd>
                  </div>
                  <div className="min-w-0">
                    <dt className="text-[11px] tracking-wide text-muted-foreground uppercase">
                      Fonte / sentido
                    </dt>
                    <dd className="mt-0.5 break-words">
                      {m.source}
                      <span className="block text-muted-foreground">
                        {m.better === "higher" ? "Maior melhor" : "Menor melhor"}
                      </span>
                    </dd>
                  </div>
                </dl>
              </article>
            ))}
          </div>
          <div className="hidden max-w-full overflow-x-auto border-y md:block">
            <table className="w-full min-w-[760px] text-left text-xs">
              <thead className="bg-muted">
                <tr>
                  {[
                    "Métrica / identificador",
                    "Pilar",
                    "Tipo / unidade",
                    "Fórmula",
                    "Fonte / sentido",
                  ].map((h) => (
                    <th key={h} className="p-3 font-medium">
                      {h}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {METRICS.filter((m) =>
                  `${m.name} ${m.id}`.toLowerCase().includes(query.toLowerCase()),
                ).map((m) => (
                  <tr key={m.id} className="border-b">
                    <td className="p-3 font-medium">
                      {m.name}
                      <p className="mt-1 font-mono text-muted-foreground">{m.id}</p>
                    </td>
                    <td className="p-3">{PILLARS.find((p) => p.id === m.pillar)?.name}</td>
                    <td className="p-3">
                      {
                        { additive: "Aditiva", ratio: "Razão", stock: "Estoque", unique: "Única" }[
                          m.type
                        ]
                      }{" "}
                      · {m.unit}
                    </td>
                    <td className="p-3">{m.formula}</td>
                    <td className="p-3">
                      {m.source}
                      <p className="mt-1 text-muted-foreground">
                        {m.better === "higher" ? "Maior melhor" : "Menor melhor"}
                      </p>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent className="max-h-[90svh] w-[calc(100%-2rem)] overflow-y-auto">
          <DialogHeader>
            <DialogTitle>Canal personalizado</DialogTitle>
            <DialogDescription>
              Disponível nesta sessão. Importe dados para incluí-lo nas análises.
            </DialogDescription>
          </DialogHeader>
          <label className="grid gap-1.5 text-xs">
            Nome do canal
            <Input
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Ex.: Programa de distribuidores"
            />
          </label>
          <label className="grid gap-1.5 text-xs">
            Subcanais (separados por ponto e vírgula)
            <Input
              value={subchannels}
              onChange={(e) => setSubchannels(e.target.value)}
              placeholder="Distribuidor regional; Revenda digital"
            />
          </label>
          <GrowthSelect
            label="Natureza"
            value={nature}
            onChange={(n) => {
              const found = NATURES.find((v) => v === n);
              if (found) setNature(found);
            }}
            options={NATURES.map((n) => ({ id: n, name: n }))}
          />
          <MultiSelect
            label="Pilares aplicáveis"
            options={[...PILLARS]}
            selected={pillars}
            onChange={setPillars}
          />
          <p className="text-xs text-muted-foreground">
            Métricas disponíveis:{" "}
            {METRICS.filter((m) => pillars.includes(m.pillar))
              .map((m) => m.name)
              .join(", ") || "Selecione um pilar"}
          </p>
          <Button
            disabled={
              !name.trim() ||
              !subchannels.trim() ||
              !pillars.length ||
              channels.some((c) => c.name.toLowerCase() === name.trim().toLowerCase())
            }
            onClick={save}
          >
            Adicionar canal
          </Button>
        </DialogContent>
      </Dialog>
    </div>
  );
}
