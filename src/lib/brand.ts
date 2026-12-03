import { PHOTOS } from './finance/photos';
import type { CreditedPhoto } from './photos';

/** A store the iOS or Android app is in: its listing's address. */
export interface StoreListing {
  store: 'app-store' | 'google-play';
  url: string;
}

/** A real screenshot of the app for the landing page: a file in public/landing/ (from `npm run screens`), and what it shows. */
export interface LandingScreen {
  file: string;
  title: string;
  line: string;
}

/**
 * The app's identity and switches, in one place. `fohm-scaffold new`
 * writes these values when it creates the app; change them here afterwards.
 */
export const APP = {
  name: 'Clearing',
  tagline: 'Every pot, and every year ahead, on one page.',
  /** What the app calls the people who use it, and the person who runs it. */
  memberWord: 'member',
  ownerWord: 'coach',
  /** Who runs it, for the privacy policy and terms: the person, or the business's legal name. */
  operator: 'Clearing',
  /**
   * The business's registration, shown beside the operator on the privacy
   * policy and terms: its number and its registered office address, as
   * 'ABN 51 824 753 556, at 1 George Street, Sydney NSW 2000', or 'company
   * number 01234567, registered in England and Wales, at 1 High Street,
   * Bristol BS1 1AA' (a UK company's website must show all three). Blank until
   * it's registered.
   */
  registration: '',
  supportEmail: 'support@example.com',
  /**
   * The photo the landing page leads with: the goal members train for, or the
   * people, never a stock photo of something else. Its licence and credit as
   * `src/lib/photos.ts` asks (the owner's own with `permission`); shown under
   * it and on /credits. Until there is one, the slot shows a clean stand-in.
   */
  heroPhoto: PHOTOS.clearing as CreditedPhoto | undefined,
  /**
   * One or two sentences under the tagline, and the page's description for
   * search and shared links (140 to 160 characters reads best): what the app
   * does, for whom, in plain words.
   */
  description: 'Your ISAs and pensions in one place, feeding a lifetime plan you control: cashflow to 100, what-ifs, drawdown and exact UK tax. Built for DIY investors.',
  /**
   * The stores the iOS and Android apps are in, once they are: the landing
   * page then leads with a pill to each, and the web app is a quiet link
   * under them. Empty until the first store approves the app.
   */
  stores: [] as StoreListing[],
  /** How it works, in three steps, on the landing page. */
  steps: [
    { title: 'Gather your pots', body: 'Your ISAs, SIPPs and workplace pensions in one list, with what each has grown and what each costs.' },
    { title: 'Build your lifetime plan', body: 'Your family, incomes, spending and goals, year by year to 100, with the tax worked out the UK way.' },
    { title: 'Test the what-ifs', body: 'Retire at 57, a crash, a career break: each a plan of its own, side by side with your base plan.' },
  ],
  /**
   * Real screenshots for the landing page's Inside the app and the hero's
   * phone: the app's own key screens with its real content in them (`npm run
   * screens`, then copy the ones to show into public/landing/ and list them
   * here, each with what it shows). Until there are some, neither is drawn:
   * the page never shows a stand-in for the app.
   */
  screens: [] as LandingScreen[],
  /** The landing page's three reasons to sign up. */
  features: [
    { title: 'Planning at an adviser’s depth', body: 'Lifetime cashflow, stress tests, drawdown order and tax, the way a planner models it.' },
    { title: 'The decisions stay yours', body: 'No adviser in the middle and no 1% a year. You change the plan, and it answers.' },
    { title: 'A real planner when you want one', body: 'Ask your coach, a UK financial planner, or book flat-fee advice for a single session.' },
  ],
  /**
   * What kind of product this is:
   *  - 'coaching': a structured progression (the default): a level assessment,
   *    a path of skills, check-ins, clips for the coach, a library
   *  - 'app': a plain members-and-owner app (write things, get replies)
   *  - 'game': the example game, with scores
   */
  kind: 'coaching' as 'coaching' | 'app' | 'game',
  /**
   * Whether a real person coaches members: answers their questions and
   * clips, leaves notes on their path. false for programs with nobody behind
   * them: no "Ask your coach", no coach role at sign-up, no coach shown or
   * offered, and the app speaks as itself (`ownerWord` is then 'team'). Never
   * invent a coach or a person the members would think is real.
   */
  coach: true,
  /**
   * Route planning (docs/ROUTES.md): members plan routes on a map, snapped to
   * real roads and paths, and save them; the owner sees each one. Off until
   * it's switched on here and MAPBOX_TOKEN is set in Vercel. Natural for an
   * app about places people go: a hill, a ski tour, a ride.
   */
  routes: false,
  /**
   * Google sign-in in the iOS and Android apps (docs/SIGN-IN.md): the OAuth
   * clients' IDs from Google Cloud (the app-launch skill's reference/google.md),
   * public by design. The web client's ID serves the web and Android, the iOS
   * client's the iPhone app, whose URL scheme app.config.js writes from it.
   * Empty until they exist: the apps then offer no Google button (the web's
   * redirect needs only Supabase's Google provider).
   */
  google: { webClientId: '390357511145-n7vp6agtb7a37iomcvcdnq8tkrdba23j.apps.googleusercontent.com', iosClientId: '390357511145-ju7pgqu7t2b66nb5no9btjdbf1essvlu.apps.googleusercontent.com' },
};

export const isGame = () => APP.kind === 'game';
export const isCoaching = () => APP.kind === 'coaching';
/** A real person coaches members (`APP.coach`). */
export const hasCoach = () => APP.coach;
/** Route planning is part of this app (`APP.routes`); it shows only once maps are on too (`integrations.maps`). */
export const hasRoutes = () => APP.routes;

/** What writing to the people who run it is called here: asking the coach, feedback on a game, or plain writing. */
export const writeTitle = () => (isGame() ? 'Send feedback' : !hasCoach() ? `Write to the ${APP.ownerWord}` : isCoaching() ? `Ask your ${APP.ownerWord}` : 'Write something');
