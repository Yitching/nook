import { useState } from 'react';
import { Button, Txt } from './kit';
import { Sheet } from './Sheet';
import { afterSheet } from './sheetHistory';

/** Asks before closing a form that has something typed in it. */
export function useDiscardGuard(dirty: boolean, close: () => void) {
  const [asking, setAsking] = useState(false);
  return {
    requestClose: () => (dirty ? setAsking(true) : close()),
    discardSheet: (
      <Sheet visible={asking} onClose={() => setAsking(false)} title="Leave without saving?">
        <Txt size={15}>What you’ve typed here will be lost.</Txt>
        <Button label="Keep editing" onPress={() => setAsking(false)} />
        <Button
          kind="danger"
          label="Leave without saving"
          onPress={() => {
            setAsking(false);
            afterSheet(close);
          }}
        />
      </Sheet>
    ),
  };
}
