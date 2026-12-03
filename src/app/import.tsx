import * as ImagePicker from 'expo-image-picker';
import { Redirect, router } from 'expo-router';
import { useMemo, useState } from 'react';
import { Text, View } from 'react-native';

import { BankMark } from '@/components/bank-mark';
import { PageLoader } from '@/components/logo-loader';
import { Button, Card, Display, ErrorText, Field, Note, Row, Rows, Screen, Section, Small } from '@/components/ui';
import { track } from '@/lib/analytics';
import { isWeb } from '@/lib/config';
import { holdingsFromLines, importLine, kindsOf, parseHoldings, withHoldings, type HoldingKind, type Parsed } from '@/lib/finance/accounts';
import { bankOf } from '@/lib/finance/banks';
import { money } from '@/lib/finance/plan';
import { kindLabel } from '@/lib/finance/providers';
import { useStore } from '@/lib/store';
import { S, T } from '@/lib/theme';
import { usePlans } from '@/lib/usePlan';

const KIND_WORDS: Partial<Record<HoldingKind, string>> = { home: 'Your home', mortgage: 'Mortgage', debt: 'Card or loan' };
const kindWord = (k: HoldingKind) => KIND_WORDS[k] ?? kindLabel(k);
const icon = (k: HoldingKind) => (k === 'cash' ? 'credit-card' : k === 'home' || k === 'mortgage' ? 'home' : k === 'debt' ? 'minus-circle' : 'briefcase');

const EXAMPLE = 'Name, Type, Balance\nAJ Bell SIPP, Pension, 84200\nVanguard ISA, ISA, 45019\nCurrent account, Cash, 1347.06\nMortgage, Mortgage, 250000';
const READABLE = ['application/pdf', 'image/png', 'image/jpeg', 'image/webp', 'image/gif'];
/** About 3 MB a file: the server takes about 4 MB in all. */
const MAX_FILE = 3_000_000;

type Source = 'file' | 'paste' | 'read';
type FileToRead = { mediaType: string; data: string };

const asBase64 = (f: File) =>
  new Promise<string>((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1] ?? '');
    r.onerror = () => reject(new Error('That file couldn’t be opened.'));
    r.readAsDataURL(f);
  });

/**
 * Add your accounts: from what a member already has, when their bank can't
 * be connected (docs/CONNECTIONS.md). A statement or a screenshot of any
 * banking, pension or investing app, read by AI; a CSV exported from another
 * app or a spreadsheet; or rows or text pasted in. Every way ends on the same
 * list, checked before anything is added, and adding the same accounts again
 * updates them. Nothing typed or read reaches analytics: only how many, which
 * kinds and which way.
 */
