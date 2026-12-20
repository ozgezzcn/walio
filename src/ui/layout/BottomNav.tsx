import Plus from 'lucide-react-native/icons/plus';
import { useEffect, useState } from 'react';
import { StyleSheet, View, type LayoutChangeEvent } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';

import { useReducedMotion, useTheme } from '@/theme/providers/ThemeProvider';
import { iconSize, iconStrokeWidth, radius, spacing, touchTargetLarge } from '@/theme/tokens/layout';
import { fabPressScale } from '@/theme/tokens/motion';
import { springConfig } from '@/ui/animations/motion';
import { PressableScale } from '@/ui/components/PressableScale';
import { EdgeFade } from './EdgeFade';
import type { IconComponent } from '@/ui/components/IconButton';
import { FitText } from '@/ui/typography/FitText';

export type NavItem<K extends string> = {
  key: K;
  label: string;
  icon: IconComponent;
  /** Shown under the label for tabs whose real screen is not built yet. */
  badge?: string;
};

type Props<K extends string> = {
  /** Exactly four tabs: two left and two right of the centre add button. */
  items: readonly [NavItem<K>, NavItem<K>, NavItem<K>, NavItem<K>];
  active: K;
  onSelect: (key: K) => void;
  onAdd: () => void;
  addLabel: string;
  accessibilityLabel: string;
  bottomInset: number;
};

/** Bar height without the safe-area inset; screens pad their scroll content by this much. */
export const BOTTOM_NAV_HEIGHT = 64;
/** How far the centre add button rises above the bar. */
export const BOTTOM_NAV_ADD_OVERHANG = 18;
const ADD_SIZE = 56;
const INDICATOR_INSET = spacing.xs;

/**
 * Floating bottom navigation with a raised centre "add" action (thumb zone).
 * The active pill springs between tabs on the UI thread; presses never wait for it.
 */
export function BottomNav<K extends string>({
  items,
  active,
  onSelect,
  onAdd,
  addLabel,
  accessibilityLabel,
  bottomInset,
}: Props<K>) {
  const theme = useTheme();
  const reduced = useReducedMotion();
  const [frames, setFrames] = useState<Partial<Record<K, { x: number; width: number }>>>({});
  const x = useSharedValue(0);
  const width = useSharedValue(0);

  const activeFrame = frames[active];
  useEffect(() => {
    if (!activeFrame) return;
    const target = { x: activeFrame.x + INDICATOR_INSET, width: activeFrame.width - INDICATOR_INSET * 2 };
    // First placement jumps; later changes spring from wherever the pill is.
    if (width.get() === 0) {
      x.set(target.x);
      width.set(target.width);
      return;
    }
    x.set(withSpring(target.x, springConfig('snappy', reduced)));
    width.set(withSpring(target.width, springConfig('snappy', reduced)));
  }, [activeFrame, reduced, width, x]);

  const indicatorStyle = useAnimatedStyle(() => ({
    width: width.get(),
    transform: [{ translateX: x.get() }],
    opacity: width.get() > 0 ? 1 : 0,
  }));

  const onTabLayout = (key: K) => (e: LayoutChangeEvent) => {
    const { x: tabX, width: tabWidth } = e.nativeEvent.layout;
    setFrames((prev) => {
      const old = prev[key];
      if (old && old.x === tabX && old.width === tabWidth) return prev;
      return { ...prev, [key]: { x: tabX, width: tabWidth } };
    });
  };

  const [a, b, c, d] = items;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.wrapper, { paddingBottom: Math.max(bottomInset, spacing.md) }]}
    >
      {/* Content scrolling under the floating bar fades out instead of colliding with it. */}
      <EdgeFade
        edge="bottom"
        color={theme.colors.background}
        size={BOTTOM_NAV_HEIGHT + BOTTOM_NAV_ADD_OVERHANG + Math.max(bottomInset, spacing.md) + spacing.lg}
        testID="nav-scrim"
      />
      <View
        accessibilityRole="tablist"
        accessibilityLabel={accessibilityLabel}
        style={[
          styles.bar,
          { backgroundColor: theme.colors.elevatedSurface, borderColor: theme.colors.border },
          theme.elevation.e2,
        ]}
      >
        <Animated.View
          pointerEvents="none"
          style={[styles.indicator, { backgroundColor: theme.colors.primarySoft }, indicatorStyle]}
        />
        {[a, b].map((item) => (
          <Tab
            key={item.key}
            item={item}
            active={item.key === active}
            onPress={onSelect}
            onLayout={onTabLayout(item.key)}
          />
        ))}
        <View style={styles.addSlot}>
          <PressableScale
            testID="nav-add"
            onPress={onAdd}
            scaleTo={fabPressScale}
            accessibilityRole="button"
            accessibilityLabel={addLabel}
            containerStyle={styles.addTouch}
            style={[
              styles.add,
              { backgroundColor: theme.colors.primary, borderColor: theme.colors.background },
            ]}
          >
            <Plus
              size={iconSize.lg + 4}
              color={theme.colors.onPrimary}
              strokeWidth={iconStrokeWidth + 0.75}
            />
          </PressableScale>
        </View>
        {[c, d].map((item) => (
          <Tab
            key={item.key}
            item={item}
            active={item.key === active}
            onPress={onSelect}
            onLayout={onTabLayout(item.key)}
          />
        ))}
      </View>
    </View>
  );
}

type TabProps<K extends string> = {
  item: NavItem<K>;
  active: boolean;
  onPress: (key: K) => void;
  onLayout: (e: LayoutChangeEvent) => void;
};

function Tab<K extends string>({ item, active, onPress, onLayout }: TabProps<K>) {
  const theme = useTheme();
  const Icon = item.icon;
  const color = active ? theme.colors.primary : theme.colors.textSecondary;
  return (
    <View style={styles.tabSlot} onLayout={onLayout}>
      <PressableScale
        testID={`nav-${item.key}`}
        onPress={() => onPress(item.key)}
        accessibilityRole="tab"
        aria-selected={active}
        accessibilityLabel={item.badge ? `${item.label}, ${item.badge}` : item.label}
        containerStyle={styles.tabTouch}
        style={styles.tab}
      >
        <Icon
          size={iconSize.md}
          color={color}
          strokeWidth={active ? iconStrokeWidth + 0.5 : iconStrokeWidth}
        />
        <FitText variant="micro" color={active ? 'primary' : 'textSecondary'}>
          {item.label}
        </FitText>
      </PressableScale>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: spacing.md },
  bar: {
    height: BOTTOM_NAV_HEIGHT,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xs,
  },
  indicator: {
    position: 'absolute',
    left: 0,
    top: (BOTTOM_NAV_HEIGHT - touchTargetLarge - 4) / 2,
    height: touchTargetLarge + 4,
    borderRadius: radius.md,
  },
  tabSlot: { flex: 1 },
  tabTouch: { flex: 1 },
  tab: {
    minHeight: touchTargetLarge + 4,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingHorizontal: 2,
  },
  addSlot: { width: ADD_SIZE + spacing.md, alignItems: 'center' },
  addTouch: { marginTop: -BOTTOM_NAV_ADD_OVERHANG * 2 },
  add: {
    width: ADD_SIZE,
    height: ADD_SIZE,
    borderRadius: radius.full,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 4,
  },
});
