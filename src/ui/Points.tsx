import { router } from 'expo-router';
import { Pressable, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import type { homeProgress } from '../data/derive';
import type { Member } from '../data/types';
import { standing } from '../lib/progress';
import { useTheme } from '../theme/ThemeProvider';
import { Crown, Icon } from './art';
import { Card, Txt } from './kit';
import { Avatar, StreakBadge } from './parts';

type Board = ReturnType<typeof homeProgress>['leaderboard'];

function Star({ size, color }: { size: number; color: string }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <Path d="M12 2.6l2.9 6 6.6.9-4.8 4.6 1.2 6.6L12 17.5l-5.9 3.2 1.2-6.6L2.5 9.5l6.6-.9z" fill={color} stroke={color} strokeWidth={1.6} strokeLinejoin="round" />
    </Svg>
  );
}

/** What a chore is worth. */
export function PointsBadge({ points }: { points: number }) {
  const { theme } = useTheme();
  const c = theme.colors;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: 9, minHeight: 30, borderRadius: 15, backgroundColor: c.warmBg, borderWidth: theme.shape.borderWidth >= 2 ? 2 : 0, borderColor: c.line }}>
      <Star size={14} color={c.warmInk} />
      <Txt variant="heavy" size={15} color={c.warmInk}>{`+${points}`}</Txt>
    </View>
  );
}

/** Your points this month and your streak, on Today. Opens the chart on Chores. */
export function PointsCard({ board, me, streak }: { board: Board; me: string; streak: number }) {
  const c = useTheme().theme.colors;
  const mine = board.find((p) => p.userId === me)?.points ?? 0;
  const text = standing(board, me);
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={`You have ${mine} points this month. ${text} ${streak}-day streak. See the chore chart`} onPress={() => router.navigate('/chores')}>
      <Card innerStyle={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 10, padding: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.warmBg, alignItems: 'center', justifyContent: 'center' }}>
          <Star size={24} color={c.warmInk} />
        </View>
        <View style={{ flexGrow: 1, flexShrink: 1, flexBasis: 110 }}>
          <Txt variant="head" size={22}>{`${mine} ${mine === 1 ? 'point' : 'points'}`}</Txt>
          <Txt size={13} color={c.muted}>{text}</Txt>
        </View>
        <StreakBadge days={streak} />
        <Icon name="chevronRight" size={18} color={c.muted} />
      </Card>
    </Pressable>
  );
}

/** Everyone's points this month, as bars against whoever has the most. */
export function ChoreChart({ board, members }: { board: Board; members: Member[] }) {
  const c = useTheme().theme.colors;
  const top = board[0]?.points ?? 0;
  return (
    <Card innerStyle={{ padding: 14, gap: 14 }}>
      <View>
        <Txt variant="head" size={19} accessibilityRole="header" aria-level={2}>Points this month</Txt>
        <Txt size={13} color={c.muted}>Tick off a chore to earn its points.</Txt>
      </View>
      {board.map((p) => (
        <View key={p.userId} accessible accessibilityLabel={`${p.name}, ${p.points} points${top > 0 && p.points === top ? ', in the lead' : ''}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Avatar name={p.name} index={members.findIndex((m) => m.userId === p.userId)} size={36} />
          <View style={{ flex: 1, gap: 5 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <Txt variant="heavy" size={15} style={{ flexShrink: 1 }}>{p.name}</Txt>
              {top > 0 && p.points === top ? <Crown /> : null}
              <View style={{ flex: 1 }} />
              <Txt variant="head" size={22}>{p.points}</Txt>
              <Txt variant="bold" size={13} color={c.muted}>pts</Txt>
            </View>
            <View style={{ height: 10, borderRadius: 5, backgroundColor: c.track, overflow: 'hidden' }}>
              <View style={{ width: `${top > 0 ? Math.round((p.points / top) * 100) : 0}%`, height: '100%', borderRadius: 5, backgroundColor: c.primary }} />
            </View>
          </View>
        </View>
      ))}
    </Card>
  );
}
