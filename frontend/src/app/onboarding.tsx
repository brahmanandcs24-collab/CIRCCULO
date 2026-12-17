import React, { useRef, useState } from 'react';
import { Animated, FlatList, StyleSheet, Text, View, useWindowDimensions } from 'react-native';

type ViewToken = { index?: number | null };
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button } from '../components/ui';
import { useAuth } from '../store/auth';
import { colors, font } from '../theme';

type IconName = React.ComponentProps<typeof Ionicons>['name'];
const SLIDES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'cube-outline', title: 'Own it less. Use it more.', text: 'Rent cameras, ethnic wear, tools and more from people in your community — only for as long as you need.' },
  { icon: 'cash-outline', title: 'Earn from what sits idle', text: 'List items you rarely use for rent or resale and manage every request from your owner dashboard.' },
  { icon: 'shield-checkmark-outline', title: 'Safe, simple and local', text: 'Verified members, condition photos, ratings and clear return rules keep every transaction trustworthy.' },
];

export default function Onboarding() {
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { finishOnboarding } = useAuth();
  const [index, setIndex] = useState(0);
  const scrollX = useRef(new Animated.Value(0)).current;
  const listRef = useRef<FlatList>(null);
  const last = index === SLIDES.length - 1;

  const done = async () => { await finishOnboarding(); router.replace('/login'); };
  const next = () => (last ? done() : listRef.current?.scrollToIndex({ index: index + 1 }));
  const onViewable = useRef(({ viewableItems }: { viewableItems: ViewToken[]; changed?: ViewToken[] }) => {
    if (viewableItems[0]?.index != null) setIndex(viewableItems[0].index);
  }).current;

  return (
    <View style={[styles.wrap, { paddingTop: insets.top, paddingBottom: Math.max(insets.bottom, 16) }]}>
      <View style={styles.skipRow}>{!last && <Text style={styles.skip} onPress={done}>Skip</Text>}</View>
      <FlatList
        ref={listRef}
        data={SLIDES}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        keyExtractor={(s) => s.title}
        onViewableItemsChanged={onViewable}
        viewabilityConfig={{ viewAreaCoveragePercentThreshold: 60 }}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { x: scrollX } } }], { useNativeDriver: false })}
        scrollEventThrottle={16}
        renderItem={({ item }) => (
          <View style={[styles.slide, { width }]}>
            <View style={styles.illus}><Ionicons name={item.icon} size={84} color={colors.primary} /></View>
            <Text style={styles.title}>{item.title}</Text>
            <Text style={styles.text}>{item.text}</Text>
          </View>
        )}
      />
      <View style={styles.dots}>
        {SLIDES.map((_, i) => {
          const w = scrollX.interpolate({ inputRange: [(i - 1) * width, i * width, (i + 1) * width], outputRange: [8, 26, 8], extrapolate: 'clamp' });
          return <Animated.View key={i} style={[styles.dot, { width: w, backgroundColor: i === index ? colors.primary : '#CBD5E1' }]} />;
        })}
      </View>
      <View style={{ paddingHorizontal: 24 }}>
        <Button title={last ? 'Get started' : 'Next'} onPress={next} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { flex: 1, backgroundColor: '#fff' },
  skipRow: { height: 40, alignItems: 'flex-end', justifyContent: 'center', paddingHorizontal: 24 },
  skip: { color: colors.textMuted, fontWeight: font.semibold, fontSize: 15 },
  slide: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
  illus: { width: 200, height: 200, borderRadius: 100, backgroundColor: colors.primarySoft, alignItems: 'center', justifyContent: 'center', marginBottom: 40 },
  title: { fontSize: 26, fontWeight: font.heavy, color: colors.text, textAlign: 'center' },
  text: { fontSize: 15, lineHeight: 23, color: colors.textMuted, textAlign: 'center', marginTop: 14 },
  dots: { flexDirection: 'row', justifyContent: 'center', alignItems: 'center', gap: 6, marginBottom: 24 },
  dot: { height: 8, borderRadius: 4 },
});
