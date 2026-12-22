import { Text } from "react-native";
import { get, post } from "../../api";
import { useAction, useResource } from "../../hooks";
import { when } from "../../models";
import { useSession, useUser } from "../../session";
import { Button, Card, Feedback, Page, s } from "../../ui";

interface Notice {
  id: string;
  read: boolean;
  message: string;
  createdAt: string;
}
const inbox = () =>
  get<{ notifications: Notice[]; unreadCount: number }>("notifications");

export default function Profile() {
  const user = useUser();
  const { logout } = useSession();
  const { data, error, loading, reload } = useResource(inbox);
  const { busy, run } = useAction();
  async function markRead() {
    await post("notifications/read-all");
    await reload();
  }

  return (
    <Page title="Account" reload={reload} refreshing={loading}>
      <Card>
        <Text style={s.caption}>{user.user_type || "Passenger"}</Text>
        <Text style={s.heading}>{user.name}</Text>
        <Text style={s.meta}>{user.email}</Text>
        <Button
          title="Sign out"
          disabled={busy}
          tone="light"
          onPress={() => run(logout)}
        />
      </Card>
      <Text style={s.heading}>Notifications</Text>
      <Feedback error={error} loading={loading && !data} reload={reload} />
      {!!data?.unreadCount && (
        <Button
          title={`Mark all read (${data.unreadCount})`}
          disabled={busy}
          onPress={() => run(markRead)}
        />
      )}
      {data && !data.notifications.length && (
        <Text style={s.meta}>You’re all caught up.</Text>
      )}
      {data?.notifications.map((item) => (
        <Card key={item.id}>
          <Text style={s.caption}>
            {item.read ? "" : "New • "}
            {when(item.createdAt)}
          </Text>
          <Text style={item.read ? s.meta : s.label}>{item.message}</Text>
        </Card>
      ))}
    </Page>
  );
}
