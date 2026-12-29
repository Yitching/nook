import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import { useNook } from '../data/NookProvider';
import type { Bill } from '../data/types';
import { alreadyPaid, billAmountLabel, billDueLabel, lastPayment } from '../lib/bills';
import { daysBetween, formatShortDay } from '../lib/dates';
import { gapLabel, savedGap } from '../lib/repeat';
import { useTheme } from '../theme/ThemeProvider';
import { Chip, Row, Txt } from './kit';

/** A bill. Tapping it edits it; Pay records a payment. */
export function BillLine({ bill: b, payer, on }: { bill: Bill; payer: string; on: string }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const last = lastPayment(useNook().snapshot?.expenses ?? [], b.id);
  const paid = last && alreadyPaid(b, last, on) ? `Paid ${formatShortDay(last.paidOn)}` : null;
  const days = b.nextDue ? daysBetween(on, b.nextDue) : null;
  const label = days === null ? 'Paid' : billDueLabel(days);
  // The date itself too, except when the words already say it.
  const date = b.nextDue && days !== 0 && days !== 1 ? formatShortDay(b.nextDue) : null;
  const id = encodeURIComponent(b.id);
  return (
    <Row style={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${b.title}, ${billAmountLabel(b)}, ${paid ? `${paid}, ` : ''}${label}${date ? `, ${date}` : ''}`} onPress={() => router.push(`/add-bill?id=${id}`)} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 110, gap: 2, minHeight: 44 }}>
        <Txt variant="heavy" size={16}>{b.title}</Txt>
        <Txt size={13} color={c.muted}>{`${billAmountLabel(b)} · ${payer} · ${gapLabel(savedGap(b)).toLowerCase()}`}</Txt>
        <View style={{ marginTop: 3, flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
          <Chip label={label} tone={days === null ? 'none' : days < 0 ? 'hot' : days <= 3 ? 'warm' : 'soft'} />
          {date || paid ? <Txt variant="bold" size={13} color={c.muted}>{[date, paid].filter(Boolean).join(' · ')}</Txt> : null}
        </View>
      </Pressable>
      {days !== null ? (
        <Pressable
          accessibilityRole="button"
          accessibilityLabel={`Pay ${b.title}`}
          onPress={() => router.push(`/add-expense?bill=${id}`)}
          style={{ minHeight: 48, minWidth: 64, paddingHorizontal: 16, borderRadius: 24, alignItems: 'center', justifyContent: 'center', backgroundColor: c.soft }}
        >
          <Txt variant="heavy" size={15}>Pay</Txt>
        </Pressable>
      ) : null}
    </Row>
  );
}
