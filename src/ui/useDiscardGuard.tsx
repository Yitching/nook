import { useState } from 'react';
import { Button, Txt } from './kit';
import { Sheet } from './Sheet';
import { afterSheet, useBackCloses } from './sheetHistory';

/** Asks before a form with something typed in it closes, by its button or the phone's Back. */
export function useDiscardGuard(dirty: boolean, close: () => void, warning = 'What you’ve typed here will be lost.') {
  const [asking, setAsking] = useState(false);
  const [left, setLeft] = useState(false);
  useBackCloses(dirty && !asking && !left, () => setAsking(true));
  /** Closes without asking, for when it's saved. */
  const leave = () => {
    setLeft(true);
    setAsking(false);
    afterSheet(close);
  };
  return {
    leave,
    requestClose: () => (dirty ? setAsking(true) : close()),
    discardSheet: (
      <Sheet visible={asking} onClose={() => setAsking(false)} title="Leave without saving?">
        <Txt size={15}>{warning}</Txt>
        <Button label="Keep editing" onPress={() => setAsking(false)} />
        <Button kind="danger" label="Leave without saving" onPress={leave} />
      </Sheet>
    ),
  };
}
