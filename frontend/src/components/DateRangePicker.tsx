import React, { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { Calendar, DateData } from 'react-native-calendars';
import { colors, font, space } from '../theme';
import { todayISO } from '../lib/format';

interface Props {
  start?: string;
  end?: string;
  /** ISO dates (YYYY-MM-DD) that cannot be rented. */
  unavailable: string[];
  onChange: (start?: string, end?: string) => void;
  maxDays?: number;
}

const DAY = 86400000;
const toMs = (iso: string) => Date.parse(`${iso}T00:00:00Z`);
const toISO = (ms: number) => new Date(ms).toISOString().slice(0, 10);

/**
 * Range picker: tap a start day, then an end day. Ranges that would cross an
 * unavailable day are refused, so the customer can only pick bookable stretches.
 */
export function DateRangePicker({ start, end, unavailable, onChange, maxDays = 30 }: Props) {
  const blocked = useMemo(() => new Set(unavailable), [unavailable]);

  const marked = useMemo(() => {
    const m: Record<string, object> = {};
    unavailable.forEach((d) => { m[d] = { disabled: true, disableTouchEvent: true, textColor: '#CBD5E1', marked: true, dotColor: colors.danger }; });
    if (start) {
      const last = end ?? start;
      for (let t = toMs(start); t <= toMs(last); t += DAY) {
        const d = toISO(t);
        m[d] = { ...(m[d] || {}), color: colors.primary, textColor: '#fff', startingDay: d === start, endingDay: d === last };
      }
    }
    return m;
  }, [start, end, unavailable]);

  const onDay = (day: DateData) => {
    const d = day.dateString;
    if (blocked.has(d)) return;
    if (!start || (start && end)) return onChange(d, undefined); // begin a new range
    if (d < start) return onChange(d, undefined);
    // Refuse ranges spanning an unavailable day or exceeding the maximum length.
    const days = Math.round((toMs(d) - toMs(start)) / DAY) + 1;
    for (let t = toMs(start); t <= toMs(d); t += DAY) if (blocked.has(toISO(t))) return onChange(d, undefined);
    if (days > maxDays) return onChange(d, undefined);
    onChange(start, d);
  };

  return (
    <View>
      <Calendar
        minDate={todayISO()}
        markingType="period"
        markedDates={marked}
        onDayPress={onDay}
        enableSwipeMonths
        theme={{
          todayTextColor: colors.primary,
          arrowColor: colors.primary,
          monthTextColor: colors.text,
          textMonthFontWeight: font.bold,
          textDayFontSize: 14,
          calendarBackground: '#fff',
        }}
        style={styles.cal}
      />
      <View style={styles.legend}>
        <View style={[styles.dot, { backgroundColor: colors.primary }]} /><Text style={styles.legendText}>Selected</Text>
        <View style={[styles.dot, { backgroundColor: colors.danger, marginLeft: space.lg }]} /><Text style={styles.legendText}>Unavailable</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  cal: { borderRadius: 16, overflow: 'hidden', borderWidth: 1, borderColor: colors.border },
  legend: { flexDirection: 'row', alignItems: 'center', marginTop: space.sm },
  dot: { width: 10, height: 10, borderRadius: 5, marginRight: 6 },
  legendText: { fontSize: 12, color: colors.textMuted },
});
