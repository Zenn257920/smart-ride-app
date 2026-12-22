import { useState } from "react";
import { Alert, Pressable, Text, View } from "react-native";
import ArrowUpRight from "lucide-react-native/icons/arrow-up-right";
import ArrowDownLeft from "lucide-react-native/icons/arrow-down-left";
import ChevronDown from "lucide-react-native/icons/chevron-down";
import ChevronUp from "lucide-react-native/icons/chevron-up";
import WalletIcon from "lucide-react-native/icons/wallet";
import ReceiptText from "lucide-react-native/icons/receipt-text";
import Clock3 from "lucide-react-native/icons/clock-3";
import LockKeyhole from "lucide-react-native/icons/lock-keyhole";
import { ActionSheet, EmptyState, Status } from "../../components";
import { transactionName, placeLabel } from "../../presentation";
import Plus from "lucide-react-native/icons/plus";
import { get, post } from "../../api";
import { useAction, useIdempotentPost, useResource } from "../../hooks";
import {
  money,
  when,
  type Account,
  type Balance,
  type Transaction,
} from "../../models";
import {
  Button,
  Card,
  Choice,
  confirmAction,
  Feedback,
  Field,
  green,
  mint,
  border,
  muted,
  Page,
  s,
} from "../../ui";

async function wallet() {
  const [balance, { transactions }, { settings }] = await Promise.all([
    get<Balance>("wallet/balance"),
    get<{ transactions: Transaction[] }>("wallet/transactions"),
    get<{ settings: Account[] }>("payment-settings"),
  ]);
  return { balance, transactions, settings };
}

export default function Wallet() {
  const { data, loading, error, reload } = useResource(wallet);
  const [mode, setMode] = useState<"topup" | "withdraw">();
  const balance = data?.balance;
  return (
    <Page title="Wallet" reload={reload} refreshing={loading}>
      <Feedback error={error} reload={reload} loading={loading && !data} />
      {balance && data && (
        <>
          <View
            style={[
              s.card,
              {
                backgroundColor: "#064a3b",
                borderWidth: 0,
                padding: 21,
                gap: 17,
              },
            ]}
          >
            <View style={s.row}>
              <WalletIcon color="#acf1ce" size={21} />
              <Text style={[s.label, { color: "#dcffef", flex: 1 }]}>
                Available balance
              </Text>
            </View>
            <Text style={[s.title, { color: "white" }]}>
              {money(balance.balance)}
            </Text>
            <View
              style={[
                s.row,
                { borderTopWidth: 1, borderColor: "#ffffff39", paddingTop: 15 },
              ]}
            >
              {[
                ["Held for rides", money(balance.heldPrepayments)],
                ["Pending top-ups", money(balance.pendingTopups)],
              ].map(([title, value]) => (
                <View key={title} style={{ flex: 1, gap: 4 }}>
                  {title === "Held for rides" ? (
                    <LockKeyhole size={16} color="#c4ead9" />
                  ) : (
                    <Clock3 size={16} color="#c4ead9" />
                  )}
                  <Text style={{ color: "#c4ead9", fontSize: 13 }}>
                    {title}
                  </Text>
                  <Text style={[s.label, { color: "white" }]}>{value}</Text>
                </View>
              ))}
            </View>
            <View style={s.row}>
              <View style={{ flex: 1 }}>
                <Button
                  title="Top up"
                  icon={<Plus size={17} color={green} />}
                  tone="light"
                  onPress={() => setMode("topup")}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  title="Withdraw"
                  icon={<ArrowUpRight size={17} color={green} />}
                  tone="light"
                  onPress={() => setMode("withdraw")}
                />
              </View>
            </View>
          </View>
          {mode && (
            <Transfer
              key={mode}
              mode={mode}
              accounts={data.settings}
              balance={balance.balance}
              close={() => setMode(undefined)}
              reload={reload}
            />
          )}
          <Text style={s.heading}>Recent activity</Text>
          <Card>
            {!data.transactions.length && (
              <EmptyState
                art={<ReceiptText color={green} size={32} />}
                title="No transactions yet"
              />
            )}
            {data.transactions.map((item, index) => (
              <TransactionRow key={item.id} item={item} first={index === 0} />
            ))}
          </Card>
        </>
      )}
    </Page>
  );
}

