import React, { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Badge, Banner, Button, Card, ErrorState, Loading, Row, Screen, SectionHeader } from '../../components/ui';
import { PersonCard, ProductMini, ReasonModal, Timeline } from '../../components/Shared';
import { api } from '../../lib/api';
import { fmtDate, fmtRange, money, RENTAL_STATUS } from '../../lib/format';
import { useAction, useQuery } from '../../lib/hooks';
import type { Rental } from '../../lib/types';
import { colors } from '../../theme';

type Act = 'reject' | 'cancel' | 'dispute';
const MODAL: Record<Act, { title: string; required: boolean; label: string }> = {
  reject: { title: 'Reject this request?', required: false, label: 'Reject' },
  cancel: { title: 'Cancel this booking?', required: false, label: 'Cancel booking' },
  dispute: { title: 'Describe the problem', required: true, label: 'Open dispute' },
};

export default function BookingDetail() {
  const { id, created } = useLocalSearchParams<{ id: string; created?: string }>();
  const router = useRouter();
  const { busy, error, run } = useAction();
  const [modal, setModal] = useState<Act | null>(null);
  const q = useQuery(async () => (await api.get<{ booking: Rental }>(`/rentals/${id}`)).data.booking, [id]);

  if (q.loading) return <Screen back title="Booking"><Loading /></Screen>;
  if (q.error || !q.data) return <Screen back title="Booking"><ErrorState message={q.error ?? 'Not found'} onRetry={q.reload} /></Screen>;
  const b = q.data;
  const tone = RENTAL_STATUS[b.status];
  const isOwner = b.viewerRole === 'owner';
  const isCustomer = b.viewerRole === 'customer';

  const post = async (path: string, body?: object) => { const r = await run(() => api.post(`/rentals/${b._id}/${path}`, body)); if (r) q.refetch(); };
  const confirm = (title: string, msg: string, path: string) => Alert.alert(title, msg, [{ text: 'Not now', style: 'cancel' }, { text: 'Confirm', onPress: () => post(path) }]);

  const actions: React.ReactNode[] = [];
  if (isOwner) {
    if (b.status === 'pending') {
      actions.push(<Button key="a" title="Accept request" icon="checkmark" onPress={() => post('accept')} loading={busy} />);
      actions.push(<Button key="r" title="Reject" variant="danger" onPress={() => setModal('reject')} />);
    }
    if (b.status === 'accepted') {
      actions.push(<Button key="h" title="Confirm handover" icon="swap-horizontal" onPress={() => confirm('Confirm handover', 'Confirm you have handed the item to the renter?', 'handover')} loading={busy} />);
      actions.push(<Button key="c" title="Cancel booking" variant="danger" onPress={() => setModal('cancel')} />);
    }
    if (['active', 'overdue', 'return_requested'].includes(b.status)) {
      actions.push(<Button key="cr" title="Confirm item returned" icon="checkmark-done" onPress={() => confirm('Confirm return', 'Confirm the item was returned in good condition? This completes the rental.', 'confirm-return')} loading={busy} />);
    }
  }
  if (isCustomer) {
    if (b.status === 'pending' || b.status === 'accepted') actions.push(<Button key="c" title="Cancel booking" variant="danger" onPress={() => setModal('cancel')} />);
    if (b.status === 'active' || b.status === 'overdue') actions.push(<Button key="rr" title="I've returned the item" icon="return-down-back" onPress={() => confirm('Mark as returned', 'Let the owner know you have returned the item?', 'return-request')} loading={busy} />);
    if (b.status === 'completed' || b.status === 'resolved') actions.push(<Button key="rv" title="Leave a review" icon="star-outline" onPress={() => router.push({ pathname: '/review/new', params: { type: 'rental', id: b._id, title: b.productSnapshot.title } })} />);
  }
  if (['active', 'overdue', 'return_requested'].includes(b.status)) {
    actions.push(<Button key="d" title="Report a problem / dispute" variant="ghost" onPress={() => setModal('dispute')} />);
  }

  return (
    <Screen back title="Booking details" refreshing={q.refreshing} onRefresh={q.refetch}>
      {created === '1' && <Banner kind="success" message="Request sent! The owner will review it shortly." />}
      {error && <Banner kind="error" message={error} />}
      {b.status === 'overdue' && <Banner kind="error" message="This rental is overdue. Please return the item as soon as possible." />}
      {b.status === 'disputed' && <Banner kind="info" message="A dispute is open. Our team will review it and contact both parties." />}

      <Card>
        <ProductMini title={b.productSnapshot.title} image={b.productSnapshot.image} />
        <View style={{ marginTop: 12 }}><Badge label={tone.label} fg={tone.fg} bg={tone.bg} /></View>
      </Card>

      <SectionHeader title="Rental summary" />
      <Card>
        <Row label="Dates" value={fmtRange(b.startDate, b.endDate)} />
        <Row label="Duration" value={`${b.days} day${b.days > 1 ? 's' : ''}`} />
        <Row label="Return by" value={fmtDate(b.returnDueDate ?? b.endDate)} />
        <Row label="Rent" value={money(b.rentTotal)} />
        <Row label="Deposit (refundable)" value={money(b.deposit)} />
        <Row label="Total" value={money(b.grandTotal)} bold />
        <Row label="Payment" value="Pay owner at handover" last />
      </Card>
      {!!b.message && <Card style={{ marginTop: 12 }}><Text style={{ color: colors.textMuted, fontSize: 12 }}>Message</Text><Text style={{ color: colors.text, marginTop: 4 }}>{b.message}</Text></Card>}

      <SectionHeader title={isOwner ? 'Renter' : 'Owner'} />
      <PersonCard label={isOwner ? 'Renter' : 'Owner'} person={isOwner ? b.customer : b.owner} />

      {actions.length > 0 && <View style={{ gap: 10, marginTop: 20 }}>{actions}</View>}

      <SectionHeader title="Status history" />
      <Timeline entries={b.statusHistory} />

      {modal && (
        <ReasonModal
          visible title={MODAL[modal].title} required={MODAL[modal].required} confirmLabel={MODAL[modal].label}
          onClose={() => setModal(null)}
          onSubmit={(reason) => { const m = modal; setModal(null); post(m, { reason: reason || undefined }); }}
        />
      )}
    </Screen>
  );
}
