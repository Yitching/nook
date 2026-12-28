import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import type { Bill } from '../data/types';
import { billAmountLabel, billDueLabel } from '../lib/bills';
import { daysBetween } from '../lib/dates';
import { repeatMonthsLabel } from '../lib/upkeep';
import { useTheme } from '../theme/ThemeProvider';
import { Chip, Row, Txt } from './kit';

/** A bill. Tapping it edits it; Pay records a payment. */
export function BillLine({ bill: b, payer, on }: { bill: Bill; payer: string; on: string }) {
  const { theme } = useTheme();
  const c = theme.colors;
  const days = b.nextDue ? daysBetween(on, b.nextDue) : null;
  const label = days === null ? 'Paid' : billDueLabel(days);
  const id = encodeURIComponent(b.id);
  return (
    <Row style={{ flexWrap: 'wrap', justifyContent: 'flex-end' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={`Edit ${b.title}, ${billAmountLabel(b)}, ${label}`} onPress={() => router.push(`/add-bill?id=${id}`)} style={{ flexGrow: 1, flexShrink: 1, flexBasis: 110, gap: 2, minHeight: 44 }}>
        <Txt variant="heavy" size={16}>{b.title}</Txt>
        <Txt size={13} color={c.muted}>{`${billAmountLabel(b)} · ${payer} · ${repeatMonthsLabel(b.repeatEveryMonths).toLowerCase()}`}</Txt>
        <View style={{ marginTop: 3, alignItems: 'flex-start' }}>
          <Chip label={label} tone={days === null ? 'none' : days < 0 ? 'hot' : days <= 3 ? 'warm' : 'soft'} />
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
