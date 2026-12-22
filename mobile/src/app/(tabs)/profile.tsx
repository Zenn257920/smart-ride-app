import { Text, View, Pressable } from "react-native";
import Bell from "lucide-react-native/icons/bell";
import BellRing from "lucide-react-native/icons/bell-ring";
import LogOut from "lucide-react-native/icons/log-out";
import { EmptyState } from "../../components";
import { get, post } from "../../api";
import { useAction, useResource } from "../../hooks";
import { placeLabel } from "../../presentation";
import { when } from "../../models";
import { useSession, useUser } from "../../session";
import {
  Button,
  Card,
  Feedback,
  Page,
  green,
  mint,
  s,
  muted,
  border,
} from "../../ui";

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
        <View style={s.row}>
          <View
            style={{
              height: 58,
              width: 58,
              backgroundColor: mint,
              borderRadius: 29,
              justifyContent: "center",
              alignItems: "center",
            }}
          >
            <Text style={[s.heading, { color: green }]}>
              {user.name.trim().slice(0, 1).toUpperCase()}
            </Text>
          </View>
          <View style={{ gap: 4, flex: 1 }}>
            <Text style={s.caption}>
              {user.user_type === "driver" ? "Driver" : "Passenger"}
            </Text>
            <Text style={s.heading}>{user.name}</Text>
            <Text style={s.meta}>{user.email}</Text>
          </View>
        </View>
      </Card>
      <View style={s.row}>
        <Text style={[s.heading, { flex: 1 }]}>Notifications</Text>
        {!!data?.unreadCount && (
          <Pressable
            accessibilityRole="button"
            style={{ minHeight: 44, justifyContent: "center" }}
            disabled={busy}
            onPress={() => run(markRead)}
          >
            <Text style={[s.label, { color: green }]}>
              Mark all read ({data.unreadCount})
            </Text>
          </Pressable>
        )}
      </View>
      <Feedback error={error} loading={loading && !data} reload={reload} />
      {data && !error && (
        <Card>
          {!data.notifications.length && (
            <EmptyState
              art={<Bell size={31} color={green} />}
              title="You’re all caught up"
            />
          )}
          {data.notifications.map((item, index) => {
            const Icon = item.read ? Bell : BellRing;
            return (
              <View
                key={item.id}
                style={[
                  s.row,
                  {
                    alignItems: "flex-start",
                    borderTopWidth: index ? 1 : 0,
                    borderColor: border,
                    paddingTop: index ? 15 : 0,
                  },
                ]}
              >
                <View
                  style={{
                    backgroundColor: item.read ? "#f5f7f6" : mint,
                    borderRadius: 18,
                    padding: 9,
                  }}
                >
                  <Icon color={item.read ? muted : green} size={18} />
                </View>
                <View style={{ flex: 1, gap: 5 }}>
                  <Text
                    style={[item.read ? s.meta : s.label, { lineHeight: 21 }]}
                  >
                    {placeLabel(item.message)}
                  </Text>
                  <Text
                    style={{ color: item.read ? muted : green, fontSize: 12 }}
                  >
                    {item.read ? "" : "New  "}
                    {when(item.createdAt)}
                  </Text>
                </View>
              </View>
            );
          })}
        </Card>
      )}
      <Button
        icon={<LogOut color="#a22f25" size={18} />}
        title="Sign out"
        tone="danger"
        disabled={busy}
        onPress={() => run(logout)}
      />
    </Page>
  );
}
