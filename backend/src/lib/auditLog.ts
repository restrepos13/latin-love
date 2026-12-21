import type { Prisma, Role } from "@prisma/client";
import { prisma } from "./prisma";

// Única fuente de verdad de qué acciones existen — un typo acá se nota al
// tipar (autocompletado/error de compilación), a diferencia de un string
// suelto en cada router que podría desviarse silenciosamente entre rutas
// que deberían compartir el mismo valor.
export const AUDIT_ACTIONS = {
  REPORT_RESOLVE: "report.resolve",
  USER_SUSPEND: "user.suspend",
  USER_UNSUSPEND: "user.unsuspend",
  USER_VERIFY_EMAIL: "user.verify_email",
  USER_FORCE_LOGOUT: "user.force_logout",
  USER_DELETE: "user.delete",
  ACCOUNT_CLAIM_ACCEPT: "account_claim.accept",
  ACCOUNT_CLAIM_REJECT: "account_claim.reject",
  SETTING_UPDATE: "setting.update",
  ERROR_STATUS_UPDATE: "error.status_update",
  ERROR_DELETE: "error.delete",
  HANDOFF_RETRY: "handoff.retry",
  SUPPORT_REPLY: "support.reply",
  SUPPORT_STATUS_UPDATE: "support.status_update",
  NPC_CREATE: "npc.create",
  NPC_UPDATE: "npc.update",
  NPC_ACTIVE_TOGGLE: "npc.active_toggle",
  NPC_DELETE: "npc.delete",
  NPC_PHOTO_ADD: "npc.photo_add",
  NPC_PHOTO_DELETE: "npc.photo_delete",
  BANNED_WORD_CREATE: "banned_word.create",
  BANNED_WORD_DELETE: "banned_word.delete",
  EVENT_CREATE: "event.create",
  EVENT_UPDATE: "event.update",
  EVENT_DELETE: "event.delete",
  STAFF_INVITE: "staff.invite",
  STAFF_ROLE_CHANGE: "staff.role_change",
  STAFF_INVITE_REVOKE: "staff.invite_revoke",
  STAFF_REMOVE: "staff.remove",
  TEMPLATE_CREATE: "template.create",
  TEMPLATE_UPDATE: "template.update",
  TEMPLATE_DELETE: "template.delete",
  CAMPAIGN_CREATE: "campaign.create",
  CAMPAIGN_START: "campaign.start",
  CAMPAIGN_CANCEL: "campaign.cancel",
  CONVERSATION_VIEW: "conversation.view",
  MESSAGE_DELETE: "message.delete",
  LEGAL_DOCUMENT_UPDATE: "legal_document.update",
  NPC_MATCH_EXPEDITE: "npc_match.expedite",
  STAFF_2FA_ENABLE: "staff_2fa.enable",
  STAFF_2FA_DISABLE: "staff_2fa.disable",
  STAFF_2FA_RESET: "staff_2fa.reset",
} as const;

export type AuditAction = (typeof AUDIT_ACTIONS)[keyof typeof AUDIT_ACTIONS];

export interface RecordAuditLogInput {
  actorId: string;
  actorRole: Role;
  // Evita una consulta extra cuando el propio handler ya trae el email del
  // actor en scope (varias rutas de admin.router.ts ya lo resuelven para su
  // propia lógica) — si no se pasa, se busca acá.
  actorEmail?: string;
  action: AuditAction;
  targetType?: string;
  targetId?: string;
  targetLabel?: string;
  metadata?: Record<string, unknown>;
}

// Nunca debe romper la acción real que la dispara (mismo criterio que
// createNotification en notifications.service.ts) — un fallo acá se loguea
// en la consola del proceso, pero jamás debe convertirse en un 500 para un
// admin que ya completó de verdad la suspensión/edición/borrado real.
export async function recordAuditLog(input: RecordAuditLogInput): Promise<void> {
  try {
    const actorEmail =
      input.actorEmail ??
      (await prisma.user.findUnique({ where: { id: input.actorId }, select: { email: true } }))?.email ??
      "desconocido";

    await prisma.adminAuditLog.create({
      data: {
        actorId: input.actorId,
        actorEmail,
        actorRole: input.actorRole,
        action: input.action,
        targetType: input.targetType,
        targetId: input.targetId,
        targetLabel: input.targetLabel,
        metadata: input.metadata as Prisma.InputJsonValue | undefined,
      },
    });
  } catch (err) {
    console.error("recordAuditLog failed", err);
  }
}
