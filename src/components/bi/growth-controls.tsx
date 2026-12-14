import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Checkbox } from '@/components/ui/checkbox';
export function GrowthSelect({label,value,onChange,options}: {label: string; value: string; onChange: (value:string) => void; options: {id:string;name:string}[]}) {
  return <label className="grid min-w-0 gap-1.5 text-xs text-muted-foreground"><span>{label}</span><Select value={value} onValueChange={onChange}><SelectTrigger aria-label={label} className="bg-card text-foreground"><SelectValue /></SelectTrigger><SelectContent>{options.map(o => <SelectItem key={o.id} value={o.id}>{o.name}</SelectItem>)}</SelectContent></Select></label>;
}
export function MultiSelect({label,options,selected,onChange}: {label:string; options:{id:string;name:string}[]; selected:string[]; onChange:(selected:string[]) => void}) {
  return <fieldset className="min-w-0"><legend className="mb-3 text-sm font-medium">{label}</legend><div className="grid max-h-56 gap-2 overflow-y-auto pr-2">{options.map(o => <label key={o.id} className="flex min-w-0 items-start gap-2 text-sm"><Checkbox aria-label={o.name} checked={selected.includes(o.id)} onCheckedChange={checked => onChange(checked ? [...selected,o.id] : selected.filter(id => id !== o.id))} /><span className="min-w-0 break-words leading-4">{o.name}</span></label>)}</div></fieldset>;
}
