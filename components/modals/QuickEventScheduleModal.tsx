"use client";

import { type FormEvent, useState } from "react";
import { SCHEDULE_RULES } from "../../config/constants";
import { CreateEventDto, EventStatus } from "../../models/event.model";
import { StaffMember } from "../../models/staff.model";
import { UserAccount } from "../../models/user.model";
import { calculateCleanupEndTime } from "../../utils/dateFormatters";
import {
  buildPersistedSupportTeam,
  toggleRosterMember,
} from "../../utils/eventRoster";
import { formatGuestCountLabel } from "../../utils/stringFormatters";

export interface QuickEventScheduleModalProps {
  isOpen: boolean;
  initialDate: string;
  currentAdminName: string;
  clientsList: UserAccount[];
  activeStaffList: StaffMember[];
  onClose: () => void;
  onCreateEvent: (dto: CreateEventDto) => Promise<void>;
}

type QuickEventScheduleModalFormProps = Omit<
  QuickEventScheduleModalProps,
  "isOpen"
>;

const DEFAULT_EVENT_TYPE = "Churrasco Familiar";
const FALLBACK_EVENT_TYPE = "Evento";
const DEFAULT_GUEST_COUNT_LABEL = "40 pessoas";
const DEFAULT_EVENT_DATE = "2026-11-20";

function logQuickScheduleError(error: unknown): void {
  console.error(
    JSON.stringify({
      level: "error",
      scope: "QuickEventScheduleModal",
      operation: "handleSubmit",
      error: error instanceof Error ? error.message : String(error),
      timestamp: new Date().toISOString(),
    }),
  );
}

