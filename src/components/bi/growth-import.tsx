import { useRef, useState } from 'react';
import { Download, FileSpreadsheet, Upload, CheckCircle2, AlertTriangle } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { PILLARS } from '@/lib/bi/growth-taxonomy';
import { downloadText, exampleCsv, parseUniversalCsv, type GrowthDataset } from '@/lib/bi/growth-data';
import { useGrowth } from './growth-state';
import { GrowthSelect } from './growth-controls';
export function GrowthImport() {
  const {channels,setImported,imported,demo,setDemo} = useGrowth();
  const input = useRef<HTMLInputElement>(null);
  const [pillar,setPillar] = useState('receita'), [errors,setErrors] = useState<string[]>([]);
  const [preview,setPreview] = useState<GrowthDataset | null>(null), [filename,setFilename] = useState(''), [busy,setBusy] = useState(false);
  const read = async (file: File) => {
    setBusy(true); setPreview(null); setErrors([]); setFilename(file.name);
    try {
      if(file.size > 10*1024*1024) {setErrors(['O arquivo deve ter até 10 MB.']); return;}
      const result = parseUniversalCsv(await file.text(),channels,`import-${Date.now()}`);
      setErrors(result.errors); setPreview(result.dataset);
    } catch { setErrors(['Não foi possível ler o arquivo. Envie um CSV em UTF-8.']); }
    finally {setBusy(false); if(input.current) input.current.value = '';}
  };
  return <div className="space-y-6">
    <div className="grid gap-5 border-y py-5 md:grid-cols-2"><div><h2 className="mb-2 text-sm font-semibold">Modelo universal · CSV</h2><p className="text-sm text-muted-foreground">data, empresa, canal, subcanal, natureza, campanha, métrica, valor</p><p className="mt-3 text-xs text-muted-foreground">Datas em AAAA-MM-DD. Aceita separador por vírgula ou ponto e vírgula, inclusive CSV exportado do Excel em português. Valores em reais, contagens ou percentuais conforme o dicionário. Razões são calculadas a partir dos componentes.</p></div><div className="grid gap-3"><GrowthSelect label="Modelo por pilar" value={pillar} onChange={setPillar} options={[...PILLARS]} /><Button variant="outline" onClick={() => downloadText(exampleCsv(pillar),`sinal-modelo-${pillar}.csv`,'text/csv;charset=utf-8')}><Download /> Baixar CSV de exemplo</Button></div></div>
    <div className="flex flex-col items-center gap-4 rounded-lg border border-dashed bg-muted/20 px-5 py-10 text-center"><FileSpreadsheet className="size-10 text-primary" /><h2 className="text-lg font-semibold">Importar dados da empresa</h2><p className="max-w-lg text-sm text-muted-foreground">Conta nova começa zerada. Importe ou conecte canais para os dados aparecerem; a importação vale nesta sessão.</p><input ref={input} type="file" accept=".csv,text/csv" className="hidden" aria-label="Arquivo CSV" onChange={e => {const file = e.target.files?.[0]; if(file) void read(file);}} /><Button onClick={() => input.current?.click()} disabled={busy}><Upload />{busy?'Validando…':'Selecionar CSV'}</Button></div>
    <div className="border-l-2 border-primary pl-4 text-sm"><h3 className="font-medium">Receita total do CRM ou e-commerce</h3><p className="mt-1 text-muted-foreground">Use canal <code>revops</code>, subcanal <code>crm</code> e métrica <code>receita_real</code> para cada data e empresa. Sem essa fonte, receita atribuída e ROAS ficam sem conferência.</p></div>
    {errors.length > 0 && <div role="alert" className="rounded-lg border border-destructive/30 bg-danger-soft p-4"><h3 className="mb-2 flex items-center gap-2 font-medium text-destructive"><AlertTriangle className="size-4" />Importação não aplicada · {errors.length} erro(s)</h3><ul className="max-h-72 list-inside list-disc overflow-auto text-sm">{errors.map((e,i) => <li key={i}>{e}</li>)}</ul></div>}
    {preview && <div className="space-y-3 rounded-lg border bg-card p-5"><h3 className="flex flex-wrap items-center gap-2 font-medium break-all"><CheckCircle2 className="size-4 text-success" />{filename} · validado</h3><p className="text-sm text-muted-foreground">{preview.facts.length} registros de métricas · {preview.revenue.length} registros de receita real · {new Set(preview.facts.map(f => f.brandId)).size} empresa(s)</p>{!preview.revenue.length && <p className="text-sm text-warning">Sem receita do CRM: valores reportados não serão tratados como receita confirmada.</p>}<Button onClick={() => {setImported(preview); setPreview(null);}}>Aplicar importação</Button></div>}
    {imported && <div role="status" className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"><p className="text-sm text-success">Importação aplicada · {imported.version}</p><Button variant="outline" onClick={() => setImported(null)}>Voltar ao estado zerado</Button></div>}
    <div className="flex flex-wrap items-center justify-between gap-3 border-t pt-4"><p className="text-sm text-muted-foreground">Demonstração é opcional, separada e nunca é o padrão de uma conta nova.</p><Button variant="outline" onClick={() => setDemo(!demo)}>{demo ? 'Sair da demonstração' : 'Ver demonstração (opcional)'}</Button></div>
  </div>;
}
