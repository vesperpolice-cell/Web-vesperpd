import { Elysia, t } from 'elysia';
import {
  getLatestWeekTop10,
  getOfficers,
  getWeekData,
  getWeekNames,
} from '@/server/services/sheets';
import { getOfficerSummary } from '@/server/services/officerSummary';
import { freshRequested, publicReadHeaders } from '@/server/httpCache';

/* `fresh` is here so a page that has just written — or a reader who just
   pressed the refresh button — can ask for a bypass; it is declared on every
   query object below because Elysia drops params a schema does not name.

   It is read once per request and then handed to the service as well as to the
   headers: the headers only govern the edge, and the sheet is three caches
   deeper than that. See httpCache.ts and services/cache.ts. */
const freshQuery = t.Optional(t.String());

/* Roster + weekly case data.
 *
 * All five are the same read for every visitor, which is what makes them worth
 * caching at the CDN — see httpCache.ts. The data itself is still cached in
 * memory and in the shared Data Cache behind them. */
export const rosterRoutes = new Elysia({ name: 'roster' })
  .get(
    '/officers',
    ({ query, set, request }) => {
      const fresh = freshRequested(query.fresh, request);
      Object.assign(set.headers, publicReadHeaders(fresh));
      return getOfficers(fresh);
    },
    { query: t.Object({ fresh: freshQuery }) }
  )

  .get(
    '/weeks',
    ({ query, set, request }) => {
      const fresh = freshRequested(query.fresh, request);
      Object.assign(set.headers, publicReadHeaders(fresh));
      return getWeekNames(fresh);
    },
    { query: t.Object({ fresh: freshQuery }) }
  )

  .get(
    '/week-data',
    ({ query, set, request }) => {
      const fresh = freshRequested(query.fresh, request);
      Object.assign(set.headers, publicReadHeaders(fresh));
      return getWeekData(query.name, fresh);
    },
    {
      query: t.Object({ name: t.String({ minLength: 1 }), fresh: freshQuery }),
    }
  )

  .get(
    '/week-top10',
    ({ query, set, request }) => {
      const fresh = freshRequested(query.fresh, request);
      Object.assign(set.headers, publicReadHeaders(fresh));
      return getLatestWeekTop10(fresh);
    },
    { query: t.Object({ fresh: freshQuery }) }
  )

  /* Everything the profile page draws for one officer: every week's state, the
     totals across them, and the row for each week it opens. One request instead
     of one per week — see services/officerSummary.ts. */
  .get(
    '/officer-summary',
    ({ query, set, request }) => {
      const fresh = freshRequested(query.fresh, request);
      Object.assign(set.headers, publicReadHeaders(fresh));
      return getOfficerSummary(query.name, fresh);
    },
    { query: t.Object({ name: t.String({ minLength: 1 }), fresh: freshQuery }) }
  );
