import { query, queryOne } from '../config/db';
import { ConflictError, NotFoundError } from '../utils/errors';
import { auditService } from './audit.service';

interface DeleteOptions {
  table: string;
  entityType: string;
  /** Shown in messages, e.g. "Operator" */
  label: string;
  nameColumn: string;
  /** Tables that must not reference the record: [table, column, label] */
  links: Array<[string, string, string]>;
}

/** Deletes a record only when nothing else refers to it, so history is never lost. */
export async function deleteRecord(id: string, actorId: string, options: DeleteOptions) {
  const { table, entityType, label, nameColumn, links } = options;
  const existing = await queryOne<{ name: string }>(`SELECT ${nameColumn} AS name FROM ${table} WHERE id = $1`, [id]);
  if (!existing) throw new NotFoundError(`${label} not found`);

  const counts = await Promise.all(
    links.map(([linkTable, column]) =>
      queryOne<{ count: number }>(`SELECT COUNT(*)::int AS count FROM ${linkTable} WHERE ${column} = $1`, [id]),
    ),
  );
  const linked = links.flatMap(([, , linkLabel], i) => (counts[i]?.count ? [`${counts[i]!.count} ${linkLabel}`] : []));
  if (linked.length) {
    throw new ConflictError(`Cannot delete "${existing.name}" because it has linked records: ${linked.join(', ')}.`);
  }

  await query(`DELETE FROM ${table} WHERE id = $1`, [id]);
  await auditService.log({
    userId: actorId, action: `DELETE_${entityType}`, entityType, entityId: id, oldValues: { name: existing.name },
  });
  return { deleted: true, id };
}
