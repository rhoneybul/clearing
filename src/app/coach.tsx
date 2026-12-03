import { Redirect, router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { PhotoCard } from '@/components/board';
import { PageLoader } from '@/components/logo-loader';
import { Body, Button, Card, Display, ErrorText, Field, Heading, Note, Row, Rows, Screen, Section, Small } from '@/components/ui';
import { track } from '@/lib/analytics';
import { APP } from '@/lib/brand';
import { PHOTOS } from '@/lib/finance/photos';
import { pathFor } from '@/lib/progression';
import { useStore } from '@/lib/store';
import { S } from '@/lib/theme';

export const BOOKING_TITLE = 'Book a flat-fee advice session';

/**
 * Coach: a question to the member's coach (a UK financial planner, a real
 * person who replies from the dashboard), a flat-fee advice session asked
 * for, the replies, and the method's path. Every message is an entry, so the
 * coach sees it in Activity and Needs you.
 */
export default function Coach() {
  const { ready, me, db, saveEntry } = useStore();
  const [question, setQuestion] = useState('');
  const [busy, setBusy] = useState<'ask' | 'book' | null>(null);
  const [error, setError] = useState<string | null>(null);
  if (!ready) return <PageLoader />;
  if (!me) return <Redirect href="/" />;
  const mine = db.entries.filter((e) => e.memberId === me.id).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const booked = mine.some((e) => e.title === BOOKING_TITLE && !e.reply);
  const done = new Set(db.progress.filter((p) => p.memberId === me.id).map((p) => p.skillId));
  const path = pathFor(me.level, done);

  return (
    <Screen>
      <Display>{`Your ${APP.ownerWord}`}</Display>
      <PhotoCard uri={PHOTOS.family.url} credit={PHOTOS.family} ratio={16 / 9} title="A planner when you want one" line="Ask a question any time. Book a session when you want advice on a decision." icon="message-circle" />

      <Card style={{ gap: S.md }}>
        <Heading>Ask a question</Heading>
        <Field label="Your question" value={question} onChangeText={setQuestion} multiline placeholder="Should I move my old Scottish Widows pension?" />
        <ErrorText text={error} />
        <Button
          label="Send"
          busy={busy === 'ask'}
          disabled={!question.trim()}
          onPress={async () => {
            setBusy('ask');
            setError(null);
            try {
              await saveEntry({ title: question.trim().slice(0, 120), body: question.trim().length > 120 ? question.trim() : '' });
              setQuestion('');
            } catch {
              setError('That didn’t send. Try again.');
            }
            setBusy(null);
          }}
        />
        <Small>{`Your ${APP.ownerWord} sees your plan when they reply. Answers are guidance; advice on a decision is a booked session.`}</Small>
      </Card>

      <Card style={{ gap: S.md }}>
        <Heading>Flat-fee advice</Heading>
        <Body>One session on one decision, such as consolidating pensions or when to retire, for a fee agreed up front. No percentage of your money, ever.</Body>
        {booked ? (
          <Note icon="check">{`Asked for. Your ${APP.ownerWord} will reply here with times and the fee.`}</Note>
        ) : (
          <Button
            kind="secondary"
            icon="calendar"
            label="Ask to book a session"
            busy={busy === 'book'}
            onPress={async () => {
              setBusy('book');
              await saveEntry({ title: BOOKING_TITLE, body: 'I’d like to book a flat-fee session.' });
              track('advice_booking_requested', {});
              setBusy(null);
            }}
          />
        )}
      </Card>

      <Section title="Your messages" line={mine.length ? undefined : 'Your questions show here, with the replies.'}>
        {mine.map((e) => (
          <Card key={e.id} style={{ gap: S.sm }}>
            <Heading>{e.title}</Heading>
            {e.body && e.body !== e.title ? <Body>{e.body}</Body> : null}
            {e.reply ? <Note icon="message-circle" title="Reply">{e.reply}</Note> : <Small>No reply yet.</Small>}
          </Card>
        ))}
      </Section>

      <Section title="Your path" line={path.current ? `${path.finished} of ${path.total} steps, now on “${path.current.title}”.` : 'Every step done.'}>
        <Rows>
          <Row icon="trending-up" title="The steps a planner would take" line={path.next[0] ? `Next: ${path.next[0].title}` : 'All done'} onPress={() => router.push('/path')} />
          <Row icon="book-open" title="Notes" line="How Clearing works, and what it isn’t" onPress={() => router.push('/library')} />
        </Rows>
      </Section>
      <View style={{ height: S.md }} />
    </Screen>
  );
}
