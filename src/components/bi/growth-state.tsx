import { createContext, useContext, useMemo, useState, type ReactNode } from 'react';
import { CHANNELS, type Channel } from '@/lib/bi/growth-taxonomy';
import { sampleDataset, type GrowthDataset } from '@/lib/bi/growth-data';
import { useAppState } from './app-state';
type State = { channels: Channel[]; addChannel: (channel: Channel) => void; imported: GrowthDataset | null; setImported: (data: GrowthDataset | null) => void; dataset: GrowthDataset };
const Context = createContext<State | null>(null);
export function GrowthProvider({children}: {children: ReactNode}) {
  const {period} = useAppState();
  const [channels,setChannels] = useState<Channel[]>(CHANNELS);
  const [imported,setImported] = useState<GrowthDataset | null>(null);
  const dataset = useMemo(() => imported ?? sampleDataset(period),[imported,period]);
  const value = useMemo(() => ({channels,addChannel:(channel: Channel) => setChannels(old => [...old,channel]),imported,setImported,dataset}),[channels,imported,dataset]);
  return <Context.Provider value={value}>{children}</Context.Provider>;
}
export function useGrowth() {
  const value = useContext(Context);
  if(!value) throw new Error('GrowthProvider obrigatório');
  return value;
}
