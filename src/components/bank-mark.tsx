import { Image, View } from 'react-native';

import { bankName, type BankId } from '@/lib/finance/banks';
import { C } from '@/lib/theme';

/** Each bank's own mark (scripts/bank-logos.mjs), bundled so no bank or logo service hears that someone opened Wealth. */
const MARKS: Record<BankId, number> = {
  barclays: require('../../assets/banks/barclays.png'),
  hsbc: require('../../assets/banks/hsbc.png'),
  lloyds: require('../../assets/banks/lloyds.png'),
  natwest: require('../../assets/banks/natwest.png'),
  nationwide: require('../../assets/banks/nationwide.png'),
  santander: require('../../assets/banks/santander.png'),
  halifax: require('../../assets/banks/halifax.png'),
  monzo: require('../../assets/banks/monzo.png'),
  starling: require('../../assets/banks/starling.png'),
  revolut: require('../../assets/banks/revolut.png'),
  'first-direct': require('../../assets/banks/first-direct.png'),
  tsb: require('../../assets/banks/tsb.png'),
  rbs: require('../../assets/banks/rbs.png'),
  bos: require('../../assets/banks/bos.png'),
  chase: require('../../assets/banks/chase.png'),
  amex: require('../../assets/banks/amex.png'),
  wise: require('../../assets/banks/wise.png'),
  n26: require('../../assets/banks/n26.png'),
  tesco: require('../../assets/banks/tesco.png'),
  mbna: require('../../assets/banks/mbna.png'),
  danske: require('../../assets/banks/danske.png'),
  ulster: require('../../assets/banks/ulster.png'),
  aib: require('../../assets/banks/aib.png'),
  boi: require('../../assets/banks/boi.png'),
};

/** A bank's mark as a small app-icon tile, where a row would have its icon. */
export function BankMark({ bank, size = 40 }: { bank: BankId; size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: Math.round(size * 0.24), overflow: 'hidden', backgroundColor: '#FFFFFF', borderWidth: 1, borderColor: C.line }} accessibilityRole="image" accessibilityLabel={bankName(bank)}>
      <Image source={MARKS[bank]} style={{ width: '100%', height: '100%' }} resizeMode="contain" />
    </View>
  );
}