function TransactionRow({
  item,
  first,
}: {
  item: Transaction;
  first: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const incoming = item.amount > 0;
  const Arrow = incoming ? ArrowDownLeft : ArrowUpRight;
  const Chevron = expanded ? ChevronUp : ChevronDown;
  const color = incoming && item.status === "completed" ? green : "#223f37";
  return (
    <Pressable
      accessibilityRole={item.description ? "button" : undefined}
      accessibilityState={{ expanded }}
      disabled={!item.description}
      onPress={() => setExpanded(!expanded)}
      style={{
        gap: 10,
        borderTopWidth: first ? 0 : 1,
        borderColor: border,
        paddingTop: first ? 0 : 16,
      }}
    >
      <View style={s.row}>
        <View
          style={{
            padding: 9,
            borderRadius: 19,
            backgroundColor: incoming ? mint : "#eef2f2",
          }}
        >
          <Arrow color={color} size={19} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Text style={s.label}>{transactionName(item.type)}</Text>
          <Text style={{ fontSize: 12, color: muted }}>
            {when(item.createdAt)}
          </Text>
        </View>
        <View style={{ gap: 5, alignItems: "flex-end", maxWidth: "46%" }}>
          <Text style={[s.label, { color, fontVariant: ["tabular-nums"] }]}>
            {incoming ? "+" : ""}
            {money(item.amount)}
          </Text>
          <View style={[s.row, { gap: 4 }]}>
            <Status value={item.status} />
            {!!item.description && <Chevron size={15} color={muted} />}
          </View>
        </View>
      </View>
      {expanded && (
        <Text style={s.meta}>{placeLabel(item.description ?? "")}</Text>
      )}
    </Pressable>
  );
}

function Transfer({
  mode,
  accounts,
  balance,
  close,
  reload,
}: {
  mode: "topup" | "withdraw";
  accounts: Account[];
  balance: number;
  close: () => void;
  reload: () => Promise<void>;
}) {
  const topup = mode === "topup";
  const [provider, setProvider] = useState(accounts[0]?.provider);
  const [amount, setAmount] = useState("");
  const [phone, setPhone] = useState("");
  const [reference, setReference] = useState("");
  const account = accounts.find((a) => a.provider === provider);
  const { busy, run } = useAction();
  const send = useIdempotentPost();
  const value = Number(amount);
  const valid =
    Number.isSafeInteger(value) &&
    value >= 1000 &&
    (topup ? !!account && !!reference.trim() : value <= balance);

  function submit() {
    const detail = topup
      ? `Confirm that you transferred ${money(value)} to ${account?.accountNumber} using ${provider}.`
      : `Withdraw ${money(value)} from your available balance?`;
    confirmAction(topup ? "Submit top-up?" : "Confirm withdrawal", detail, () =>
      run(async () => {
        if (topup) {
          await post("wallet/topup", {
            amount: value,
            method: provider,
            phone: phone.trim() || undefined,
            transactionId: reference.trim(),
          });
        } else {
          await send("wallet/withdraw", { amount: value });
        }
        close();
        Alert.alert(
          "Wallet",
          topup ? "Top-up submitted for review." : "Withdrawal submitted.",
        );
        await reload();
      }),
    );
  }

  return (
    <ActionSheet
      title={topup ? "Top up" : "Withdraw"}
      close={close}
      busy={busy}
      footer={
        <Button
          title={topup ? "Submit for review" : "Withdraw"}
          loading={busy}
          disabled={!valid}
          onPress={submit}
        />
      }
    >
      {!topup && <Text style={s.label}>Available {money(balance)}</Text>}
      {topup &&
        (accounts.length ? (
          <>
            <Choice<string>
              value={provider}
              change={setProvider}
              options={accounts.map((a) => [a.provider, a.provider])}
            />
            <View
              style={{
                backgroundColor: mint,
                gap: 5,
                borderRadius: 15,
                padding: 14,
              }}
            >
              <Text style={s.meta}>
                Transfer to {account?.accountName} first
              </Text>
              <Text selectable style={s.heading}>
                {account?.accountNumber}
              </Text>
            </View>
            <Field
              label="Sender phone (optional)"
              keyboardType="phone-pad"
              value={phone}
              onChangeText={setPhone}
            />
            <Field
              label="Transaction ID"
              value={reference}
              onChangeText={setReference}
            />
          </>
        ) : (
          <Text style={s.meta}>No payment accounts available.</Text>
        ))}
      <Field
        label="Amount (MMK)"
        placeholder="Minimum 1,000"
        value={amount}
        keyboardType="number-pad"
        onChangeText={(v) => setAmount(v.replace(/[^0-9]/g, ""))}
      />
    </ActionSheet>
  );
}
