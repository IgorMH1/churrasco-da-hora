"use client";

import { type FormEvent, useState } from "react";
import { EventRecord, EventStatus } from "../../models/event.model";
import { StaffMember } from "../../models/staff.model";
import {
  buildPersistedSupportTeam,
  extractAssignedStaff,
  toggleRosterMember,
} from "../../utils/eventRoster";
import { isStaffMemberInList } from "../../utils/stringFormatters";

export interface EventScaleEditModalProps {
  isOpen: boolean;
  eventRecord: EventRecord | null;
  activeStaffList: StaffMember[];
  onClose: () => void;
  onSaveEvent: (updatedEvent: EventRecord) => Promise<void>;
}

interface EventScaleEditModalFormProps {
  eventRecord: EventRecord;
  activeStaffList: StaffMember[];
  onClose: () => void;
  onSaveEvent: (updatedEvent: EventRecord) => Promise<void>;
}

function logScaleEditError(eventId: string, error: unknown): void {
  console.error(
    JSON.stringify({
      level: "error",
      scope: "EventScaleEditModal",
      operation: "handleSubmit",
      eventId,
      error: error instanceof Error ? error.message : String(error),
      timestamp: new Date().toISOString(),
    }),
  );
}

function EventScaleEditModalForm({
  eventRecord,
  activeStaffList,
  onClose,
  onSaveEvent,
}: EventScaleEditModalFormProps) {
  const [title, setTitle] = useState(eventRecord.title);
  const [eventType, setEventType] = useState(eventRecord.eventType);
  const [honoreeName, setHonoreeName] = useState(eventRecord.honoreeName);
  const [clientName, setClientName] = useState(eventRecord.clientName);
  const [clientEmail, setClientEmail] = useState(eventRecord.clientEmail ?? "");
  const [eventDate, setEventDate] = useState(eventRecord.eventDate);
  const [startTime, setStartTime] = useState(eventRecord.startTime);
  const [endTime, setEndTime] = useState(eventRecord.endTime);
  const [status, setStatus] = useState<EventStatus>(eventRecord.status);
  const [supportTeam, setSupportTeam] = useState<string[]>(() =>
    extractAssignedStaff(eventRecord.supportTeam),
  );
  const [isSaving, setIsSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleToggleStaffAssignment = (memberName: string) => {
    setSupportTeam((previous) => toggleRosterMember(previous, memberName));
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    setIsSaving(true);
    setSubmitError(null);

    try {
      await onSaveEvent({
        ...eventRecord,
        title: title.trim(),
        eventType: eventType.trim(),
        honoreeName: honoreeName.trim(),
        clientName: clientName.trim(),
        clientEmail: clientEmail.trim() || undefined,
        eventDate,
        startTime,
        endTime,
        status,
        supportTeam: buildPersistedSupportTeam(supportTeam),
      });
      onClose();
    } catch (error) {
      logScaleEditError(eventRecord.id, error);
      setSubmitError(
        "Não foi possível salvar as alterações do evento. Tente novamente.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="edit-scale-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-[#111726] border border-slate-800 rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="text-[11px] font-black uppercase tracking-wider text-amber-400">
              Edição Completa & Escala Operacional
            </span>
            <h2
              id="edit-scale-modal-title"
              className="text-lg font-black text-white"
            >
              Editar Evento #{eventRecord.id}
            </h2>
          </div>
          <button
            type="button"
            aria-label="Fechar modal de edição"
            onClick={onClose}
            className="min-h-[44px] px-3 py-1.5 rounded-xl bg-slate-900 hover:bg-slate-800 text-slate-300 text-xs font-bold border border-slate-700"
          >
            ✕
          </button>
        </div>

        {submitError && (
          <div
            role="alert"
            className="p-3 rounded-xl bg-rose-500/10 border border-rose-500/40 text-xs font-semibold text-rose-200"
          >
            {submitError}
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Título do Evento
            </label>
            <input
              type="text"
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Tipo / Categoria
            </label>
            <input
              type="text"
              required
              value={eventType}
              onChange={(event) => setEventType(event.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Quantidade de Pessoas
            </label>
            <input
              type="text"
              required
              value={honoreeName}
              onChange={(event) => setHonoreeName(event.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Status do Evento
            </label>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value as EventStatus)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
            >
              <option value="CONFIRMADO">CONFIRMADO</option>
              <option value="PENDENTE">PENDENTE</option>
              <option value="CANCELADO">CANCELADO</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Cliente Responsável
            </label>
            <input
              type="text"
              required
              value={clientName}
              onChange={(event) => setClientName(event.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              E-mail do Cliente
            </label>
            <input
              type="email"
              value={clientEmail}
              onChange={(event) => setClientEmail(event.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Data
            </label>
            <input
              type="date"
              required
              value={eventDate}
              onChange={(event) => setEventDate(event.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Início
              </label>
              <input
                type="time"
                required
                value={startTime}
                onChange={(event) => setStartTime(event.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-300 mb-1">
                Término
              </label>
              <input
                type="time"
                required
                value={endTime}
                onChange={(event) => setEndTime(event.target.value)}
                className="w-full min-h-[44px] px-3 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
              />
            </div>
          </div>
        </div>

        {/* Presence confirmation is read-only here because only each assigned staff member can confirm attendance */}
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-bold text-slate-300">
              Profissionais Escalados ({supportTeam.length})
            </span>
            <span className="text-[11px] text-slate-400">
              A confirmação de presença é exclusiva da sessão de cada colaborador
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-44 overflow-y-auto p-2.5 rounded-xl bg-slate-900/90 border border-slate-800">
            {activeStaffList.map((member) => {
              const isAssigned = supportTeam.includes(member.name);
              const hasConfirmedPresence = isStaffMemberInList(
                member.name,
                eventRecord.confirmedStaff,
              );

              return (
                <div
                  key={member.id}
                  className={`p-2.5 rounded-xl border flex items-center justify-between gap-2 ${
                    isAssigned
                      ? "bg-amber-500/10 border-amber-500/40"
                      : "bg-slate-950/80 border-slate-800"
                  }`}
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">
                      {member.name}
                    </p>
                    <p className="text-[10px] text-slate-400 truncate">
                      {member.specialty} ·{" "}
                      {hasConfirmedPresence ? (
                        <span className="text-emerald-300 font-bold">
                          ✓ Presença confirmada
                        </span>
                      ) : (
                        <span className="text-amber-300">
                          ⏳ Aguardando colaborador
                        </span>
                      )}
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleStaffAssignment(member.name)}
                    className={`min-h-[38px] px-3 py-1 rounded-lg text-[11px] font-black shrink-0 ${
                      isAssigned
                        ? "bg-amber-500 text-slate-950"
                        : "bg-slate-800 text-slate-200 hover:bg-slate-700"
                    }`}
                  >
                    {isAssigned ? "Escalado" : "Escalar"}
                  </button>
                </div>
              );
            })}
          </div>
        </div>

        <div className="flex items-center justify-end gap-3 pt-2 border-t border-slate-800">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[44px] px-4 py-2 rounded-xl bg-slate-900 text-slate-300 text-xs font-bold border border-slate-700"
          >
            Cancelar
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs"
          >
            {isSaving ? "Salvando..." : "Salvar alterações do evento"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function EventScaleEditModal({
  isOpen,
  eventRecord,
  activeStaffList,
  onClose,
  onSaveEvent,
}: EventScaleEditModalProps) {
  if (!isOpen || !eventRecord) {
    return null;
  }

  return (
    <EventScaleEditModalForm
      key={eventRecord.id}
      eventRecord={eventRecord}
      activeStaffList={activeStaffList}
      onClose={onClose}
      onSaveEvent={onSaveEvent}
    />
  );
}