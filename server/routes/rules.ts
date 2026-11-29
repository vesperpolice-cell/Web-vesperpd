import { Elysia, t } from 'elysia';
import { addRule, deleteRule, getCases, getRulesData, updateRule } from '@/server/services/sheets';
import { ApiError } from '@/server/errors';
import { ROSTER_MANAGE, requirePermission } from '@/server/services/permissions';
import { freshRequested } from '@/server/httpCache';
import type { RulesType } from '@/lib/types';
import { logEvent } from '@/server/services/opsLog';

const WRITE_TYPES = ['conduct', 'rules', 'fines'] as const;

function assertWritable(type: string): RulesType {
  if (!WRITE_TYPES.includes(type as RulesType)) {
    throw new ApiError('Invalid type. Must be: conduct, rules, or fines', 400);
  }
  return type as RulesType;
}

/** Payload shared by add/update — only `id` is structurally required. */
const rulePayload = t.Object({
  id: t.Optional(t.String()),
  title: t.Optional(t.String()),
  category: t.Optional(t.String()),
  text: t.Optional(t.String()),
  amount: t.Optional(t.String()),
  time: t.Optional(t.String()),
});

function toRow(body: Record<string, unknown>, id: string): Record<string, string> {
  const pick = (key: string) => (body[key] === undefined ? '' : String(body[key]));
  return {
    id,
    title: pick('title'),
    category: pick('category'),
    text: pick('text'),
    amount: pick('amount'),
    time: pick('time'),
  };
}

export const rulesRoutes = new Elysia({ name: 'rules' })
  .get(
    '/rules-data/:type',
    ({ params, query, request }) => {
      /* No CDN headers here on purpose: these rows are the ones the admin
         console edits, and a shared copy of them would be a copy an edit could
         not reach. `fresh` still skips the memory and Data Cache layers. */
      const fresh = freshRequested(query.fresh, request);
      if (params.type === 'cases') return getCases(fresh);
      if (!WRITE_TYPES.includes(params.type as RulesType)) {
        throw new ApiError('Invalid type. Must be: conduct, rules, fines, or cases', 400);
      }
      return getRulesData(params.type as RulesType, fresh);
    },
    {
      params: t.Object({ type: t.String() }),
      query: t.Object({ fresh: t.Optional(t.String()) }),
    }
  )

  .post(
    '/rules-data/:type',
    async ({ params, body, request }) => {
      const actor = await requirePermission(request, ROSTER_MANAGE);
      const type = assertWritable(params.type);
      if (!body.id) throw new ApiError('Missing required field: id', 400);

      const result = await addRule(type, toRow(body, body.id));
      await logEvent('INFO', 'rules', `เพิ่ม ${type} รหัส ${body.id}`, { actor });
      return { success: true as const, message: 'เพิ่มข้อมูลสำเร็จ', data: result };
    },
    { params: t.Object({ type: t.String() }), body: rulePayload }
  )

  .put(
    '/rules-data/:type/:id',
    async ({ params, body, request }) => {
      const actor = await requirePermission(request, ROSTER_MANAGE);
      const type = assertWritable(params.type);

      const result = await updateRule(type, params.id, toRow(body, params.id));
      await logEvent('INFO', 'rules', `แก้ไข ${type} รหัส ${params.id}`, { actor });
      return { success: true as const, message: 'แก้ไขข้อมูลสำเร็จ', data: result };
    },
    { params: t.Object({ type: t.String(), id: t.String() }), body: rulePayload }
  )

  .delete(
    '/rules-data/:type/:id',
    async ({ params, request }) => {
      const actor = await requirePermission(request, ROSTER_MANAGE);
      const type = assertWritable(params.type);

      const result = await deleteRule(type, params.id);
      await logEvent('INFO', 'rules', `ลบ ${type} รหัส ${params.id}`, { actor });
      return { success: true as const, message: 'ลบข้อมูลสำเร็จ', data: result };
    },
    { params: t.Object({ type: t.String(), id: t.String() }) }
  );
