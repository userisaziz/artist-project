import { useRouter } from 'expo-router';
import { NotificationInbox } from '../../src/components/notifications/NotificationInbox';
import { safeNotificationLink } from '../../src/utils/notifications/link';
import { toast } from '../../src/core/toast/toast';

// Home → bell: the customer's notifications. A link is checked before it becomes a route.
export default function CustomerNotifications() {
  const router = useRouter();
  return (
    <NotificationInbox
      onNavigate={(link) => {
        const href = safeNotificationLink(link, 'customer');
        if (href) router.push(href);
        else toast('error', 'This notification can’t be opened', 'It may point to something that no longer exists.');
      }}
    />
  );
}
