import { Redirect, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { PageLoader } from '@/components/logo-loader';
import { Button, Card, Display, ErrorText, Field, Note, Row, Rows, Screen, Section, Small } from '@/components/ui';
import { track } from '@/lib/analytics';
import { isWeb } from '@/lib/config';
import { importLine, kindsOf, parseHoldings, withHoldings, type HoldingKind } from '@/lib/finance/accounts';
import { money } from '@/lib/finance/plan';
import { kindLabel } from '@/lib/finance/providers';
import { useStore } from '@/lib/store';
import { S, T } from '@/lib/theme';
import { usePlans } from '@/lib/usePlan';

const KIND_WORDS: Partial<Record<HoldingKind, string>> = {
  home: 'Your home',
  mortgage: 'Mortgage',
  debt: 'Card or loan',
};
const kindWord = (k: HoldingKind) => KIND_WORDS[k] ?? kindLabel(k);

const EXAMPLE = 'Name, Type, Balance\nAJ Bell SIPP, Pension, 84200\nVanguard ISA, ISA, 45019\nCurrent account, Cash, 1347.06\nMortgage, Mortgage, 250000';

/**
 * Import: accounts from any other app or a spreadsheet, at once. A CSV file
 * (on the web) or the rows pasted in, with a name, a type and a balance each;
 * Clearing tells what each is (an ISA, a pension, cash, the mortgage, a card)
 * and shows it before anything's added. A second import of the same file
 * updates the same pots. Nothing typed reaches analytics: only how many, and
 * which kinds.
 */
export default function Import() {
  const { ready, me, savePlan } = useStore();
  const { base } = usePlans();
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const parsed = useMemo(() => parseHoldings(text), [text]);
  if (!ready) return <PageLoader />;
  if (!me) return <Redirect href="/" />;
  if (!base) return <Redirect href="/home" />;

  const pickFile = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.accept = '.csv,.tsv,.txt,text/csv,text/plain';
    input.onchange = async () => {
      const f = input.files?.[0];
      if (!f) return;
      if (f.size > 500_000) return setError('That file is too big for a list of accounts. Export just the balances.');
      setError(null);
      setText(await f.text());
    };
    input.click();
  };

  const add = async () => {
    setBusy(true);
    setError(null);
    try {
      const line = importLine(base.data, parsed.holdings);
      await savePlan({
        id: base.id,
        name: base.name,
        kind: 'base',
        data: withHoldings(base.data, parsed.holdings, 'manual'),
      });
      track('accounts_imported', {
        count: parsed.holdings.length,
        kinds: kindsOf(parsed.holdings),
      });
      router.replace(`/wealth?imported=${encodeURIComponent(line)}` as any);
    } catch (e: any) {
      setError(e?.message ?? 'That didn’t save. Try again.');
      setBusy(false);
    }
  };

  const n = parsed.holdings.length;
  return (
    <Screen>
      <Display>Import accounts</Display>
      <Text style={T.body}>From another app or a spreadsheet: export your accounts with a name, a type and a balance each, and bring them in at once. Importing the same list again updates them.</Text>
      {isWeb ? <Button icon="upload" kind="secondary" label="Choose a CSV file" onPress={pickFile} /> : null}
      <Field label={isWeb ? 'Or paste the rows' : 'Paste the rows'} value={text} onChangeText={setText} multiline placeholder={EXAMPLE} autoCapitalize="none" autoCorrect={false} />
      <ErrorText text={error} />

      {n ? (
        <Section title={`${n} ${n === 1 ? 'account' : 'accounts'} found`} line="Check what each one is before you add them.">
          <Rows>
            {parsed.holdings.map((h) => (
              <Row
                key={h.ref}
                icon={h.kind === 'cash' ? 'credit-card' : h.kind === 'home' || h.kind === 'mortgage' ? 'home' : h.kind === 'debt' ? 'minus-circle' : 'briefcase'}
                title={h.label}
                line={`${kindWord(h.kind)}, ${money(h.balance)}${h.kind === 'debt' || h.kind === 'mortgage' ? ' owed' : ''}`}
                chevron={false}
              />
            ))}
          </Rows>
          {parsed.guessed.length ? (
            <Note icon="help-circle">{`Couldn’t tell what ${parsed.guessed.length === 1 ? `“${parsed.guessed[0]}” is` : `${parsed.guessed.length} of these are`}, so ${parsed.guessed.length === 1 ? 'it’s' : 'they’re'} added as cash. Change any on its page after.`}</Note>
          ) : null}
          <Button label={`Add ${n === 1 ? 'it' : `all ${n}`}`} busy={busy} onPress={add} />
        </Section>
      ) : text.trim() ? (
        <Card>
          <Small>No accounts with a balance found yet. Each row needs a name and an amount, like “Vanguard ISA, 45019”.</Small>
        </Card>
      ) : null}
      {parsed.skipped && n ? <Small>{`${parsed.skipped} ${parsed.skipped === 1 ? 'row' : 'rows'} left out: a heading, an empty line or an account at nothing.`}</Small> : null}
      <View style={{ height: S.lg }} />
    </Screen>
  );
}
