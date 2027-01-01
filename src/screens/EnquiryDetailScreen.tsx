import React, { useCallback, useMemo } from 'react';
import { RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import {
  CalendarClock,
  ClipboardList,
  Globe,
  Inbox,
  Mail,
  MessageCircle,
  Phone,
  Sparkles,
  UserCheck,
  UserPlus,
} from 'lucide-react-native';
import { Colors, Radii, Spacing, Typography } from '../theme/colors';
import { Avatar, Button, Card, EmptyState, ScreenHeader, SectionHeader } from '../components/ui';
import { useListEnquiriesQuery, Enquiry } from '../services/salesApi';
import { useGetCustomersQuery } from '../services/customerApi';
import { useAuth } from '../services/AuthContext';
import { hasPermission, Permissions } from '../utils/rbac';
import { ContactTile, InfoRow, Pill } from '../components/sales/SalesBits';
import {
  callPhone,
  enquiryWhatsAppGreeting,
  formatDateTime,
  isWithinHours,
  openEmail,
  openWhatsApp,
  phoneKey,
  sourceLabel,
  timeAgo,
} from '../components/sales/salesUtils';

const EnquiryDetailScreen = ({ route, navigation }: any) => {
  const initial: Enquiry | undefined = route.params?.enquiry;
  const { user } = useAuth();
  const canCreateOrder = hasPermission(user?.role, Permissions.VIEW_ORDERS_TAB);

  // There is no GET /api/enquiry/:id — read the fresh copy from the list cache (falls back to the param).
  const { fresh, isFetching, refetch } = useListEnquiriesQuery(undefined, {
    selectFromResult: ({ data, isFetching: f }) => ({
      fresh: initial ? data?.find((e) => e.id === initial.id) : undefined,
      isFetching: f,
    }),
  });
  const enquiry = fresh || initial;
  const onRefresh = useCallback(() => {
    refetch();
  }, [refetch]);

  const { data: customers, isError: customersError } = useGetCustomersQuery();
  const matchedCustomer = useMemo(() => {
    const key = phoneKey(enquiry?.phone);
    if (!key || key.length < 10 || !customers) return undefined;
    return customers.find((c) => phoneKey(c.phone) === key);
  }, [customers, enquiry?.phone]);

  const startOrder = useCallback(() => {
    // NewOrderScreen only accepts `orderToEdit` (edit mode for an existing order), so it cannot be
    // pre-filled from an enquiry; open a blank form.
    navigation.navigate('NewOrder');
  }, [navigation]);

  if (!enquiry) {
    return (
      <View style={styles.container}>
        <ScreenHeader title="Enquiry" onBack={() => navigation.goBack()} />
        <EmptyState
          icon={Inbox}
          title="Enquiry not found"
          message="It may have been removed. Go back and pick another one."
          actionLabel="Go back"
          onAction={() => navigation.goBack()}
        />
      </View>
    );
  }

  const isNew = isWithinHours(enquiry.createdAt, 24);
  const greeting = enquiryWhatsAppGreeting(enquiry.name, enquiry.subject);

  return (
    <View style={styles.container}>
      <ScreenHeader
        title="Enquiry"
        subtitle={`Received ${timeAgo(enquiry.createdAt)}`}
        onBack={() => navigation.goBack()}
      />

      <ScrollView
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl refreshing={isFetching} onRefresh={onRefresh} tintColor={Colors.primary} colors={[Colors.primary]} />
        }
      >
        {/* Contact hero */}
        <Card style={styles.hero}>
          <View style={styles.heroTop}>
            <Avatar name={enquiry.name} size={56} />
            <View style={{ flex: 1 }}>
              <Text style={styles.heroName} numberOfLines={2} selectable>
                {enquiry.name || 'Unknown'}
              </Text>
              <View style={styles.pills}>
                {isNew && <Pill label="New" color={Colors.primary} bg={Colors.primaryLight} icon={Sparkles} />}
                <Pill label={sourceLabel(enquiry.source)} color={Colors.info} bg={Colors.infoLight} icon={Globe} />
              </View>
            </View>
          </View>
          <View style={styles.contactRow}>
            <ContactTile
              icon={Phone}
              label="Call"
              color={Colors.primary}
              bg={Colors.primaryLight}
              onPress={() => callPhone(enquiry.phone)}
              disabled={!enquiry.phone}
            />
            <ContactTile
              icon={MessageCircle}
              label="WhatsApp"
              color={Colors.success}
              bg={Colors.successLight}
              onPress={() => openWhatsApp(enquiry.phone, greeting)}
              disabled={!enquiry.phone}
            />
            <ContactTile
              icon={Mail}
              label="Email"
              color={Colors.info}
              bg={Colors.infoLight}
              onPress={() => openEmail(enquiry.email, `Re: ${enquiry.subject || 'Your enquiry'} — Srivatsasa & Koundinya Caterers`)}
              disabled={!enquiry.email}
            />
          </View>
        </Card>

        {/* Message */}
        <SectionHeader title="Message" style={styles.section} />
        <Card>
          {!!enquiry.subject && (
            <Text style={styles.subject} selectable>
              {enquiry.subject}
            </Text>
          )}
          <Text style={styles.message} selectable>
            {enquiry.message || 'No message provided.'}
          </Text>
        </Card>

        {/* Details */}
        <SectionHeader title="Details" style={styles.section} />
        <Card style={styles.detailsCard}>
          <InfoRow
            icon={Phone}
            label="Phone"
            value={enquiry.phone || '—'}
            onPress={enquiry.phone ? () => callPhone(enquiry.phone) : undefined}
          />
          <InfoRow
            icon={Mail}
            label="Email"
            value={enquiry.email || '—'}
            onPress={enquiry.email ? () => openEmail(enquiry.email) : undefined}
          />
          <InfoRow icon={Globe} label="Source" value={enquiry.source || 'unknown'} />
          <InfoRow icon={CalendarClock} label="Received" value={formatDateTime(enquiry.createdAt)} last />
        </Card>

        {/* Customer match */}
        {!customersError && customers && (
          <>
            <SectionHeader title="Customer" style={styles.section} />
            <Card style={styles.customerCard}>
              <View
                style={[
                  styles.customerIcon,
                  { backgroundColor: matchedCustomer ? Colors.successLight : Colors.accentLight },
                ]}
              >
                {matchedCustomer ? (
                  <UserCheck size={20} color={Colors.success} strokeWidth={2.2} />
                ) : (
                  <UserPlus size={20} color={Colors.secondary} strokeWidth={2.2} />
                )}
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.customerTitle} numberOfLines={1}>
                  {matchedCustomer ? `Existing customer · ${matchedCustomer.name}` : 'New contact'}
                </Text>
                <Text style={styles.customerCaption}>
                  {matchedCustomer
                    ? 'This phone number is already in your customer list.'
                    : 'Not in your customer list yet — add them while creating the order.'}
                </Text>
              </View>
            </Card>
          </>
        )}

        {/* Next step */}
        <SectionHeader title="Next step" style={styles.section} />
        <Card>
          <Text style={styles.nextText}>
            {canCreateOrder
              ? `Start an order for ${enquiry.name?.split(' ')[0] || 'this contact'}. ${
                  matchedCustomer ? `Pick “${matchedCustomer.name}”` : 'Add them as a customer'
                } in the order form — enquiry details aren't copied over automatically.`
              : "You don't have access to create orders. Ask an admin to follow up on this enquiry."}
          </Text>
          {canCreateOrder && (
            <Button title="Create order" icon={ClipboardList} onPress={startOrder} style={{ marginTop: 14 }} />
          )}
          <Button
            title="Reply on WhatsApp"
            icon={MessageCircle}
            variant="secondary"
            onPress={() => openWhatsApp(enquiry.phone, greeting)}
            disabled={!enquiry.phone}
            style={{ marginTop: 10 }}
          />
        </Card>
      </ScrollView>
    </View>
  );
};

const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: Colors.background },
  content: { padding: Spacing.screen, paddingBottom: 40 },
  section: { marginTop: Spacing.xxl },

  hero: { gap: Spacing.lg },
  heroTop: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  heroName: { ...Typography.h2, color: Colors.text },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6 },
  contactRow: { flexDirection: 'row', gap: 10 },

  subject: { ...Typography.h3, color: Colors.text, marginBottom: 8 },
  message: { fontSize: 14.5, lineHeight: 21, color: Colors.textSecondary },

  detailsCard: { paddingVertical: Spacing.xs },

  customerCard: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  customerIcon: {
    width: 44,
    height: 44,
    borderRadius: Radii.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  customerTitle: { ...Typography.bodyBold, color: Colors.text },
  customerCaption: { ...Typography.caption, color: Colors.textSecondary, marginTop: 2, lineHeight: 17 },

  nextText: { ...Typography.body, color: Colors.textSecondary, lineHeight: 20 },
});

export default EnquiryDetailScreen;
