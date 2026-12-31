import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { CHANNELS, type Channel } from '@/lib/bi/growth-taxonomy';
import { emptyDataset, sampleDataset, scopeDatasetForUser, type GrowthDataset } from '@/lib/bi/growth-data';
import { useAuth } from './auth-state';
import { useAppState } from './app-state';
type State = { channels: Channel[]; addChannel: (channel: Channel) => void; imported: GrowthDataset | null; setImported: (data: GrowthDataset | null) => void; demo: boolean; setDemo: (on: boolean) => void; dataset: GrowthDataset };
const Context = createContext<State | null>(null);
export function GrowthProvider({children}: {children: ReactNode}) {
  const {period} = useAppState();
  const {user} = useAuth();
  const [channels,setChannels] = useState<Channel[]>(CHANNELS);
  const [imported,setImportedState] = useState<GrowthDataset | null>(null);
  // Conta nova nasce zerada: demonstração só por opt-in explícito nesta sessão.
  const [demo,setDemoState] = useState(false);
  const dataset = useMemo(() => scopeDatasetForUser(imported ?? (demo ? sampleDataset(period) : emptyDataset()), user),[imported,demo,period,user]);
  const value = useMemo(() => ({channels,addChannel:(channel: Channel) => setChannels(old => [...old,channel]),imported,setImported:(data: GrowthDataset | null) => { setImportedState(data); if(data) setDemoState(false); },demo,setDemo:(on: boolean) => { setDemoState(on); if(on) setImportedState(null); },dataset}),[channels,imported,demo,dataset]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useGrowth() {
  const value = useContext(Context);
  if(!value) throw new Error('GrowthProvider obrigatório');
  return value;
}
