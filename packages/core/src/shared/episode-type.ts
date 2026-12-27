/** AniDB's episode types and the codes its API uses for them. Each type has its own numbering. */
export const EPISODE_TYPE_CODES = {
  regular: 1,
  special: 2,
  credit: 3,
  trailer: 4,
  parody: 5,
  other: 6,
} as const;

export type EpisodeType = keyof typeof EPISODE_TYPE_CODES;
export type EpisodeTypeCode = (typeof EPISODE_TYPE_CODES)[EpisodeType];