function QuickEventScheduleModalForm({
  initialDate,
  currentAdminName,
  clientsList,
  activeStaffList,
  onClose,
  onCreateEvent,
}: QuickEventScheduleModalFormProps) {
  const [title, setTitle] = useState("");
  const [eventType, setEventType] = useState(DEFAULT_EVENT_TYPE);
  const [guestCount, setGuestCount] = useState(DEFAULT_GUEST_COUNT_LABEL);
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [eventDate, setEventDate] = useState(initialDate || DEFAULT_EVENT_DATE);
  const [startTime, setStartTime] = useState<string>(
    SCHEDULE_RULES.DEFAULT_START_TIME,
  );
  const [endTime, setEndTime] = useState<string>(
    SCHEDULE_RULES.DEFAULT_END_TIME,
  );
  const [status, setStatus] = useState<EventStatus>("CONFIRMADO");
  const [selectedStaff, setSelectedStaff] = useState<string[]>([]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);

  const handleToggleStaffMember = (staffName: string) => {
    setSelectedStaff((previous) => toggleRosterMember(previous, staffName));
  };

  const handleSelectExistingClient = (selectedClientEmail: string) => {
    setClientEmail(selectedClientEmail);
    const matchedClient = clientsList.find(
      (client) =>
        client.email.toLowerCase() === selectedClientEmail.toLowerCase(),
    );

    if (matchedClient) {
      setClientName(matchedClient.name);
    }
  };

  const handleSubmit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!title.trim() || !clientName.trim()) {
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      await onCreateEvent({
        title: title.trim(),
        eventType: eventType.trim() || FALLBACK_EVENT_TYPE,
        guestCount: formatGuestCountLabel(guestCount),
        clientName: clientName.trim(),
        clientEmail: clientEmail.trim() || undefined,
        responsibleAdmin: currentAdminName,
        eventDate,
        startTime,
        endTime,
        status,
        supportTeam: buildPersistedSupportTeam(selectedStaff),
      });
      onClose();
    } catch (error) {
      logQuickScheduleError(error);
      setSubmitError(
        "Não foi possível confirmar o agendamento. Tente novamente.",
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-schedule-modal-title"
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4"
    >
      <form
        onSubmit={handleSubmit}
        className="bg-[#111726] border border-slate-800 rounded-2xl max-w-2xl w-full p-6 space-y-4 shadow-2xl max-h-[90vh] overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-4">
          <div>
            <span className="text-[11px] font-black uppercase tracking-wider text-amber-400">
              Agendamento Direto na Agenda (GMT-3)
            </span>
            <h2
              id="quick-schedule-modal-title"
              className="text-lg font-black text-white"
            >
              + Novo Agendamento Rápido
            </h2>
          </div>
          <button
            type="button"
            aria-label="Fechar modal de agendamento rápido"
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
              placeholder="Ex.: Aniversário Família Silva"
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Tipo / Descrição Livre
            </label>
            <input
              type="text"
              required
              placeholder="Ex.: Churrasco Corporativo"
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
              placeholder="Ex.: 50 pessoas"
              value={guestCount}
              onChange={(event) => setGuestCount(event.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Status Inicial
            </label>
            <select
              value={status}
              onChange={(event) => setStatus(event.target.value as EventStatus)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
            >
              <option value="CONFIRMADO">
                CONFIRMADO (Dispara E-mail + Agenda)
              </option>
              <option value="PENDENTE">PENDENTE</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Selecionar Cliente Cadastrado (Opcional)
            </label>
            <select
              value={clientEmail}
              onChange={(event) =>
                handleSelectExistingClient(event.target.value)
              }
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
            >
              <option value="">-- Digitar manualmente --</option>
              {clientsList.map((client) => (
                <option key={client.id} value={client.email}>
                  {client.name} ({client.email})
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Nome do Cliente Responsável
            </label>
            <input
              type="text"
              required
              value={clientName}
              onChange={(event) => setClientName(event.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
            />
          </div>

          <div className="sm:col-span-2">
            <label className="block text-xs font-bold text-slate-300 mb-1">
              E-mail do Cliente (para disparo automático de confirmação)
            </label>
            <input
              type="email"
              placeholder="cliente@email.com"
              value={clientEmail}
              onChange={(event) => setClientEmail(event.target.value)}
              className="w-full min-h-[44px] px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-700 text-xs text-white"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-300 mb-1">
              Data do Evento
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
                Término (+1h limpeza: {calculateCleanupEndTime(endTime)})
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

        <div>
          <span className="block text-xs font-bold text-slate-300 mb-2">
            Escalar Equipe de Apoio ({selectedStaff.length} selecionados)
          </span>
          <div className="flex flex-wrap gap-2 max-h-32 overflow-y-auto p-2 rounded-xl bg-slate-900/90 border border-slate-800">
            {activeStaffList.map((member) => {
              const isSelected = selectedStaff.includes(member.name);
              return (
                <button
                  key={member.id}
                  type="button"
                  onClick={() => handleToggleStaffMember(member.name)}
                  className={`min-h-[38px] px-3 py-1.5 rounded-xl text-xs font-bold transition-colors ${
                    isSelected
                      ? "bg-amber-500 text-slate-950 font-black"
                      : "bg-slate-950 text-slate-300 border border-slate-800 hover:bg-slate-800"
                  }`}
                >
                  {isSelected ? "✓ " : "+ "}
                  {member.name} ({member.specialty})
                </button>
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
            disabled={isSubmitting}
            className="min-h-[44px] px-5 py-2 rounded-xl bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs"
          >
            {isSubmitting ? "Salvando evento..." : "Confirmar e salvar na agenda"}
          </button>
        </div>
      </form>
    </div>
  );
}

export function QuickEventScheduleModal({
  isOpen,
  initialDate,
  currentAdminName,
  clientsList,
  activeStaffList,
  onClose,
  onCreateEvent,
}: QuickEventScheduleModalProps) {
  if (!isOpen) {
    return null;
  }

  return (
    <QuickEventScheduleModalForm
      key={initialDate || DEFAULT_EVENT_DATE}
      initialDate={initialDate}
      currentAdminName={currentAdminName}
      clientsList={clientsList}
      activeStaffList={activeStaffList}
      onClose={onClose}
      onCreateEvent={onCreateEvent}
    />
  );
}