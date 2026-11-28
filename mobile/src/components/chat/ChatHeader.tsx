import { View } from 'react-native';
import { PressableFeedback } from '../common/PressableFeedback';
import { useRouter } from 'expo-router';
import { AppText } from '../common/AppText';
import { Avatar } from '../common/Avatar';
import { useTheme } from '../../core/theme/theme-provider';
import { bookingTag } from '../../utils/chat/format';
import type { ChatSide, Conversation } from '../../types/chat/chat';
import { Icon } from '../common/Icon';

const HOME: Record<ChatSide, '/customer/home' | '/artist/home'> = { customer: '/customer/home', artist: '/artist/home' };
const BOOKING: Record<ChatSide, '/customer/booking/[id]' | '/artist/booking/[id]'> = { customer: '/customer/booking/[id]', artist: '/artist/booking/[id]' };

interface ChatHeaderProps {
  conversation: Conversation | undefined;
  side: ChatSide;
}

/** Prototype chat header: back (home when the chat was opened from a push with nothing behind it), the other party's
 *  avatar and name (a customer opens the artist's page; artists have no customer page to open), and the booking the
 *  chat is about, which opens it. */
export function ChatHeader({ conversation, side }: ChatHeaderProps) {
  const theme = useTheme();
  const router = useRouter();
  const name = conversation?.counterpart.name ?? '';
  const booking = conversation?.booking ?? null;
  const counterpartId = conversation?.counterpart.id;
  const back = () => (router.canGoBack() ? router.back() : router.replace(HOME[side]));
  const openCounterpart = side === 'customer' && counterpartId
    ? () => router.push({ pathname: '/customer/artist/[id]', params: { id: counterpartId } })
    : undefined;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 12, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: theme.colors.separator }}>
      <PressableFeedback accessibilityRole="button" accessibilityLabel="Back" hitSlop={8} onPress={back} style={{ width: 36, height: 36, alignItems: 'center', justifyContent: 'center' }}>
        <Icon name="chevron-left" size={26} />
      </PressableFeedback>
      <PressableFeedback
        accessibilityRole={openCounterpart ? 'button' : undefined}
        accessibilityLabel={openCounterpart ? `${name}. Open their page` : name}
        disabled={!openCounterpart}
        onPress={openCounterpart}
        style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10 }}
      >
        <Avatar uri={conversation?.counterpart.photo_url ?? null} name={name || '?'} size={40} />
        <AppText variant="subtitle" numberOfLines={1} style={{ flex: 1, fontSize: 15, color: theme.colors.textPrimary }}>{name}</AppText>
      </PressableFeedback>
      {booking ? (
        <PressableFeedback
          accessibilityRole="button"
          accessibilityLabel={`${bookingTag(booking)}. Open the booking`}
          hitSlop={6}
          onPress={() => router.push({ pathname: BOOKING[side], params: { id: booking.id } })}
          style={{ maxWidth: '45%' }}
        >
          <AppText variant="caption" numberOfLines={2} style={{ color: theme.colors.pendingInk, textAlign: 'right' }}>{bookingTag(booking)}</AppText>
        </PressableFeedback>
      ) : null}
    </View>
  );
}