export default function Import() {
  const { ready, me, savePlan, readStatements, integrations } = useStore();
  const { base } = usePlans();
  const [text, setText] = useState('');
  const [fromFile, setFromFile] = useState(false);
  const [read, setRead] = useState<Parsed | null>(null);
  const [reading, setReading] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const parsed = useMemo(() => read ?? parseHoldings(text), [read, text]);
  if (!ready) return <PageLoader />;
  if (!me) return <Redirect href="/" />;
  if (!base) return <Redirect href="/home" />;
  const canRead = integrations.ai;

  const readThese = async (files: FileToRead[], words = '') => {
    setReading(true);
    setError(null);
    try {
      const found = holdingsFromLines(await readStatements({ files, text: words }));
      if (!found.holdings.length) setError('No accounts with a balance found in that. Try a clearer screenshot, or the page that lists your balances.');
      setRead(found);
    } catch (e: any) {
      setError(e?.message ?? 'That couldn’t be read. Try again.');
    }
    setReading(false);
  };

  const pickOnWeb = () => {
    const input = document.createElement('input');
    input.type = 'file';
    input.multiple = true;
    input.accept = `.csv,.tsv,.txt,text/csv,text/plain${canRead ? `,${READABLE.join(',')}` : ''}`;
    input.onchange = async () => {
      const all = [...(input.files ?? [])];
      if (!all.length) return;
      setError(null);
      setRead(null);
      if (all.some((f) => f.size > MAX_FILE)) return setError('One of those is too big. Try a single page, or a screenshot of just the balances.');
      const sheets = all.filter((f) => !READABLE.includes(f.type));
      const docs = all.filter((f) => READABLE.includes(f.type));
      if (sheets.length) {
        setFromFile(true);
        setText((await Promise.all(sheets.map((f) => f.text()))).join('\n'));
      }
      if (docs.length) await readThese(await Promise.all(docs.map(async (f) => ({ mediaType: f.type, data: await asBase64(f) }))));
    };
    input.click();
  };

  const pickScreenshots = async () => {
    const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ['images'], allowsMultipleSelection: true, selectionLimit: 4, quality: 0.7, base64: true });
    if (r.canceled) return;
    const files = r.assets.flatMap((a) => (a.base64 ? [{ mediaType: a.mimeType && READABLE.includes(a.mimeType) ? a.mimeType : 'image/jpeg', data: a.base64 }] : []));
    if (files.reduce((s, f) => s + f.data.length, 0) > MAX_FILE * 1.33) return setError('Those screenshots are too big together. Try one at a time, cropped to the balances.');
    setRead(null);
    await readThese(files);
  };

  const source: Source = read ? 'read' : fromFile ? 'file' : 'paste';
  const add = async () => {
    setBusy(true);
    setError(null);
    try {
      const line = importLine(base.data, parsed.holdings);
      await savePlan({ id: base.id, name: base.name, kind: 'base', data: withHoldings(base.data, parsed.holdings, 'manual') });
      track('accounts_imported', { count: parsed.holdings.length, kinds: kindsOf(parsed.holdings), source });
      router.replace(`/wealth?imported=${encodeURIComponent(line)}` as any);
    } catch (e: any) {
      setError(e?.message ?? 'That didn’t save. Try again.');
      setBusy(false);
    }
  };

  const n = parsed.holdings.length;
  const pastedButUnread = !read && !!text.trim() && !n;
  return (
    <Screen>
      <Display>Add your accounts</Display>
      <Text style={T.body}>
        {canRead
          ? 'For any account your bank can’t connect: a statement or a screenshot of the app it’s in, a file exported from another app, or the balances pasted in. You check the list before anything is added.'
          : 'From another app or a spreadsheet: export your accounts with a name, a type and a balance each, and bring them in at once. Adding the same list again updates them.'}
      </Text>

      <View style={{ gap: S.sm }}>
        {isWeb ? (
          <Button icon="upload" label={canRead ? 'Upload a file' : 'Choose a CSV file'} busy={reading} onPress={pickOnWeb} />
        ) : canRead ? (
          <Button icon="image" label="Choose screenshots" busy={reading} onPress={pickScreenshots} />
        ) : null}
        {canRead ? <Small>{isWeb ? 'A statement (PDF), a screenshot of the app, or a CSV. PDFs and pictures are read by AI, then thrown away: only the accounts you add are kept.' : 'Screenshots of a banking, pension or investing app. Read by AI, then thrown away: only the accounts you add are kept.'}</Small> : null}
      </View>

      <Field
        label={isWeb || canRead ? 'Or paste the balances' : 'Paste the rows'}
        value={text}
        onChangeText={(v) => {
          setText(v);
          setRead(null);
          setFromFile(false);
        }}
        multiline
        placeholder={EXAMPLE}
        autoCapitalize="none"
        autoCorrect={false}
      />
      {pastedButUnread && canRead ? <Button icon="file-text" kind="secondary" label="Read it for me" busy={reading} onPress={() => readThese([], text)} /> : null}
      <ErrorText text={error} />

      {n ? (
        <Section title={`${n} ${n === 1 ? 'account' : 'accounts'} found`} line="Check what each one is before you add them.">
          <Rows>
            {parsed.holdings.map((h) => {
              const bank = bankOf(h.provider, h.label);
              return <Row key={h.ref} icon={icon(h.kind)} thumb={bank ? <BankMark bank={bank} size={32} /> : undefined} title={h.label} line={`${kindWord(h.kind)}, ${money(h.balance)}${h.kind === 'debt' || h.kind === 'mortgage' ? ' owed' : ''}`} chevron={false} />;
            })}
          </Rows>
          {parsed.guessed.length ? (
            <Note icon="help-circle">{`Couldn’t tell what ${parsed.guessed.length === 1 ? `“${parsed.guessed[0]}” is` : `${parsed.guessed.length} of these are`}, so ${parsed.guessed.length === 1 ? 'it’s' : 'they’re'} added as cash. Change any on its page after.`}</Note>
          ) : null}
          <Button label={`Add ${n === 1 ? 'it' : `all ${n}`}`} busy={busy} onPress={add} />
        </Section>
      ) : pastedButUnread && !canRead ? (
        <Card>
          <Small>No accounts with a balance found yet. Each row needs a name and an amount, like “Vanguard ISA, 45019”.</Small>
        </Card>
      ) : null}
      {parsed.skipped && n ? <Small>{`${parsed.skipped} ${parsed.skipped === 1 ? 'row' : 'rows'} left out: a heading, an empty line or an account at nothing.`}</Small> : null}
      <View style={{ height: S.lg }} />
    </Screen>
  );
}
