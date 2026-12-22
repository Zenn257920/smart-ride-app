import { useState } from "react";
import { Alert, Text, View } from "react-native";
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
          <View style={[s.card, { backgroundColor: green }]}>
            <Text style={[s.caption, { color: "#bbf2ce" }]}>
              Available balance
            </Text>
            <Text style={[s.title, { color: "white" }]}>
              {money(balance.balance)}
            </Text>
            <Text style={[s.meta, { color: "white" }]}>
              Held for rides • {money(balance.heldPrepayments)}
              {"\n"}Pending top-ups • {money(balance.pendingTopups)}
            </Text>
            <View style={s.row}>
              <View style={{ flex: 1 }}>
                <Button
                  title="Top up"
                  tone="light"
                  onPress={() => setMode("topup")}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  title="Withdraw"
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
          {!data.transactions.length && (
            <Text style={s.meta}>No transactions yet.</Text>
          )}
          {data.transactions.map((item) => (
            <Card key={item.id}>
              <Text style={s.caption}>
                {item.type} • {item.status}
              </Text>
              <Text style={s.heading}>{money(item.amount)}</Text>
              {!!item.description && (
                <Text style={s.meta}>{item.description}</Text>
              )}
              <Text style={s.meta}>{when(item.createdAt)}</Text>
            </Card>
          ))}
        </>
      )}
    </Page>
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
    <Card>
      <Text style={s.heading}>{topup ? "Top up" : "Withdraw"}</Text>
      {topup &&
        (accounts.length ? (
          <>
            <Choice<string>
              value={provider}
              change={setProvider}
              options={accounts.map((a) => [a.provider, a.provider])}
            />
            <Text style={s.meta}>
              Transfer to {account?.accountName} before submitting.
            </Text>
            <Text selectable style={s.heading}>
              {account?.accountNumber}
            </Text>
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
        label="Amount in MMK • minimum 1,000"
        value={amount}
        keyboardType="number-pad"
        onChangeText={(v) => setAmount(v.replace(/[^0-9]/g, ""))}
      />
      <Button
        title={topup ? "Submit for review" : "Withdraw"}
        disabled={busy || !valid}
        onPress={submit}
      />
      <Button title="Cancel" tone="light" onPress={close} disabled={busy} />
    </Card>
  );
}
