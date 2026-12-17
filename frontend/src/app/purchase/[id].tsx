import React, { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';
import { Badge, Banner, Button, Card, ErrorState, Loading, Row, Screen, SectionHeader } from '../../components/ui';
import { PersonCard, ProductMini, ReasonModal, Timeline } from '../../components/Shared';
import { api } from '../../lib/api';
import { fmtDate, money, PURCHASE_STATUS } from '../../lib/format';
import { useAction, useQuery } from '../../lib/hooks';
import type { Purchase } from '../../lib/types';
import { colors } from '../../theme';

export default function PurchaseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { busy, error, run } = useAction();
  const [modal, setModal] = useState<'reject' | 'cancel' | null>(null);
  const q = useQuery(async () => (await api.get<{ request: Purchase }>(`/purchases/${id}`)).data.request, [id]);

  if (q.loading) return <Screen back title="Purchase"><Loading /></Screen>;
  if (q.error || !q.data) return <Screen back title="Purchase"><ErrorState message={q.error ?? 'Not found'} onRetry={q.reload} /></Screen>;
  const p = q.data;
  const tone = PURCHASE_STATUS[p.status];
  const isOwner = p.viewerRole === 'owner';
  const isBuyer = p.viewerRole === 'buyer';

  const post = async (path: string, body?: object) => { const r = await run(() => api.post(`/purchases/${p._id}/${path}`, body)); if (r) q.refetch(); };
  const actions: React.ReactNode[] = [];
  if (isOwner) {
    if (p.status === 'pending') {
      actions.push(<Button key="a" title="Accept request" icon="checkmark" onPress={() => post('accept')} loading={busy} />);
      actions.push(<Button key="r" title="Reject" variant="danger" onPress={() => setModal('reject')} />);
    }
    if (p.status === 'accepted') {
      actions.push(<Button key="c" title="Confirm handover & payment received" icon="checkmark-done" loading={busy}
        onPress={() => Alert.alert('Complete sale', 'Confirm you handed over the item and received payment? The listing will be marked sold.', [{ text: 'Not now', style: 'cancel' }, { text: 'Confirm', onPress: () => post('complete') }])} />);
      actions.push(<Button key="x" title="Cancel sale" variant="danger" onPress={() => setModal('cancel')} />);
    }
  }
  if (isBuyer) {
    if (p.status === 'pending' || p.status === 'accepted') actions.push(<Button key="x" title={p.status === 'pending' ? 'Withdraw request' : 'Cancel purchase'} variant="danger" onPress={() => setModal('cancel')} />);
    if (p.status === 'completed') actions.push(<Button key="rv" title="Leave a review" icon="star-outline" onPress={() => router.push({ pathname: '/review/new', params: { type: 'purchase', id: p._id, title: p.productSnapshot.title } })} />);
  }

  return (
    <Screen back title="Purchase details" refreshing={q.refreshing} onRefresh={q.refetch}>
      {error && <Banner kind="error" message={error} />}
      {p.status === 'pending' && isBuyer && <Banner kind="info" message="Waiting for the owner to accept your request." />}
      {p.status === 'accepted' && <Banner kind="success" message="Accepted! Arrange the handover and pay the owner directly. The owner confirms once done." />}
      <Card>
        <ProductMini title={p.productSnapshot.title} image={p.productSnapshot.image} />
        <View style={{ marginTop: 12 }}><Badge label={tone.label} fg={tone.fg} bg={tone.bg} /></View>
      </Card>
      <SectionHeader title="Summary" />
      <Card>
        <Row label="Price" value={money(p.price)} bold />
        <Row label="Requested" value={fmtDate(p.createdAt)} />
        <Row label="Payment" value="Pay at handover" last />
      </Card>
      {!!p.message && <Card style={{ marginTop: 12 }}><Text style={{ color: colors.textMuted, fontSize: 12 }}>Message</Text><Text style={{ color: colors.text, marginTop: 4 }}>{p.message}</Text></Card>}
      <SectionHeader title={isOwner ? 'Buyer' : 'Seller'} />
      <PersonCard label={isOwner ? 'Buyer' : 'Seller'} person={isOwner ? p.buyer : p.owner} />
      {actions.length > 0 && <View style={{ gap: 10, marginTop: 20 }}>{actions}</View>}
      <SectionHeader title="Status history" />
      <Timeline entries={p.statusHistory} />
      {modal && (
        <ReasonModal visible title={modal === 'reject' ? 'Reject this request?' : 'Cancel this purchase?'} confirmLabel={modal === 'reject' ? 'Reject' : 'Cancel purchase'}
          onClose={() => setModal(null)} onSubmit={(reason) => { const m = modal; setModal(null); post(m, { reason: reason || undefined }); }} />
      )}
    </Screen>
  );
}
