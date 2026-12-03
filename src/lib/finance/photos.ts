/**
 * Clearing's photos, each under the Unsplash License (unsplash.com/license:
 * free to use, commercial use included, with changes such as crops). It's
 * not one of the open licences `canShow` reads, so each carries it as
 * `permission`, as the licence is the photographer's yes. Every one is listed
 * on /credits (src/lib/credits.ts).
 */
import type { CreditedPhoto } from '../photos';

const UNSPLASH = 'Unsplash License: free to use, commercial use and changes included (unsplash.com/license)';
const photo = (id: string, file: string, slug: string, caption: string, by: string): CreditedPhoto => ({
  url: `https://images.unsplash.com/${file}?auto=format&fit=crop&w=1600&q=75`,
  page: `https://unsplash.com/photos/${slug}`,
  caption,
  credit: `${by} / Unsplash`,
  licence: 'Unsplash License',
  permission: UNSPLASH,
});

export const PHOTOS = {
  /** The owner's photo: a clearing in the trees. Leads the landing page, onboarding's opening and Home's goal card. */
  clearing: photo('-DqCoMN4Ilc', 'photo-1588627262052-34fcd9eb1834', 'green-grass-field-with-trees--DqCoMN4Ilc', 'A grass clearing ringed by trees', 'Mateusz Stępień'),
  /** Retiring: an older couple walking arm in arm. */
  retire: photo('GrSfB6-OPoY', 'photo-1625690987114-86f5af994b49', 'older-couple-walking-down-road-GrSfB6-OPoY', 'An older couple walking arm in arm down a road', 'Hector Reyes'),
  /** The household's plan: a parent and two children at a laptop. */
  family: photo('OaD5um45Cik', 'photo-1640622304233-7335e936f11b', 'a-man-and-two-children-looking-at-a-laptop-OaD5um45Cik', 'A man and two children looking at a laptop', 'Surface'),
  /** Coast FI: a path by the water, the way already set. */
  path: photo('IrltEoc3paw', 'photo-1663060722923-e7babc6f09b7', 'a-person-walking-on-a-path-by-the-water-IrltEoc3paw', 'A person walking on a path by the water', 'Crispin Jones'),
  /** The estate: a house by a river. */
  home: photo('S-u8inGir1w', 'photo-1600696181681-e94e0253f40c', 'white-and-brown-house-beside-river-during-daytime-S-u8inGir1w', 'A white and brown house beside a river', 'Phil Hearing'),
};
