import { useEffect, useRef, useState, type ReactNode } from 'react';
import { View } from 'react-native';
import { useNook } from '../data/NookProvider';
import { Pill, Txt } from './kit';

/**
 * For the add forms: says which home this goes into, with a tap to change it.
 * People with one home see nothing. Closing without saving goes back to the
 * home you came from.
 */
export function useAddingTo(editing: boolean): { picker: ReactNode; toHome: string; switching: boolean; saved(): void } {
  const { homes, activeHome, setActiveHome, switching } = useNook();
  const [wanted, setWanted] = useState<string | null>(null);
  const came = useRef(activeHome?.id ?? null);
  const undoSwitch = useRef<(() => void) | null>(null);
  useEffect(() => () => undoSwitch.current?.(), []);

  const several = homes.length > 1 && !editing;
  const chosen = switching && wanted ? wanted : activeHome?.id;
  const pick = (id: string) => {
    if (id === chosen) return;
    setWanted(id);
    const back = came.current;
    undoSwitch.current = back && back !== id ? () => void setActiveHome(back) : null;
    void setActiveHome(id);
  };

  return {
    switching,
    toHome: several && activeHome ? ` to ${activeHome.name}` : '',
    saved: () => { undoSwitch.current = null; },
    picker: several ? (
      <View role="group" accessibilityLabel="Adding to" style={{ gap: 8 }}>
        <Txt variant="heavy" size={15}>Adding to</Txt>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {homes.map((h) => <Pill key={h.id} compact label={h.name} selected={h.id === chosen} onPress={() => pick(h.id)} />)}
        </View>
      </View>
    ) : null,
  };
}
